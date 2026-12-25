/**
 * Records the film of the website from the running game and cuts it (apps/site/video):
 *
 *   npm run dev                          in another terminal
 *   npx tsx tools/media/montage.ts       [scene ...] records only these again, then cuts
 *
 * Bots play (`?watch`), the same run every time. The page gets a clock that moves by a thirtieth of
 * a second for each picture taken, so the film is smooth on a machine of any speed. The phone is the
 * lead's real page in a real local session. Needs ffmpeg; CHROMIUM names a browser of your own.
 * When the simulation changes, the runs do too: look at every scene again and move its start.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";

const ROOT = join(import.meta.dirname, "../..");
const SITE = join(ROOT, "apps/site");
const WORK = process.env.WORK ?? join(tmpdir(), "couch-crawl-montage");
const GAME = "http://localhost:5173/?watch&safe&day=2027-03-10";
const LEAD = "http://localhost:5174/";
const FPS = 30;
const FADE = 0.3;
const PLAYERS = ["Anna", "Jonas", "Priya", "Marek", "Sofia", "Tom", "Lena"];
const REWARD = "Friday off at noon";
/** Every secret found, or the bots take too long over the last boss. */
const ALL_FOUND = 511;

interface Scene {
  name: string;
  title: string;
  text: string;
  frames: number;
  /** The run, the tick it is shown from, and the part of the 1760 by 990 window that is shown. */
  run?: string;
  tick?: number;
  at?: [x: number, y: number];
}

const KING = `&seed=7&floor=10&puzzle=3&reward=${encodeURIComponent(REWARD)}`;
const SCENES: Scene[] = [
  {
    name: "yard",
    title: "4 to 10 colleagues, one link",
    text: "Everybody plays in the browser. Nothing to install.",
    frames: 126,
    run: "&seed=7&floor=0",
    tick: 74,
  },
  {
    name: "crypt",
    title: "Everybody has a job",
    text: "One holds them off, one heals, one shoots.",
    frames: 126,
    run: "&seed=7&floor=1",
    tick: 13740,
  },
  {
    name: "revive",
    title: "Nobody is left behind",
    text: "Somebody is down? A colleague gets them up.",
    frames: 141,
    run: "&seed=23&floor=5",
    tick: 4640,
  },
  {
    name: "moss",
    title: "90 to 120 minutes",
    text: "Fits an afternoon, from wherever they sit.",
    frames: 114,
    run: "&seed=23&floor=5",
    tick: 3470,
  },
  { name: "phone", title: "You run it from your phone", text: "", frames: 165 },
  {
    name: "clapper",
    title: "Bosses that take the whole team",
    text: "They warn before they strike. The team works out how.",
    frames: 129,
    run: "&seed=11&floor=3",
    tick: 24380,
  },
  {
    name: "ice",
    title: "No gamers needed",
    text: "Click to walk, click to hit. The first minute is practice.",
    frames: 111,
    run: "&seed=7&floor=8",
    tick: 18590,
  },
  {
    name: "king",
    title: "One very cross King at the bottom",
    text: "You get there together, or not at all.",
    frames: 126,
    run: KING,
    tick: 13400,
    at: [350, 0],
  },
  {
    name: "awards",
    title: "An award for everyone",
    text: "And the reward that you have promised.",
    frames: 100,
    run: KING,
    tick: 13730,
    at: [40, 135],
  },
];

/** performance.now, Date.now, animation frames and CSS animations move only with `__step`. */
const CLOCK = `(() => {
  const now = performance.now.bind(performance), date = Date.now.bind(Date);
  const frame = requestAnimationFrame.bind(window);
  let held = false, t = 0, from = 0, day = 0, id = 1;
  const queue = new Map();
  performance.now = () => (held ? t : now());
  Date.now = () => (held ? day + t - from : date());
  window.requestAnimationFrame = (f) => {
    const n = id++;
    queue.set(n, f);
    if (!held) frame((x) => { if (!held && queue.delete(n)) f(x); });
    return n;
  };
  window.cancelAnimationFrame = (n) => queue.delete(n);
  window.__hold = () => { t = from = now(); day = date(); held = true; };
  window.__step = (ms) => {
    t += ms;
    const due = [...queue.values()];
    queue.clear();
    for (const f of due) f(t);
    for (const a of document.getAnimations()) { a.pause(); a.currentTime = Number(a.currentTime ?? 0) + ms; }
  };
  localStorage.setItem("cc.sharp", "1");
  localStorage.setItem("cc.size", "fill");
})()`;

