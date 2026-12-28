/**
 * Records and cuts the trailer and the four clips for posts (docs/media/clips.md), each wide and
 * upright, in English and German, with music and the game's sounds:
 *
 *   npm run dev -w @couch-crawl/game         in another terminal
 *   npx tsx tools/media/trailer.ts <folder>  [name ...]
 *
 * A name is that of a scene, which is recorded again, or of a film, which is cut again. Without
 * names what is not there yet is recorded, and everything is cut. At the end length, size, picture
 * and loudness of every file are measured, and `sheet.jpg` shows frames of each. `check` as the only
 * name does just that. Needs ffmpeg; GAME names another address, CHROMIUM another browser, WORK the
 * folder for the recordings.
 *
 * As in montage.ts bots play, the same run every time, with a clock that moves by a thirtieth of a
 * second for each picture. The game's sounds are its own as well: it is given an audio context that
 * renders into a file and waits after every picture. When the simulation changes, the runs do too:
 * look at every scene again and move its start.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser, Page } from "@playwright/test";
import { CLOCK, FACES, FPS, PREPARE, ROOT, SITE, STYLE, data, ffmpeg, launch } from "./film";

const WORK = process.env.WORK ?? join(tmpdir(), "couch-crawl-trailer");
const GAME = process.env.GAME ?? "http://localhost:5173/";
const MUSIC = join(ROOT, "apps/game/public/assets/music");
const LANGUAGES = ["en", "de"] as const;
type Language = (typeof LANGUAGES)[number];
type Words = Record<Language, string>;
const REWARD: Words = { en: "Friday off at noon", de: "Freitag ab 12 Uhr frei" };

/** What a scene is drawn with: 1280 by 720 units at twice the pixels. */
const DRAWN = { width: 2560, height: 1440 };
const SHAPES = {
  wide: { width: 1920, height: 1080 },
  upright: { width: 1080, height: 1920 },
} as const;
type Shape = keyof typeof SHAPES;
/** The middle of the game's picture in an upright film: over it are the words. */
const UPRIGHT_MIDDLE = 1040;

interface Scene {
  /** The run as in the address of the game, and the tick it is shown from. */
  run: string;
  tick: number;
  frames: number;
  /** The game says something in the language of the player: recorded in both. */
  spoken?: boolean;
  /** Done to the world before its first tick. */
  before?: string;
  /** Where the camera stays, in the world; else it goes with the party. */
  look?: [x: number, y: number];
  /** Calls as players send them with a key: whose, which, and from when to when (seconds). */
  calls?: [slot: number, signal: "help" | "here", from: number, to: number][];
  /** The heroes behind the end screen would look out over it. */
  alone?: number;
  /** The part of the drawn picture that is shown: its middle and its width. */
  wide?: [x: number, y: number, width: number];
  upright?: [x: number, y: number, width: number];
  /** An upright picture is too narrow for all of it: its middle goes there, from when to when. */
  pan?: [x: number, from: number, to: number];
}

const KING = "&seed=7&floor=10&puzzle=3";
/** Every secret found, or the bots take too long over the last boss. */
const ALL_FOUND = "world.found = 511;";
const SCENES: Record<string, Scene> = {
  /** Down the stairs together. */
  yard: {
    run: "&seed=7&floor=0",
    tick: 30,
    frames: 130,
    spoken: true,
    upright: [1350, 720, 1080],
  },
  crypt: { run: "&seed=7&floor=1", tick: 24600, frames: 140, upright: [1250, 720, 1240] },
  /** Anna is alone among fiends and falls; Jonas runs in and gets her up, the others follow. */
  revive: {
    run: "&seed=15&floor=5",
    tick: 5770,
    frames: 300,
    look: [2330, 1440],
    calls: [[0, "help", 1.7, 5]],
    wide: [1340, 640, 1760],
    upright: [1300, 720, 1240],
  },
  /** Anna reads the marks, Jonas has the one key and Sofia the other. */
  lock: {
    run: "&seed=8&floor=8&quests=doors",
    tick: 7060,
    frames: 340,
    spoken: true,
    before: "world.keyHolder[8] = 1; world.keyHolder[9] = 4;",
    look: [235, 180],
    wide: [1600, 620, 1920],
    upright: [1330, 720, 1240],
  },
  /** The Supper bell hangs over Marek, and the others run to him. */
  bell: {
    run: "&seed=11&floor=3",
    tick: 23890,
    frames: 250,
    look: [3440, 420],
    // Off just before the bell lands (5.3 s): the game would then word the call "Rescue needed!".
    calls: [[3, "help", 2.7, 5.2]],
    wide: [1200, 600, 2120],
    upright: [1700, 720, 1400],
    pan: [1000, 2.2, 3.2],
  },
  /** The end of the same fight. */
  fall: { run: "&seed=11&floor=3", tick: 35480, frames: 140, upright: [1280, 720, 1240] },
  /** The King's shield breaks. */
  plates: {
    run: KING,
    tick: 15240,
    frames: 200,
    before: ALL_FOUND,
    look: [380, 380],
    wide: [1230, 650, 2300],
    upright: [1000, 720, 1500],
    pan: [1500, 2.2, 3.4],
  },
  /** He gives in, and the end screen. */
  reward: {
    run: KING,
    tick: 15694,
    frames: 330,
    spoken: true,
    before: ALL_FOUND,
    look: [380, 380],
    alone: 60,
    wide: [960, 720, 1920],
    upright: [1280, 720, 1200],
  },
};

interface Caption {
  /** Seconds from the start of its shot. */
  from: number;
  to: number;
  title: Words;
  text?: Words;
  /** Beside the end screen in a wide film, not under it. */
  side?: boolean;
}
interface Line extends Omit<Caption, "title" | "to"> {
  slot: number;
  name: string;
  text: Words;
}
interface Shot {
  /** None: the card at the end. */
  scene?: keyof typeof SCENES;
  /** Seconds into the scene, and how long until the next shot. */
  from?: number;
  seconds: number;
  captions?: Caption[];
  /** Written in the game's chat, which is shown from the first line on. */
  chat?: Line[];
  /** The scene stands still, out of focus, behind the logo. */
  logo?: boolean;
  /** The last picture of the trailer: where to learn more, large enough to type it. */
  learn?: boolean;
}
interface Film {
  shots: Shot[];
  /** A track of the game, and the second it is heard from. */
  music: [track: string, from: number];
  /** Seconds, and megabytes at most. */
  length: [least: number, most: number];
  size: number;
}

const say = (en: string, de: string): Words => ({ en, de });

/** The bar of `finale-2`, at 130 beats a minute: the trailer is cut on it. */
const BAR = (4 * 60) / 130;
const NOTHING = say("Nothing to install.", "Nichts zu installieren.");
const LOCK_CHAT = (first: number): Line[] =>
  [
    {
      slot: 0,
      name: "Anna",
      text: say(
        "One lock wants a fish, one a bell.",
        "Ein Schloss will einen Fisch, eins eine Glocke.",
      ),
    },
    { slot: 1, name: "Jonas", text: say("Fish? That's me!", "Fisch? Den hab ich!") },
    {
      slot: 4,
      name: "Sofia",
      text: say("I've got the bell. Both at once?", "Ich hab die Glocke. Beide gleichzeitig?"),
    },
  ].map((line, i) => ({ ...line, from: first + i * 1.6 }));
/** Seconds the card at the end of a clip is there. */
const END = 3.4;