/** Only the game's picture; the end screen without the figures of a run that began on floor 10. */
const STYLE = `#left, #right, #bar, #purse, #top, #place, #secrets, #story, #news, #hints, #watch, #hero,
  #bought { visibility: hidden !important; } #summary > p:not(.story) { display: none !important; }`;

const PREPARE = `(() => {
  const scene = window.couchScene;
  window.couchWatch.nameOf = (slot) => ${JSON.stringify(PLAYERS)}[slot];
  window.couchWatch.paused = false;
  scene.chosen = true;
  scene.meter.tooSlow = () => false;
  scene.game.loop.smoothStep = false;
  scene.gearNote.setAlpha(0);
  scene.minimap.draw = () => {};
  for (const o of scene.children.list) if (o.depth >= scene.gearNote.depth && o.type !== "Text") o.setAlpha(0);
  window.__hold();
})()`;

const folder = (scene: Scene): string => join(WORK, scene.name);
const picture = (scene: Scene, i: number): string =>
  join(folder(scene), `${String(i).padStart(4, "0")}.jpg`);

async function record(browser: Browser, scene: Scene): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1760, height: 990 } });
  await page.addInitScript(CLOCK);
  await page.goto(GAME + scene.run);
  await page.waitForFunction("window.couchScene && window.couchWatch", null, { timeout: 120_000 });
  // Nothing happens while the pictures load.
  await page.evaluate("window.couchWatch.paused = true");
  if (scene.run === KING) await page.evaluate(`window.couchScene.world.found = ${ALL_FOUND}`);
  await page.waitForTimeout(3000);
  await page.addStyleTag({ content: STYLE });
  await page.evaluate(PREPARE);
  // The bots play on without a picture until half a second before.
  await page.evaluate(`(() => {
    const { world } = window.couchScene;
    while (world.tick < ${scene.tick! - 30}) window.couchWatch.step(window.couchScene.world);
  })()`);
  const step = (): Promise<unknown> => page.evaluate(`window.__step(${1000 / FPS})`);
  for (let i = 0; i < 15; i++) await step();
  await page.waitForTimeout(3000); // the pictures of the floor arrive in real time
  const tick = (): Promise<number> => page.evaluate("window.couchScene.world.tick");
  const begun = await tick();
  const [x, y] = scene.at ?? [240, 135];
  for (let i = 0; i < scene.frames; i++) {
    await step();
    const clip = { x, y, width: 1280, height: 720 };
    await page.screenshot({ path: picture(scene, i), type: "jpeg", quality: 94, clip });
  }
  const off = (await tick()) - begun - scene.frames * 2;
  if (Math.abs(off) > 2) throw new Error(`${scene.name}: the game is ${off} ticks off the film`);
  await page.close();
}

const data = (file: string, type: string): string =>
  `data:${type};base64,${readFileSync(file).toString("base64")}`;