const FILMS: Record<string, Film> = {
  trailer: {
    music: ["finale-2", 0.265 + 2 * BAR],
    length: [45, 60],
    size: 60,
    shots: [
      { scene: "yard", from: 0.2, seconds: 2 * BAR, logo: true },
      {
        scene: "yard",
        from: 0.2,
        seconds: 2 * BAR,
        captions: [
          {
            from: 0.2,
            to: 3.5,
            title: say("4 to 10 colleagues, one dungeon", "4 bis 10 Leute, ein Dungeon"),
            text: say("Everybody plays in the browser.", "Alle spielen im Browser."),
          },
        ],
      },
      {
        scene: "crypt",
        from: 0.6,
        seconds: 2 * BAR,
        captions: [
          {
            from: 0.3,
            to: 3.5,
            title: say("Everybody has a job", "Alle haben eine Aufgabe"),
            text: say(
              "One holds them off, one heals, one shoots.",
              "Einer hält sie auf, einer heilt, einer schießt.",
            ),
          },
        ],
      },
      {
        scene: "revive",
        from: 0.8,
        seconds: 4 * BAR,
        captions: [
          { from: 0.7, to: 3.2, title: say("Anna is down", "Anna liegt am Boden") },
          {
            from: 3.5,
            to: 7.2,
            title: say("Jonas gets her up", "Jonas hilft ihr auf"),
            text: say("Nobody is left behind.", "Zurückgelassen wird niemand."),
          },
        ],
      },
      {
        scene: "lock",
        from: 1.7,
        seconds: 5 * BAR,
        captions: [
          {
            from: 0.3,
            to: 4.4,
            title: say("A lock that takes two", "Ein Schloss für zwei"),
            text: say(
              "One can read it. Two others have the keys.",
              "Eine kann es lesen. Zwei andere haben die Schlüssel.",
            ),
          },
          {
            from: 4.8,
            to: 9,
            title: say("So people talk", "Also wird geredet"),
            text: say(
              "Voice chat and text chat are built in.",
              "Sprachchat und Textchat sind eingebaut.",
            ),
          },
        ],
        chat: LOCK_CHAT(0.6),
      },
      {
        scene: "bell",
        from: 0.6,
        seconds: 4 * BAR,
        captions: [
          {
            from: 0.2,
            to: 2.3,
            title: say("A boss picks one of you", "Ein Boss sucht sich einen aus"),
          },
          {
            from: 2.6,
            to: 7.2,
            title: say("Everybody under the bell!", "Alle unter die Glocke!"),
            text: say("Shared, it hurts far less.", "Geteilt tut sie viel weniger weh."),
          },
        ],
      },
      { scene: "fall", from: 0.6, seconds: 2 * BAR },
      {
        scene: "plates",
        from: 2,
        seconds: 2 * BAR,
        captions: [
          {
            from: 0.2,
            to: 3.5,
            title: say("One very cross King", "Ein sehr verärgerter König"),
            text: say(
              "His shield only breaks when the team solves a puzzle.",
              "Sein Schild bricht nur, wenn das Team ein Rätsel löst.",
            ),
          },
        ],
      },
      {
        scene: "reward",
        from: 0.2,
        seconds: 4 * BAR,
        captions: [
          {
            from: 2.2,
            to: 7.2,
            side: true,
            title: say("An award for everyone", "Eine Auszeichnung für alle"),
            text: say(
              "And the reward that you have promised.",
              "Und die Belohnung, die Sie versprochen haben.",
            ),
          },
        ],
      },
      { seconds: 4 * BAR, learn: true },
    ],
  },
  "clip-helped-up": {
    music: ["boss-1", 6],
    length: [10, 20],
    size: 20,
    shots: [
      {
        scene: "revive",
        from: 0.4,
        seconds: 9.2,
        captions: [
          {
            from: 0.9,
            to: 4,
            title: say("Anna is down", "Anna liegt am Boden"),
            text: say("She calls for help.", "Sie ruft um Hilfe."),
          },
          {
            from: 4.3,
            to: 9,
            title: say("Jonas gets her up", "Jonas hilft ihr auf"),
            text: say(
              "The others keep the fiends busy.",
              "Die anderen halten die Biester in Schach.",
            ),
          },
        ],
      },
      { seconds: END },
    ],
  },
  "clip-lock-for-two": {
    music: ["dungeon-3", 12],
    length: [10, 20],
    size: 20,
    shots: [
      {
        scene: "lock",
        from: 0.2,
        seconds: 10.8,
        captions: [
          {
            from: 0.3,
            to: 5.2,
            title: say("A lock that takes two", "Ein Schloss für zwei"),
            text: say(
              "Anna can read it. She has no key.",
              "Anna kann es lesen. Einen Schlüssel hat sie nicht.",
            ),
          },
          {
            from: 5.5,
            to: 10.6,
            title: say("Both at the same time", "Beide gleichzeitig"),
            text: say("Or the door stays shut.", "Sonst bleibt die Tür zu."),
          },
        ],
        chat: LOCK_CHAT(1),
      },
      { seconds: END },
    ],
  },
  "clip-under-the-bell": {
    music: ["boss-1", 30],
    length: [10, 20],
    size: 20,
    shots: [
      {
        scene: "bell",
        from: 0.2,
        seconds: 7.7,
        captions: [
          {
            from: 0.3,
            to: 2.7,
            title: say("Old Clapper, floor 3", "Old Clapper, Ebene 3"),
            text: say("He picks one of the team.", "Er sucht sich einen aus dem Team aus."),
          },
          {
            from: 3,
            to: 7.5,
            title: say("Everybody under the bell!", "Alle unter die Glocke!"),
            text: say("Shared, it hurts far less.", "Geteilt tut sie viel weniger weh."),
          },
        ],
      },
      {
        scene: "fall",
        from: 0.2,
        seconds: 4.1,
        captions: [{ from: 2.6, to: 4, title: say("Beaten, together", "Gemeinsam besiegt") }],
      },
      { seconds: END },
    ],
  },
  "clip-reward": {
    music: ["surface-3", 31],
    length: [10, 20],
    size: 20,
    shots: [
      {
        scene: "plates",
        from: 1.4,
        seconds: 4.9,
        captions: [
          {
            from: 0.3,
            to: 4.7,
            title: say("The last boss has a shield", "Der letzte Boss hat einen Schild"),
            text: say(
              "It only breaks when the team solves a puzzle.",
              "Er bricht nur, wenn das Team ein Rätsel löst.",
            ),
          },
        ],
      },
      {
        scene: "reward",
        from: 0,
        seconds: 9.3,
        captions: [
          {
            from: 2.2,
            to: 9.1,
            side: true,
            title: say("Friday off at noon?", "Freitag ab 12 frei?"),
            text: say(
              "The team lead writes the reward. The team earns it.",
              "Die Teamleitung schreibt die Belohnung. Das Team holt sie sich.",
            ),
          },
        ],
      },
      { seconds: END },
    ],
  },
};
const CARD = {
  title: say(
    "An online team event for 4 to 10 colleagues",
    "Ein Online-Teamevent für 4 bis 10 Leute",
  ),
  facts: say("90 to 120 minutes, in the browser.", "90 bis 120 Minuten, im Browser."),
  learn: say("Learn more at", "Mehr erfahren:"),
  offer: say("Try it for free", "Kostenlos testen"),
  address: say("wickwardens.com", "wickwardens.com/de"),
};

/** Seconds one shot goes over into the next. */
const FADE = 0.3;
/** Integrated loudness and the highest true peak, as feeds expect them. */
const LOUDNESS = -14;
const PEAK = -1;
/** Before that: the music under the sounds, both in LUFS. */
const MIX = { music: -19, sounds: -17 };
const RATE = 48000;

/** The game's sounds go into a file: it renders one picture's length at a time. */
const LISTEN = `(() => {
  const Offline = window.OfflineAudioContext;
  window.AudioContext = class extends Offline {
    constructor() { super(2, window.__seconds * ${RATE}, ${RATE}); this.on = false; }
    get state() { return this.on ? "running" : "suspended"; }
    resume() { return this.on ? super.resume() : Promise.resolve(); }
    close() { return Promise.resolve(); }
    async begin() {
      const held = this.suspend(0);
      this.on = true;
      this.done = this.startRendering();
      await held;
    }
    async until(seconds) {
      const held = this.suspend(seconds);
      void super.resume();
      await held;
    }
    async end() {
      void super.resume();
      const sound = await this.done, all = new Float32Array(sound.length * 2);
      for (const side of [0, 1]) sound.getChannelData(side).forEach((x, i) => { all[2 * i + side] = x; });
      const bytes = new Uint8Array(all.buffer);
      let text = "";
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(text);
    }
  };
  // The first tick waits for what is done to the world before it.
  let scene;
  Object.defineProperty(window, "couchScene", { configurable: true, get: () => scene, set: (made) => {
    scene = made;
    window.couchWatch.paused = true;
    const { world } = made;
    window.__before(world);
  } });
})()`;

/** Signs that tell the player where to go or which key to press: nobody presses one here. */
const SIGNS = "/(click|klick|press|drück|beat .* to open|down the stairs)/i";

const recorded = (scene: string, language: Language): string =>
  join(WORK, `${scene}-${SCENES[scene]!.spoken ? language : "en"}.mkv`);

/** Pictures go to ffmpeg one by one, so that they need no room on the disk. */
function writer(file: string): {
  add: (picture: Buffer) => Promise<void>;
  end: () => Promise<void>;
} {
  const encoder = spawn(
    "ffmpeg",
    ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS)].concat(
      ["-i", "-", "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p"],
      ["-c:v", "libx264", "-preset", "veryfast", "-crf", "10", "-g", "15", file],
    ),
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const ended = new Promise<void>((resolve, reject) =>
    encoder.on("close", (code) => (code ? reject(new Error(`ffmpeg: ${code}`)) : resolve())),
  );
  return {
    add: (picture) =>
      new Promise((resolve) => {
        if (encoder.stdin.write(picture)) resolve();
        else encoder.stdin.once("drain", resolve);
      }),
    end: () => {
      encoder.stdin.end();
      return ended;
    },
  };
}

async function record(browser: Browser, name: string): Promise<void> {
  const scene = SCENES[name]!;
  const languages = scene.spoken ? LANGUAGES : (["en"] as const);
  // The sound is written last and says "recorded": a run that stops must not leave the old one.
  rmSync(join(WORK, `${name}.wav`), { force: true });
  const page = await browser.newPage({
    viewport: { width: DRAWN.width / 2, height: DRAWN.height / 2 },
    deviceScaleFactor: 2,
    locale: "en-GB",
  });
  page.on("pageerror", (error) => console.log(name, error.message));
  await page.addInitScript(CLOCK);
  await page.addInitScript(`window.__seconds = ${scene.frames / FPS + 1};
    window.__before = (world) => { ${scene.before ?? ""} };`);
  await page.addInitScript(LISTEN);
  const rewards = LANGUAGES.map((l) => `&reward=${encodeURIComponent(REWARD[l])}`);
  await page.goto(`${GAME}?watch&safe&day=2027-03-10${scene.run}${rewards[0]}`);
  await page.waitForFunction("window.couchScene && window.couchWatch", null, { timeout: 120_000 });
  await page.evaluate("import('/src/language.ts').then((m) => { window.__speak = m.speak; })");
  // The sounds load; the music is laid under the cut film instead.
  await page.evaluate(`(() => {
    const { audio } = window.couchScene;
    audio.unlock();
    audio.music = undefined;
  })()`);
  await page.waitForTimeout(3000);
  await page.addStyleTag({ content: STYLE });
  await page.evaluate(PREPARE);
  await page.evaluate(`(() => {
    const scene = window.couchScene, watch = window.couchWatch;
    const look = ${JSON.stringify(scene.look ?? null)};
    if (look) watch.look = () => ({ x: look[0], y: look[1] });
    window.__calls = [];
    const draw = scene.signals.draw.bind(scene.signals);
    scene.signals.draw = (calls, ...rest) => draw(window.__calls, ...rest);
    // The bots play on without a picture until half a second before.
    while (scene.world.tick < ${scene.tick - 30}) watch.step(scene.world);
  })()`);
  const step = (ms = 1000 / FPS): Promise<unknown> =>
    page.evaluate(`(() => {
      window.__step(${ms});
      for (const o of window.couchScene.children.list)
        if (o.type === "Text" && ${SIGNS}.test(o.text)) o.setAlpha(0);
    })()`);
  for (let i = 0; i < 15; i++) await step();
  await page.waitForTimeout(3000); // the pictures of the floor arrive in real time
  const tick = (): Promise<number> => page.evaluate("window.couchScene.world.tick");
  const begun = await tick();
  await page.evaluate("window.couchScene.audio.context.begin()");
  const files = languages.map((l) => writer(recorded(name, l)));
  const calling = new Set<number>();
  for (let i = 0; i < scene.frames; i++) {
    const now = i / FPS;
    const calls = (scene.calls ?? []).filter(([, , from, to]) => now >= from && now < to);
    for (const [slot] of calls) {
      // As when a call arrives from the server (main.ts).
      if (!calling.has(slot)) await page.evaluate("window.couchScene.audio.play('revived', 0.5)");
      calling.add(slot);
    }
    await page.evaluate(
      `window.__calls = ${JSON.stringify(calls.map(([slot, signal]) => ({ slot, signal })))}`,
    );
    if (i === scene.alone) await page.evaluate("window.couchScene.heroViews = () => []");
    await step();
    for (const [n, language] of languages.entries()) {
      if (languages.length > 1) {
        await page.evaluate(
          `history.replaceState(null, "", location.search.replace(/&reward=.*/, ${JSON.stringify(rewards[n])}));
          window.__speak("${language}")`,
        );
        await step(0);
      }
      await files[n]!.add(await page.screenshot({ type: "jpeg", quality: 95 }));
    }
    await page.evaluate(`window.couchScene.audio.context.until(${(i + 1) / FPS})`);
  }
  const off = (await tick()) - begun - scene.frames * 2;
  if (Math.abs(off) > 2) throw new Error(`${name}: the game is ${off} ticks off the film`);
  const raw = join(WORK, `${name}.f32`);
  const sound = await page.evaluate("window.couchScene.audio.context.end()");
  writeFileSync(raw, Buffer.from(String(sound), "base64"));
  const format = ["-f", "f32le", "-ar", String(RATE), "-ac", "2"];
  ffmpeg(...format, "-i", raw, "-c:a", "pcm_f32le", join(WORK, `${name}.wav`));
  await Promise.all(files.map((file) => file.end()));
  await page.close();
}