const font = (name: string): string => data(join(SITE, "fonts", name), "font/woff2");
const LOOK = `<style>
@font-face { font-family: G; src: url(${font("grenze-gotisch-latin-600.woff2")}); }
@font-face { font-family: A; font-weight: 700; src: url(${font("alegreya-sans-latin-700.woff2")}); }
* { margin: 0; box-sizing: border-box; }
body { width: 1280px; height: 720px; overflow: hidden; color: #ece0c6; font: 700 34px/1.25 A; }
h1 { font: 600 72px/1 G; color: #f0c766; text-shadow: 0 2px 14px #000, 0 0 4px #000; }
p { text-shadow: 0 1px 8px #000, 0 0 3px #000; }
.low { position: absolute; inset: auto 0 0 0; padding: 150px 56px 44px;
  background: linear-gradient(transparent, #0c0a0dd0 60%, #0c0a0df0); }
.side { position: absolute; inset: 0 auto 0 0; width: 550px; padding: 0 20px 0 50px;
  display: flex; flex-direction: column; justify-content: center; gap: 18px; }
.dark { position: absolute; inset: 0; background: linear-gradient(90deg, #0c0a0d 38%, transparent 43%); }
.back { position: absolute; inset: -40px; filter: blur(9px) brightness(0.38);
  background: url(${data(join(SITE, "img/team.webp"), "image/webp")}) 50% 45% / cover; }
.phone { position: absolute; left: 760px; top: 26px; width: 346px; height: 668px; overflow: hidden;
  border: 9px solid #231c1f; outline: 2px solid #7d6036; border-radius: 38px; background: #0c0a0d; }
.phone img { position: absolute; width: 328px; left: 0; }
.phone i { position: absolute; width: 52px; height: 52px; border-radius: 50%; opacity: 0;
  background: #f0c76688; border: 2px solid #f0c766; }
</style>`;

async function show(page: Page, body: string): Promise<void> {
  await page.setContent(LOOK + body);
  await page.evaluate("document.fonts.ready");
}

async function captions(browser: Browser): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  for (const { name, title, text, run } of SCENES) {
    if (!run) continue;
    const words = `<h1>${title}</h1><p>${text}</p>`;
    const side = `<div class="dark"></div><div class="side" style="width:520px">${words}</div>`;
    await show(page, name === "awards" ? side : `<div class="low">${words}</div>`);
    await page.screenshot({ path: join(WORK, `${name}.png`), omitBackground: true });
  }
  await page.close();
}

/** The lead's page of a session on floor 5 with seven players: running, and paused. */
async function session(browser: Browser): Promise<void> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const lead = await context.newPage();
  const floor5 = (url: string): string => `${url.split("?")[0]}?floor=5`;
  await lead.route(/:8787\/sessions/, (r) => r.continue({ url: floor5(r.request().url()) }));
  await lead.goto(LEAD);
  await lead.locator("input[name=email]").fill("lead@example.test");
  await lead.locator("#sign-in button").click();
  const press = (name: string): Promise<void> => lead.getByRole("button", { name }).click();
  await press("Create session");
  const invite = await lead.locator("#controls input[readonly]").inputValue();
  const players = [];
  for (const [i, name] of PLAYERS.entries()) {
    const own = await browser.newContext({ viewport: { width: 480, height: 320 } });
    players.push(own);
    own.setDefaultTimeout(180_000);
    const page = await own.newPage();
    await page.goto(`${invite}&lights=off`);
    await page.locator("#join input[name=name]").fill(name);
    await page.locator("#join input[name=name]").press("Enter");
    await lead.getByText(`${i + 1} of 10 players`).waitFor({ timeout: 180_000 });
  }
  await lead.getByLabel("Special reward").fill(REWARD);
  await press("Save reward");
  await press("Start");
  await lead.getByRole("button", { name: "Pause" }).waitFor();
  await lead.waitForTimeout(3000);
  await lead.screenshot({ path: join(WORK, "running.png"), fullPage: true });
  await press("Pause");
  await lead.getByRole("button", { name: "Resume" }).waitFor();
  await lead.screenshot({ path: join(WORK, "paused.png"), fullPage: true });
  await press("End session");
  await press("Confirm: end session");
  for (const own of [...players, context]) await own.close();
}