const LOOK = `<style>
${FACES}
* { margin: 0; box-sizing: border-box; }
body { overflow: hidden; color: #ece0c6; font: 700 50px/1.25 A; }
h1 { font: 600 104px/1 G; color: #f0c766; text-shadow: 0 3px 20px #000, 0 0 6px #000; text-wrap: balance; }
p { text-shadow: 0 2px 12px #000, 0 0 5px #000; text-wrap: balance; }
.words { position: absolute; inset: auto 0 0 0; padding: 220px 84px 64px;
  background: linear-gradient(transparent, #0c0a0dd0 60%, #0c0a0df0); }
.words p { margin-top: 10px; }
.wide .side { inset: 0 auto 0 0; width: 900px; padding: 0 200px 0 70px; display: flex;
  flex-direction: column; justify-content: center; gap: 20px;
  background: linear-gradient(90deg, #0c0a0d 60%, transparent); }
.wide .side h1 { font-size: 92px; }
.upright h1 { font-size: 108px; }
.upright { font-size: 52px; }
.upright .words { inset: 0 0 auto 0; padding: 150px 70px 130px;
  background: linear-gradient(#0c0a0d 55%, #0c0a0dc0 78%, transparent); }
.upright .words p { margin-top: 18px; }
.edge { position: absolute; left: 0; right: 0; }
.chat { position: absolute; right: 60px; top: 60px; width: 800px; }
.upright .chat { left: 40px; right: 40px; top: auto; bottom: 120px; width: 1000px; }
.back { position: absolute; inset: -60px; filter: blur(12px) brightness(0.36);
  background: url(${data(join(SITE, "img/team.webp"), "image/webp")}) 50% 45% / cover; }
.card { position: absolute; inset: 0; padding: 0 84px; display: flex; flex-direction: column;
  justify-content: center; align-items: flex-start; gap: 34px; }
.upright .card { padding: 0 70px; gap: 48px; }
.card img { width: 1000px; margin-left: -8px; }
.upright .card img { width: 940px; }
.card h1 { font-size: 84px; color: #ece0c6; max-width: 1500px; }
.card b { display: inline-block; padding: 16px 36px; color: #1a1210; background: #f0c766; border-radius: 6px; }
.card .to { display: flex; align-items: center; gap: 36px; font-size: 60px; }
.learn { gap: 0; }
.learn .address { font-size: 176px; line-height: 1.15; color: #f0c766; margin-bottom: 44px; }
.learn .at { font-size: 68px; margin-top: 56px; }
.learn .facts { font-size: 46px; line-height: 1.4; }
.upright .learn { gap: 0; }
.upright .learn .address { font-size: 104px; margin-bottom: 60px; }
.upright .learn .at { margin-top: 90px; }
.logo { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
.logo img { width: 1300px; filter: drop-shadow(0 4px 40px #000); }
.upright .logo img { width: 960px; }
.upright .card .to { flex-direction: column; align-items: flex-start; }
</style>`;

const overlay = (...name: (string | number)[]): string => join(WORK, `${name.join("-")}.png`);

async function paint(page: Page, shape: Shape, body: string, file: string): Promise<void> {
  await page.setViewportSize(SHAPES[shape]);
  await page.setContent(`${LOOK}<div class="${shape}">${body}</div>`);
  await page.evaluate("document.fonts.ready");
  await page.evaluate("Promise.all([...document.images].map((image) => image.decode()))");
  const wide = await page.evaluate("document.documentElement.scrollWidth > innerWidth");
  if (wide) throw new Error(`${file}: the words are wider than the picture`);
  await page.screenshot({ path: file, omitBackground: true });
}

/** The game's own chat, with one more line in each picture. */
async function chatPictures(
  browser: Browser,
  lines: Line[],
  language: Language,
): Promise<string[]> {
  const page = await browser.newPage({
    viewport: { width: 1760, height: 990 },
    deviceScaleFactor: 3,
  });
  await page.goto(`${GAME}?floor=1`);
  await page.waitForFunction("window.couchScene?.world", null, { timeout: 120_000 });
  // Its own fonts and frame, as low as three lines and the field need.
  await page.addStyleTag({
    content: `#chat { flex: none !important; height: auto !important; min-height: 0 !important; }
      #chat .log { flex: none !important; height: auto !important; min-height: 108px !important; }`,
  });
  await page.evaluate(`(() => {
    const { chat } = window.couchScene;
    chat.show("open");
    chat.show = () => {};
  })()`);
  const pictures: string[] = [];
  for (const { slot, name, text } of lines) {
    const from = { slot, name, color: slot };
    await page.evaluate(
      `window.couchScene.chat.add(${JSON.stringify(from)}, ${JSON.stringify(text[language])}, false)`,
    );
    await page.waitForTimeout(200);
    const picture = await page.locator("#chat").screenshot({ type: "png" });
    pictures.push(`data:image/png;base64,${picture.toString("base64")}`);
  }
  await page.close();
  return pictures;
}

/** How large the game is shown in an upright film. */
const boxHeight = (scene: Scene): number => {
  const width = scene.upright?.[2] ?? SHAPES.upright.width;
  return 2 * Math.round((DRAWN.height * SHAPES.upright.width) / width / 2);
};

async function overlays(browser: Browser, name: string, film: Film): Promise<void> {
  const page = await browser.newPage();
  for (const language of LANGUAGES) {
    for (const [n, { captions = [], chat }] of film.shots.entries()) {
      const written = chat ? await chatPictures(browser, chat, language) : [];
      for (const shape of Object.keys(SHAPES) as Shape[]) {
        for (const [i, { title, text, side }] of captions.entries()) {
          const words = `<h1>${title[language]}</h1>${text ? `<p>${text[language]}</p>` : ""}`;
          const file = overlay(name, n, `words${i}`, shape, language);
          await paint(page, shape, `<div class="words${side ? " side" : ""}">${words}</div>`, file);
        }
        for (const [i, picture] of written.entries()) {
          const file = overlay(name, n, `chat${i}`, shape, language);
          await paint(page, shape, `<img class="chat" src="${picture}">`, file);
        }
      }
    }
    const { title, facts, learn, offer, address } = CARD;
    const logo = data(join(SITE, "img/wordmark.svg"), "image/svg+xml");
    const card = `<div class="back"></div><div class="card"><img src="${logo}">
      <h1>${title[language]}</h1><p>${facts[language]} ${NOTHING[language]}</p>
      <p class="to"><b style="text-shadow: none">${offer[language]}</b>${address[language]}</p></div>`;
    const last = `<div class="back"></div><div class="card learn"><img src="${logo}">
      <p class="at">${learn[language]}</p><p class="address">${address[language]}</p>
      <p class="facts">${title[language]}.<br>${facts[language]}<br>${offer[language]}.</p></div>`;
    for (const shape of Object.keys(SHAPES) as Shape[]) {
      await paint(page, shape, card, overlay("card", shape, language));
      await paint(page, shape, last, overlay("learn", shape, language));
      await paint(
        page,
        shape,
        `<div class="logo"><img src="${logo}"></div>`,
        overlay("logo", shape),
      );
    }
  }
  // The picture goes over into the dark above and below it.
  for (const { scene } of film.shots) {
    if (!scene) continue;
    const height = boxHeight(SCENES[scene]!);
    const top = UPRIGHT_MIDDLE - height / 2;
    const fade = (to: string, y: number): string =>
      `<div class="edge" style="top:${y}px;height:140px;background:linear-gradient(to ${to},#0c0a0d,transparent)"></div>`;
    const edges = fade("bottom", top) + fade("top", top + height - 140);
    await paint(page, "upright", edges, overlay("edge", height));
  }
  await page.close();
}

const even = (n: number): number => 2 * Math.round(n / 2);

function cut(name: string, film: Film, shape: Shape, language: Language, file: string): void {
  const { width, height } = SHAPES[shape];
  const inputs: string[] = [];
  let count = 0;
  const input = (...args: string[]): number => {
    inputs.push(...args);
    return count++;
  };
  const still = (path: string, seconds: number): number =>
    input("-loop", "1", "-framerate", String(FPS), "-t", seconds.toFixed(3), "-i", path);
  const steps: string[] = [];
  let film0 = "";
  let at = 0;
  const layers: [picture: number, from: number, to: number, fade: [into: number, out: number]][] =
    [];
  film.shots.forEach((shot, n) => {
    const last = n === film.shots.length - 1;
    const seconds = shot.seconds + (last ? 0 : FADE);
    if (shot.scene) {
      const scene = SCENES[shot.scene]!;
      const from = String(shot.from ?? 0);
      const i = input("-ss", from, "-t", seconds.toFixed(3), "-i", recorded(shot.scene, language));
      if ((shot.from ?? 0) + seconds > scene.frames / FPS + 0.001)
        throw new Error(`${name}: ${shot.scene} is too short`);
      const [x, y, w] = scene[shape] ?? [DRAWN.width / 2, DRAWN.height / 2, width];
      const h = shape === "wide" ? even((w * height) / width) : DRAWN.height;
      const within = (middle: number): number =>
        Math.min(Math.max(middle - w / 2, 0), DRAWN.width - w);
      let left = String(within(x));
      if (shape === "upright" && scene.pan) {
        const [to, start, end] = scene.pan;
        const way = `clip((t+${shot.from ?? 0}-${start})/${end - start},0,1)`;
        left = `'${left}+${within(to) - within(x)}*(1-cos(PI*${way}))/2'`;
      }
      const top = Math.min(Math.max(y - h / 2, 0), DRAWN.height - h);
      const crop = `[${i}]settb=1/${FPS},setpts=PTS-STARTPTS,crop=${w}:${h}:${left}:${top}`;
      if (shape === "wide") steps.push(`${crop},scale=${width}:${height}:flags=lanczos[a${n}]`);
      else {
        const box = boxHeight(scene);
        const over = UPRIGHT_MIDDLE - box / 2;
        const edge = still(overlay("edge", box), seconds);
        steps.push(
          `${crop},scale=${width}:${box}:flags=lanczos,` +
            `pad=${width}:${over + box > height ? over + box : height}:0:${over}:0x0c0a0d,` +
            `crop=${width}:${height}:0:0[b${n}]`,
          `[b${n}][${edge}]overlay[a${n}]`,
        );
      }
    } else {
      const card = overlay(shot.learn ? "learn" : "card", shape, language);
      steps.push(`[${still(card, seconds)}]null[a${n}]`);
    }
    // One picture, darkened and out of focus, for the whole shot.
    const frozen =
      `trim=end_frame=1,gblur=sigma=20,colorchannelmixer=rr=0.4:gg=0.4:bb=0.4,` +
      `loop=-1:1,setpts=N/${FPS}/TB,trim=duration=${seconds.toFixed(3)},`;
    if (shot.logo) {
      const logo = still(overlay("logo", shape), shot.seconds - 0.5);
      layers.push([logo, at + 0.4, at + shot.seconds - 0.1, [0.9, 0.4]]);
    }
    steps.push(
      `[a${n}]${shot.logo ? frozen : ""}fps=${FPS},setsar=1,format=yuv420p,settb=1/${FPS}[s${n}]`,
    );
    if (n === 0) film0 = "s0";
    else {
      steps.push(`[${film0}][s${n}]xfade=duration=${FADE}:offset=${at.toFixed(3)}[j${n}]`);
      film0 = `j${n}`;
    }
    (shot.captions ?? []).forEach(({ from, to }, i) => {
      const words = overlay(name, n, `words${i}`, shape, language);
      layers.push([still(words, to - from), at + from, at + to, [0.25, 0.25]]);
    });
    const chat = shot.chat ?? [];
    chat.forEach(({ from }, i) => {
      // One picture gives way to the next without a gap.
      const to = chat[i + 1]?.from ?? shot.seconds - 0.1;
      const lines = overlay(name, n, `chat${i}`, shape, language);
      layers.push([still(lines, to - from), at + from, at + to, [0, 0]]);
    });
    at += shot.seconds;
  });
  layers.forEach(([picture, from, to, [into, out]], i) => {
    const long = to - from;
    const fades =
      `,fade=in:st=0:d=${into}:alpha=1,` +
      `fade=out:st=${(long - out).toFixed(3)}:d=${out}:alpha=1`;
    steps.push(
      `[${picture}]format=rgba${into ? fades : ""},setpts=PTS-STARTPTS+${from.toFixed(3)}/TB[l${i}]`,
      `[${film0}][l${i}]overlay=eof_action=pass[o${i}]`,
    );
    film0 = `o${i}`;
  });
  const bt709 = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
  const sound = input("-i", join(WORK, `${name}-mix.wav`));
  steps.push(`[${film0}]format=yuv420p[out]`);
  ffmpeg(
    ...inputs,
    ...["-filter_complex", steps.join(";"), "-map", "[out]", "-map", `${sound}:a`],
    ...["-t", at.toFixed(3), "-c:v", "libx264", "-preset", "slow", "-crf", "20"],
    ...["-maxrate", "9M", "-bufsize", "18M", "-pix_fmt", "yuv420p", "-movflags", "+faststart"],
    ...[...bt709, "-c:a", "aac", "-b:a", "192k", "-ar", String(RATE), file],
  );
}