/** A tap on Pause, then down the page to the players and to the quests. */
async function phone(browser: Browser, scene: Scene): Promise<void> {
  await session(browser);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const shots = ["running", "paused"].map((n) => data(join(WORK, `${n}.png`), "image/png"));
  const pictures = shots.map((src) => `<img src="${src}">`).join("");
  await show(
    page,
    `<div class="back"></div><div class="side"><h1>${scene.title}</h1><p></p></div>
     <div class="phone">${pictures}<i></i></div>`,
  );
  const ease = (t: number): number => {
    const k = Math.min(1, Math.max(0, t));
    return k * k * (3 - 2 * k);
  };
  const k = 328 / 390;
  for (let i = 0; i < scene.frames; i++) {
    const t = i / FPS;
    const top = 395 + 385 * ease((t - 2.1) / 0.9) + 545 * ease((t - 3.7) / 0.9);
    const text =
      t < 2.1
        ? "Pause when somebody needs a coffee."
        : t < 3.7
          ? "Bring a lost colleague back to the others."
          : "Add a quest, and promise a reward.";
    const paused = t > 1.05 && t < 2;
    const tap = Math.max(0, 1 - Math.abs(t - 1) / 0.28);
    await page.evaluate(`(() => {
      const [running, paused] = document.querySelectorAll("img");
      for (const s of [running, paused]) s.style.top = "${-top * k}px";
      paused.style.visibility = "${paused ? "visible" : "hidden"}";
      document.querySelector("p").textContent = ${JSON.stringify(text)};
      const tap = document.querySelector("i");
      tap.style.opacity = ${tap};
      tap.style.left = "${50 * k - 26}px";
      tap.style.top = "${(438 - top) * k - 26}px";
    })()`);
    await page.screenshot({ path: picture(scene, i), type: "jpeg", quality: 95 });
  }
  await page.close();
}

function cut(): void {
  const ffmpeg = (...args: string[]): void => {
    execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
  };
  const inputs: string[] = [];
  const parts: string[] = [];
  const joins: string[] = [];
  let at = 0;
  SCENES.forEach((scene, i) => {
    const seconds = scene.frames / FPS;
    inputs.push("-framerate", String(FPS), "-i", join(folder(scene), "%04d.jpg"));
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", String(seconds));
    // The phone has its words in the picture: its own caption is an empty one.
    if (scene.run) inputs.push("-i", join(WORK, `${scene.name}.png`));
    else
      inputs.splice(
        -6,
        6,
        "-f",
        "lavfi",
        "-t",
        String(seconds),
        "-i",
        "color=black@0:s=16x16,format=rgba",
      );
    parts.push(
      `[${2 * i + 1}]format=rgba,fade=in:st=0.35:d=0.35:alpha=1,` +
        `fade=out:st=${(seconds - 0.45).toFixed(3)}:d=0.25:alpha=1[c${i}]`,
      `[${2 * i}]scale=in_range=pc:out_range=tv[p${i}];[p${i}][c${i}]overlay=eof_action=pass,` +
        `format=yuv420p,settb=1/${FPS}[s${i}]`,
    );
    if (i > 0) {
      at += SCENES[i - 1]!.frames / FPS - FADE;
      const before = i === 1 ? "s0" : `j${i - 1}`;
      joins.push(`[${before}][s${i}]xfade=duration=${FADE}:offset=${at.toFixed(4)}[j${i}]`);
    }
  });
  mkdirSync(join(SITE, "video"), { recursive: true });
  const film = join(SITE, "video/montage.mp4");
  const bt709 = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
  ffmpeg(
    ...inputs,
    "-filter_complex",
    [...parts, ...joins].join(";"),
    ...["-map", `[j${SCENES.length - 1}]`, "-an", "-c:v", "libx264", "-preset", "veryslow"],
    ...["-crf", "25", "-pix_fmt", "yuv420p", "-movflags", "+faststart", ...bt709, film],
  );
  ffmpeg(
    "-ss",
    "5.6",
    "-i",
    film,
    "-frames:v",
    "1",
    "-quality",
    "82",
    join(SITE, "video/montage.webp"),
  );
}

const wanted = process.argv.slice(2);
const executablePath = process.env.CHROMIUM;
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--mute-audio",
  ],
});
mkdirSync(WORK, { recursive: true });
await captions(browser);
for (const scene of SCENES) {
  const there = existsSync(picture(scene, scene.frames - 1));
  if (wanted.length > 0 && !wanted.includes(scene.name) && there) continue;
  rmSync(folder(scene), { recursive: true, force: true });
  mkdirSync(folder(scene), { recursive: true });
  await (scene.run ? record(browser, scene) : phone(browser, scene));
  console.log(`${scene.name}: ${scene.frames} pictures`);
}
await browser.close();
cut();