interface Loudness {
  lufs: number;
  peak: number;
}
function loudness(file: string): Loudness {
  const args = ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null"];
  const said = execFileSync("sh", ["-c", 'ffmpeg "$@" - 2>&1', "sh", ...args], {
    encoding: "utf8",
  });
  const sum = said.slice(said.lastIndexOf("Summary:"));
  const read = (what: RegExp): number => Number(what.exec(sum)?.[1] ?? NaN);
  return { lufs: read(/I:\s+(-?[\d.]+) LUFS/), peak: read(/Peak:\s+(-?[\d.]+) dBFS/) };
}

/** The sounds of the shots one after the other, the music under them, and all at one loudness. */
function mix(name: string, film: Film): void {
  const total = film.shots.reduce((sum, { seconds }) => sum + seconds, 0);
  const inputs: string[] = [];
  const steps: string[] = [];
  let at = 0;
  let heard = 0;
  for (const { scene, from = 0, seconds, logo } of film.shots) {
    if (scene && !logo) {
      const long = seconds + FADE;
      inputs.push("-ss", String(from), "-t", long.toFixed(3), "-i", join(WORK, `${scene}.wav`));
      const fades = `afade=in:d=${FADE},afade=out:st=${(long - FADE).toFixed(3)}:d=${FADE}`;
      steps.push(`[${heard}]${fades},adelay=${Math.round(at * 1000)}:all=1[a${heard}]`);
      heard++;
    }
    at += seconds;
  }
  const all = steps.map((_, i) => `[a${i}]`).join("");
  steps.push(`${all}amix=inputs=${heard}:normalize=0,apad=whole_dur=${total}[out]`);
  const wav = (part: string): string => join(WORK, `${name}-${part}.wav`);
  const graph = (filter: string[]): string[] => [
    "-filter_complex",
    filter.join(";"),
    "-map",
    "[out]",
  ];
  const float = ["-ar", String(RATE), "-ac", "2", "-c:a", "pcm_f32le"];
  ffmpeg(...inputs, ...graph(steps), "-t", String(total), ...float, wav("sounds"));

  const [track, start] = film.music;
  const from = ["-ss", String(start), "-t", String(total), "-i", join(MUSIC, `${track}.m4a`)];
  const out = `afade=in:d=0.4,afade=out:st=${(total - 1.8).toFixed(3)}:d=1.8`;
  ffmpeg(...from, "-af", out, ...float, wav("music"));

  const gain = (part: "music" | "sounds"): string =>
    `volume=${(MIX[part] - loudness(wav(part)).lufs).toFixed(2)}dB`;
  // The music steps back a little for what happens.
  const duck = "sidechaincompress=threshold=0.08:ratio=3:attack=15:release=350";
  const both = [
    `[0]${gain("sounds")},asplit[s][key]`,
    `[1]${gain("music")}[m];[m][key]${duck}[under]`,
    "[s][under]amix=inputs=2:normalize=0[out]",
  ];
  ffmpeg("-i", wav("sounds"), "-i", wav("music"), ...graph(both), ...float, wav("both"));
  // Up to the loudness, with the few peaks above it held down; what that takes away is added.
  let more = LOUDNESS - loudness(wav("both")).lufs;
  for (let i = 0; i < 3; i++) {
    const limit = `alimiter=limit=${(10 ** ((PEAK - 1) / 20)).toFixed(4)}:level=0:attack=3:release=80`;
    // At four times the rate it sees the peaks between the samples.
    const held = `volume=${more.toFixed(2)}dB,aresample=${4 * RATE},${limit},aresample=${RATE}`;
    ffmpeg("-i", wav("both"), "-af", held, ...float, wav("mix"));
    more += LOUDNESS - loudness(wav("mix")).lufs;
  }
}

const fileOf = (folder: string, name: string, shape: Shape, language: Language): string =>
  join(folder, `${name}-${shape}-${language}.mp4`);

/** Length, size, picture and loudness of every file; says what is wrong with it. */
function check(folder: string): string[] {
  const wrong: string[] = [];
  for (const [name, { length, size }] of Object.entries(FILMS)) {
    for (const shape of Object.keys(SHAPES) as Shape[]) {
      for (const language of LANGUAGES) {
        const file = fileOf(folder, name, shape, language);
        const label = `${name}-${shape}-${language}`;
        if (!existsSync(file)) {
          wrong.push(`${label}: is missing`);
          continue;
        }
        const show = [
          "-show_entries",
          "format=duration:stream=codec_name,width,height",
          "-of",
          "json",
        ];
        const probe = JSON.parse(
          execFileSync("ffprobe", ["-v", "error", ...show, file], { encoding: "utf8" }),
        ) as {
          format: { duration: string };
          streams: { codec_name: string; width?: number; height?: number }[];
        };
        const seconds = Number(probe.format.duration);
        const megabytes = statSync(file).size / 1e6;
        const picture = probe.streams.find((s) => s.width);
        const { lufs, peak } = loudness(file);
        const { width, height } = SHAPES[shape];
        const must = (right: boolean, what: string): void => {
          if (!right) wrong.push(`${label}: ${what}`);
        };
        must(seconds >= length[0] && seconds <= length[1], `${seconds.toFixed(1)} s long`);
        must(megabytes <= size, `${megabytes.toFixed(1)} MB`);
        must(picture?.width === width && picture.height === height, "the wrong size of picture");
        must(Math.abs(lufs - LOUDNESS) <= 1, `${lufs} LUFS`);
        must(peak <= PEAK, `peaks at ${peak} dBTP`);
        console.log(
          `${label.padEnd(36)} ${seconds.toFixed(1).padStart(5)} s ${megabytes.toFixed(1).padStart(5)} MB ` +
            `${width}x${height} ${lufs.toFixed(1)} LUFS ${peak.toFixed(1)} dBTP`,
        );
      }
    }
  }
  return wrong;
}

/** Eight frames of every file, a row each, in the order of `check`. */
function sheet(folder: string): void {
  const files = Object.entries(FILMS).flatMap(([name, { shots }]) =>
    (Object.keys(SHAPES) as Shape[]).flatMap((shape) =>
      LANGUAGES.map((language) => ({
        file: fileOf(folder, name, shape, language),
        seconds: shots.reduce((sum, shot) => sum + shot.seconds, 0),
      })),
    ),
  );
  const rows = files.map(
    ({ seconds }, i) =>
      `[${i}]fps=8/${seconds.toFixed(3)}:round=down:start_time=${(-seconds / 16).toFixed(3)},` +
      `scale=320:320:force_original_aspect_ratio=decrease,pad=320:ih:-1:0,tile=8x1[r${i}]`,
  );
  const stack = `${files.map((_, i) => `[r${i}]`).join("")}vstack=inputs=${files.length}[out]`;
  ffmpeg(
    ...files.flatMap(({ file }) => ["-i", file]),
    ...["-filter_complex", [...rows, stack].join(";"), "-map", "[out]", "-frames:v", "1"],
    ...["-q:v", "4", join(folder, "sheet.jpg")],
  );
}

const [folder, ...names] = process.argv.slice(2);
if (!folder) throw new Error("where to? npx tsx tools/media/trailer.ts <folder> [name ...]");
const unknown = names.find((n) => !(n in SCENES) && !(n in FILMS) && n !== "check");
if (unknown) throw new Error(`no scene or film: ${unknown}`);
mkdirSync(WORK, { recursive: true });
mkdirSync(folder, { recursive: true });
if (!names.includes("check")) {
  const browser = await launch();
  for (const [name, scene] of Object.entries(SCENES)) {
    const there = existsSync(join(WORK, `${name}.wav`));
    if (there && !names.includes(name)) continue;
    await record(browser, name);
    console.log(`${name}: ${scene.frames} pictures`);
  }
  for (const [name, film] of Object.entries(FILMS)) {
    const about = film.shots.some(({ scene }) => scene && names.includes(scene));
    if (names.length > 0 && !names.includes(name) && !about) continue;
    await overlays(browser, name, film);
    mix(name, film);
    for (const shape of Object.keys(SHAPES) as Shape[])
      for (const language of LANGUAGES)
        cut(name, film, shape, language, fileOf(folder, name, shape, language));
    console.log(name);
  }
  await browser.close();
}
const wrong = check(folder);
for (const line of wrong) console.error(line);
if (wrong.length > 0) process.exitCode = 1;
// The sheet needs every film.
else sheet(folder);
