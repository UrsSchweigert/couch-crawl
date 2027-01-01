import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync } from "node:fs";
import { Action, EnemyState, EnemyType, REVIVE_HEALTH } from "@couch-crawl/sim";
import manifest from "../../../tools/audio/manifest.json" with { type: "json" };
import { checkAll, measure, problems } from "../../../tools/audio/loudness";
import {
  CALL_REPEAT_SECONDS,
  fetchBytes,
  GameAudio,
  MAX_FIEND_VOICES,
  MAX_VOICES,
} from "../src/sound";
import { placeLook } from "../src/places";
import { bedFor, musicPath, trackFor } from "../src/music";
import { CLIP_FAMILIES, type ClipFamily, clipFamily, clipPath } from "../src/soundClips";
import { HEARING_RANGE, SoundWatcher, type SoundFrame } from "../src/soundEvents";
import { SOUND_NAMES, renderSound } from "../src/soundSynth";

describe("synthesis", () => {
  it("passes the loudness check for every effect", () => {
    expect(checkAll().filter((r) => r.problems.length > 0)).toEqual([]);
  });

  it("lists every effect in the manifest", () => {
    expect(Object.keys(manifest.effects).sort()).toEqual([...SOUND_NAMES].sort());
  });

  it("gives the same samples every time", () => {
    for (const name of SOUND_NAMES) {
      expect(renderSound(name, 44100)).toEqual(renderSound(name, 44100));
    }
  });

  it("keeps the seeds of the older sounds: a new one goes to the end", () => {
    const older =
      "swing skill dodge hit kill hurt heal downed revived coin item click exit cleared over roar " +
      "taunt bolt mend circle flash shot volley snare stealth surprise softBell page press";
    expect(SOUND_NAMES.slice(0, 29).join(" ")).toBe(older);
  });

  it("finds what is wrong with a bad sound", () => {
    // Half a second of silence, then full scale.
    const bad = new Float32Array(48000).fill(1, 24000);
    expect(problems(measure(bad, 48000), 0.5)).toHaveLength(5);
    expect(problems(measure(new Float32Array(100), 48000), 1).length).toBeGreaterThan(0);
  });
});

const hero = { slot: 0, x: 0, y: 0, health: 100, action: 0 };
const mate = { ...hero, slot: 1, x: 100 };
const enemy = {
  id: 7,
  type: EnemyType.Mudling as number,
  x: 0,
  y: 0,
  health: 1,
  state: EnemyState.Walk as number,
};
const start: SoundFrame = {
  floor: "a",
  ownSlot: 0,
  heroes: [hero, mate],
  enemies: [enemy],
  gold: 0,
  gear: 0,
  exitOpen: false,
  cleared: false,
  over: false,
};

/** The sounds of the step from `start` (or `before`) to the changed frame. */
function heard(change: Partial<SoundFrame>, before: Partial<SoundFrame> = {}): string[] {
  const watcher = new SoundWatcher();
  watcher.watch({ ...start, ...before });
  return watcher
    .watch({ ...start, ...before, ...change })
    .map((c) => c.name)
    .sort();
}

describe("sound events", () => {
  it("is silent on the first frame, on no change and on a new floor", () => {
    expect(new SoundWatcher().watch({ ...start, gold: 50 })).toEqual([]);
    expect(heard({})).toEqual([]);
    expect(heard({ floor: "b", gold: 50, over: true })).toEqual([]);
    expect(heard({ ownSlot: 1, gold: 50 })).toEqual([]);
  });

  it("hears hits and kills, but not enemies that only leave the view", () => {
    expect(heard({ enemies: [{ ...enemy, health: 0.5 }] })).toEqual(["hit"]);
    expect(heard({ enemies: [{ ...enemy, health: 0, state: EnemyState.Dying }] })).toEqual([
      "kill",
    ]);
    expect(heard({ enemies: [] })).toEqual([]);
    const far = { ...enemy, x: HEARING_RANGE + 1 };
    expect(heard({ enemies: [{ ...far, health: 0.5 }] }, { enemies: [far] })).toEqual([]);
  });

  it("names each kind of fiend that is hit, once", () => {
    const rock = { ...enemy, id: 8, type: EnemyType.Boulderback };
    const enemies = [enemy, { ...enemy, id: 9 }, rock];
    const watcher = new SoundWatcher();
    watcher.watch({ ...start, enemies });
    const cues = watcher.watch({ ...start, enemies: enemies.map((e) => ({ ...e, health: 0.5 })) });
    expect(cues.map((c) => c.fiend)).toEqual([EnemyType.Mudling, EnemyType.Boulderback]);
  });

  it("hears a charge start, once", () => {
    const rock = { ...enemy, type: EnemyType.Boulderback };
    const charging = { ...rock, state: EnemyState.Charge };
    expect(heard({ enemies: [charging] }, { enemies: [rock] })).toEqual(["roar"]);
    expect(heard({}, { enemies: [charging] })).toEqual([]);
  });

  it("hears a fiend notice, wind up and strike", () => {
    const at = (state: number, health = 1) => ({ enemies: [{ ...enemy, state, health }] });
    expect(heard(at(EnemyState.Walk), at(EnemyState.Spawning))).toEqual(["notice"]);
    expect(heard(at(EnemyState.Windup), at(EnemyState.Walk))).toEqual(["windup"]);
    expect(heard(at(EnemyState.Recover), at(EnemyState.Windup))).toEqual(["attack"]);
    // Interrupted: hurt as the windup ends.
    expect(heard(at(EnemyState.Recover, 0.5), at(EnemyState.Windup))).toEqual(["hit"]);
  });

  it("hears a Boulderback strike only where its charge hits", () => {
    const rock = { ...enemy, type: EnemyType.Boulderback, state: EnemyState.Charge };
    const before = { enemies: [rock] };
    expect(heard({ heroes: [{ ...hero, health: 60 }, mate] }, before)).toEqual(["attack", "hurt"]);
    expect(heard({ enemies: [{ ...rock, state: EnemyState.Recover }] }, before)).toEqual([]);
  });

  it("hears a boss wake, warn, strike, raise its shield and die", () => {
    const boss = (type: number, state: number) => ({ enemies: [{ ...enemy, type, state }] });
    const step = (type: number, from: number, to: number) =>
      heard(boss(type, to), boss(type, from));
    const { Asleep, Recover, Walk, Cast, Windup, Charge, Dazed, Dying } = EnemyState;
    expect(step(EnemyType.Clapper, Asleep, Recover)).toEqual(["notice"]);
    expect(step(EnemyType.Clapper, Walk, Cast)).toEqual(["windup"]);
    expect(step(EnemyType.Clapper, Cast, Recover)).toEqual(["attack"]);
    expect(step(EnemyType.Morel, Walk, Windup)).toEqual(["windup"]);
    expect(step(EnemyType.Morel, Windup, Charge)).toEqual(["roar"]);
    expect(step(EnemyType.King, Dazed, Recover)).toEqual(["shield"]);
    expect(step(EnemyType.Hog, Walk, Dying)).toEqual(["kill"]);
    // What it loses is no cue: its hit sound comes with the picture of the blow.
    const clapper = { ...enemy, type: EnemyType.Clapper, state: Walk };
    expect(heard({ enemies: [{ ...clapper, health: 0.5 }] }, { enemies: [clapper] })).toEqual([]);
  });

  it("notices changes of live objects that the caller reuses", () => {
    const live = { ...enemy };
    const watcher = new SoundWatcher();
    const frame = { ...start, enemies: [live] };
    watcher.watch(frame);
    live.health = 0.5;
    expect(watcher.watch(frame)).toEqual([{ name: "hit", gain: 1, fiend: EnemyType.Mudling }]);
  });

  it("hears the own hero hurt and healed, and anybody going down and up", () => {
    expect(heard({ heroes: [{ ...hero, health: 60 }, mate] })).toEqual(["hurt"]);
    expect(heard({ heroes: [hero, { ...mate, health: 60 }] })).toEqual([]);
    expect(heard({}, {})).toEqual([]);
    const hurt = { heroes: [{ ...hero, health: 60 }, mate] };
    expect(heard({ heroes: [hero, mate] }, hurt)).toEqual(["heal"]);
    const down = { heroes: [hero, { ...mate, health: 0 }] };
    expect(heard(down)).toEqual(["downed"]);
    // A revive gives little health; a restart raises the fallen to full.
    expect(heard({ heroes: [hero, { ...mate, health: REVIVE_HEALTH }] }, down)).toEqual([
      "revived",
    ]);
    expect(heard({ heroes: [hero, mate] }, { ...down, over: true })).toEqual([]);
  });

  it("hears the own actions only", () => {
    const acting = (action: number) => heard({ heroes: [{ ...hero, action }, mate] });
    expect(acting(Action.Swing)).toEqual(["swing"]);
    expect(acting(Action.BackOff)).toEqual(["skill"]);
    expect(acting(Action.Dodge)).toEqual(["dodge"]);
    expect(heard({ heroes: [hero, { ...mate, action: Action.Swing }] })).toEqual([]);
    // A Taunt calls to the party too.
    expect(acting(Action.Taunt)).toEqual(["taunt"]);
    expect(heard({ heroes: [hero, { ...mate, action: Action.Taunt }] })).toEqual(["taunt"]);
    // So does what helps the friends near, but not a Brace.
    expect(heard({ heroes: [hero, { ...mate, action: Action.Guardian }] })).toEqual(["guardian"]);
    expect(heard({ heroes: [hero, { ...mate, action: Action.NewDawn }] })).toEqual(["newDawn"]);
    expect(heard({ heroes: [hero, { ...mate, action: Action.Brace }] })).toEqual([]);
  });

  it("has a sound for every action of the Cleric and the Ranger", () => {
    const acting = (action: number) => heard({ heroes: [{ ...hero, action }, mate] });
    const { Bolt, Mend, HealingCircle, Flash, Shot, Volley, Snare, Stealth } = Action;
    const all = [Bolt, Mend, HealingCircle, Flash, Shot, Volley, Snare, Stealth].flatMap(acting);
    expect(all).toHaveLength(8);
    expect(new Set(all).size).toBe(8);
  });

  it("has a sound for all that a Battlemage and a Rogue do", () => {
    const own = (action: number) => heard({ heroes: [{ ...hero, action }, mate] });
    const all = Array.from({ length: 12 }, (_, i) => own(Action.Orb + i));
    expect(all.every((cues) => cues.length === 1)).toBe(true);
    // Pillar and Moonrise begin alike: what tells them apart is how they strike.
    expect(new Set(all.flat()).size).toBe(11);
    // Everybody is told of a Mark.
    expect(heard({ heroes: [hero, { ...mate, action: Action.Mark }] })).toEqual(["mark"]);
    expect(heard({ heroes: [hero, { ...mate, action: Action.Orb }] })).toEqual([]);
  });

  it("hears moonlight strike when its time is up, and not when it has left the view", () => {
    const moon = { id: 5, x: 0, y: 0, radius: 80, left: 0.05 };
    expect(heard({ moons: [] }, { moons: [moon] })).toEqual(["pillar"]);
    expect(heard({ moons: [] }, { moons: [{ ...moon, radius: 140 }] })).toEqual(["moonrise"]);
    expect(heard({ moons: [] }, { moons: [{ ...moon, left: 0.6 }] })).toEqual([]);
    expect(heard({ moons: [{ ...moon, left: 0.01 }] }, { moons: [moon] })).toEqual([]);
    expect(heard({ moons: [] }, { moons: [{ ...moon, x: 5000 }] })).toEqual([]);
  });

  it("hears a fallen elite of the Foundry hiss and burst, and not one that has left the view", () => {
    const burst = { id: 9, x: 0, y: 0, fuse: 90 };
    expect(heard({ bursts: [burst] }, { bursts: [] })).toEqual(["hiss"]);
    expect(heard({ bursts: [{ ...burst, fuse: 80 }] }, { bursts: [burst] })).toEqual([]);
    expect(heard({ bursts: [] }, { bursts: [{ ...burst, fuse: 3 }] })).toEqual(["burst"]);
    expect(heard({ bursts: [] }, { bursts: [{ ...burst, fuse: 60 }] })).toEqual([]);
    expect(heard({ bursts: [{ ...burst, x: 5000 }] }, { bursts: [] })).toEqual([]);
  });

  it("has a sound of its own for every fourth ability and ultimate", () => {
    const { Brace, Guardian, Inspire, NewDawn, FireArrow, ArrowRain } = Action;
    const all = [Brace, Guardian, Inspire, NewDawn, FireArrow, ArrowRain].flatMap((action) =>
      heard({ heroes: [{ ...hero, action }, mate] }),
    );
    expect(all).toHaveLength(6);
    expect(new Set(all).size).toBe(6);
  });

  it("hears pickups and the run's turns", () => {
    expect(heard({ gold: 5, gear: 1 })).toEqual(["coin", "item"]);
    // Spent at the merchant's.
    expect(heard({ gold: -5 })).toEqual(["coin"]);
    expect(heard({ exitOpen: true })).toEqual(["exit"]);
    expect(heard({ cleared: true }, { exitOpen: true })).toEqual(["cleared"]);
    expect(heard({ over: true })).toEqual(["over"]);
  });
});

/** Just enough of an AudioContext to see what would be played. */
function fakeContext() {
  /** The length in samples of each sound, or the path of each clip. */
  const played: (number | string)[] = [];
  const gains: { gain: { value: number } }[] = [];
  const node = () => ({
    gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} },
    connect: (to: unknown) => to,
  });
  const context = {
    state: "suspended",
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    resume: () => {
      context.state = "running";
      return Promise.resolve();
    },
    close: () => Promise.resolve(),
    createGain: () => {
      const made = node();
      gains.push(made);
      return made;
    },
    decodeAudioData: (bytes: ArrayBuffer) => {
      const path = new TextDecoder().decode(bytes);
      return Promise.resolve({ path, duration: path.includes("music") ? 60 : 0.5 });
    },
    createDynamicsCompressor: node,
    createBuffer: (_: number, length: number) => {
      const data = new Float32Array(length);
      return { length, duration: length / 44100, getChannelData: () => data };
    },
    createBufferSource: () => {
      const source = {
        ...node(),
        buffer: undefined as { length?: number; path?: string } | undefined,
        start: () => played.push(source.buffer!.path ?? source.buffer!.length!),
        stop() {},
      };
      return source;
    },
  };
  return { context, played, gains };
}

function setup(load: (path: string) => Promise<ArrayBuffer> = () => Promise.reject()) {
  const target = new EventTarget();
  const store = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  const { context, played, gains } = fakeContext();
  const createContext = () => context as unknown as AudioContext;
  const make = () => new GameAudio({ target, storage, createContext, load });
  const press = (code: string, extra: object = {}) =>
    target.dispatchEvent(Object.assign(new Event("keydown"), { code, ...extra }));
  return { target, context, played, gains, make, press };
}

describe("playback", () => {
  it("starts only with a click or key", () => {
    const { make, played, press } = setup();
    const audio = make();
    audio.play("hit");
    expect(played).toHaveLength(0);
    press("KeyW");
    audio.play("hit");
    expect(played).toEqual([renderSound("hit", 44100).length]);
  });

  it("does not stack the same sound at once", () => {
    const { make, played, press, context } = setup();
    const audio = make();
    press("KeyW");
    audio.play("hit");
    audio.play("hit");
    expect(played).toHaveLength(1);
    context.currentTime = 1;
    audio.play("hit");
    expect(played).toHaveLength(2);
  });

  it("mutes with M, remembers it, and ignores M typed into a field", () => {
    const { make, played, press, target } = setup();
    const audio = make();
    press("KeyM");
    expect(audio.muted).toBe(true);
    audio.play("hit");
    expect(played).toHaveLength(0);
    audio.dispose();
    const again = make();
    expect(again.muted).toBe(true);
    press("KeyM", { repeat: true });
    press("KeyM", { metaKey: true });
    expect(again.muted).toBe(true);
    press("KeyM");
    expect(again.muted).toBe(false);
    Object.assign(target, { tagName: "INPUT" });
    press("KeyM");
    expect(again.muted).toBe(false);
  });

  it("keeps the music's volume for this player, apart from the other sounds", () => {
    const { make, played, gains, press } = setup();
    const audio = make();
    press("KeyW");
    audio.nextMusicVolume();
    audio.nextMusicVolume();
    expect(audio.musicVolume).toBe(0.5);
    expect(gains.some(({ gain }) => gain.value === 0.5)).toBe(true);
    audio.play("hit");
    expect(played).toHaveLength(1);
    expect(audio.muted).toBe(false);
    audio.dispose();
    gains.length = 0;
    const again = make();
    expect(again.musicVolume).toBe(0.5);
    press("KeyW");
    expect(gains.some(({ gain }) => gain.value === 0.5)).toBe(true);
  });

  it("goes on without audio when there is none", () => {
    const target = new EventTarget();
    const audio = new GameAudio({
      target,
      storage: () => {
        throw new Error("blocked");
      },
      createContext: () => {
        throw new Error("no audio");
      },
    });
    target.dispatchEvent(new Event("pointerdown"));
    audio.play("hit");
    audio.toggleMute();
    expect(audio.muted).toBe(true);
  });
});

/** A loader that gives each path as its own bytes, and a wait for the decoding. */
const bytes = (path: string) => Promise.resolve(new TextEncoder().encode(path).buffer);
const loaded = () => new Promise((done) => setTimeout(done, 0));

describe("clips", () => {
  it("has exactly the files of the families", () => {
    const listed = Object.entries(CLIP_FAMILIES).flatMap(([family, { variants }]) =>
      Array.from({ length: variants }, (_, i) => clipPath(family as ClipFamily, i)),
    );
    const folder = new URL("../public/assets/sfx/", import.meta.url);
    const files = readdirSync(folder).filter((f) => f.endsWith(".mp3"));
    // And the quiet sound of each place (places.ts).
    listed.push(...[1, 4, 7, 10, 11].map((level) => `assets/sfx/${bedFor(level)}.mp3`));
    expect(listed.sort()).toEqual(files.map((f) => `assets/sfx/${f}`).sort());
  });

  it("gives each fiend and boss its own voice", () => {
    const kinds = Object.values(EnemyType).filter((t) => t !== EnemyType.Dummy);
    expect(new Set(kinds.map((k) => clipFamily("kill", k))).size).toBe(kinds.length);
    expect(new Set(kinds.map((k) => clipFamily("windup", k))).size).toBe(kinds.length);
    expect(clipFamily("roar", EnemyType.Snowroller)).toBe("snowroller-charge");
    expect(clipFamily("shield", EnemyType.King)).toBe("finalboss-shield");
    expect(clipFamily("hit", EnemyType.Clapper)).toBe("clapper-hit");
    expect(clipFamily("hit", EnemyType.King)).toBe("finalboss-hit");
    // The toll with which it wakes is not lost under the swords.
    expect(CLIP_FAMILIES["clapper-notice"].gain).toBeGreaterThan(CLIP_FAMILIES["sword-slash"].gain);
    expect(CLIP_FAMILIES["clapper-notice"].gain).toBeGreaterThan(
      CLIP_FAMILIES["mudling-notice"].gain,
    );
    expect(clipFamily("hit", EnemyType.Dummy)).toBeUndefined();
    expect(clipFamily("coin")).toBeUndefined();
  });

  it("loads the voice of a boss only once it is there", async () => {
    const asked: string[] = [];
    const { make, press } = setup((path) => (asked.push(path), bytes(path)));
    const audio = make();
    press("KeyW");
    expect(asked.filter((p) => /clapper|morel|hog|finalboss/.test(p))).toEqual([]);
    const boss = { ...enemy, type: EnemyType.Hog, state: EnemyState.Asleep };
    audio.frame({ ...start, enemies: [boss] });
    audio.frame({ ...start, enemies: [boss] });
    expect(asked.filter((p) => p.includes("hog-"))).toHaveLength(18);
    expect(asked.filter((p) => /clapper|morel|finalboss/.test(p))).toEqual([]);
  });

  it("loads the voices of all four where they fight at once, and gives each its own", async () => {
    const asked: string[] = [];
    const { make, played, press, context } = setup((path) => (asked.push(path), bytes(path)));
    const audio = make();
    press("KeyW");
    const four = [10, 11, 12, 13].map((type) => ({
      ...enemy,
      id: type,
      type,
      state: EnemyState.Asleep as number,
    }));
    audio.frame({ ...start, enemies: four });
    for (const name of ["clapper", "morel", "hog", "finalboss"]) {
      expect(asked.filter((path) => path.includes(`${name}-`)).length, name).toBeGreaterThan(9);
    }
    await loaded();
    // One winds up while the others go on: the sound is that one's.
    context.currentTime = 1;
    const awake = four.map((boss) => ({ ...boss, state: EnemyState.Walk as number }));
    audio.frame({ ...start, enemies: awake });
    played.length = 0;
    context.currentTime = 5;
    audio.frame({
      ...start,
      enemies: awake.map((e) =>
        e.type === EnemyType.Morel ? { ...e, state: EnemyState.Cast } : e,
      ),
    });
    expect(played.length).toBeGreaterThan(0);
    expect(played.filter((path) => !String(path).includes("morel-"))).toEqual([]);
  });

  it("takes the variants in turn", async () => {
    const { make, played, press, context } = setup(bytes);
    const audio = make();
    press("KeyW");
    await loaded();
    for (let i = 0; i < 4; i++) {
      context.currentTime = i;
      audio.play("swing");
    }
    expect(played).toEqual([0, 1, 2, 0].map((v) => clipPath("sword-slash", v)));
  });

  it("spaces the blows on a boss, however many heroes strike it", async () => {
    const { make, played, press, context } = setup(bytes);
    const audio = make();
    press("KeyW");
    audio.frame({ ...start, enemies: [{ ...enemy, type: EnemyType.Clapper }] });
    await loaded();
    for (let i = 0; i <= 24; i++) {
      context.currentTime = i / 60;
      audio.play("hit", 1, EnemyType.Clapper);
    }
    expect(played).toEqual([0, 1, 2, 0].map((v) => clipPath("clapper-hit", v)));
  });

  it("goes round the three screams whichever Warrior taunts, also two at once", async () => {
    const { make, played, press, context } = setup(bytes);
    const audio = make();
    press("KeyW");
    await loaded();
    const taunting = (...slots: number[]) => ({
      ...start,
      heroes: [hero, mate].map((h) => ({
        ...h,
        action: slots.includes(h.slot) ? Action.Taunt : Action.None,
      })),
    });
    audio.frame(taunting());
    for (const slots of [[0, 1], [], [0], [], [1]]) {
      context.currentTime++;
      audio.frame(taunting(...slots));
    }
    expect(played).toEqual([0, 1, 2, 0].map((v) => clipPath("taunt", v)));
  });

  it("synthesises while a clip loads and when its file fails", async () => {
    const waiting = setup(() => new Promise(() => {}));
    const failing = setup();
    for (const { make, press, played } of [waiting, failing]) {
      const audio = make();
      press("KeyW");
      await loaded();
      audio.play("hurt");
      expect(played).toEqual([renderSound("hurt", 44100).length]);
    }
  });

  it("limits the voices, and keeps room for what matters", async () => {
    const { make, played, press, context } = setup(bytes);
    const audio = make();
    press("KeyW");
    await loaded();
    // Every clip lasts 0.5 s here, so these all sound together.
    for (let i = 0; i < 20; i++) {
      context.currentTime = i * 0.02;
      audio.play("hit", 1, EnemyType.Mudling);
      audio.play("kill", 1, EnemyType.Puffcap);
    }
    expect(played).toHaveLength(MAX_FIEND_VOICES);
    for (const name of ["swing", "coin", "item", "dodge", "skill", "exit"] as const) {
      audio.play(name);
    }
    expect(played).toHaveLength(MAX_VOICES);
    audio.play("hurt");
    expect(played).toHaveLength(MAX_VOICES + 1);
    context.currentTime = 10;
    audio.play("hit", 1, EnemyType.Mudling);
    expect(played).toHaveLength(MAX_VOICES + 2);
  });

  it("says nothing for a call without its clip, and rarely with one", async () => {
    const silent = setup();
    silent.make();
    silent.press("KeyW");
    await loaded();
    const { make, played, press, context } = setup(bytes);
    const audio = make();
    press("KeyW");
    await loaded();
    for (let i = 0; i < 10; i++) {
      context.currentTime = i * 0.1;
      audio.play("notice", 1, EnemyType.Puffcap);
    }
    expect(CALL_REPEAT_SECONDS.notice).toBeGreaterThan(0.9);
    expect(played).toEqual([clipPath("puffcap-notice", 0)]);
    const other = silent.make();
    silent.press("KeyW");
    await loaded();
    other.play("windup", 1, EnemyType.Mudling);
    expect(silent.played).toHaveLength(0);
  });

  it("stays silent while muted", async () => {
    const { make, played, press } = setup(bytes);
    const audio = make();
    press("KeyM");
    await loaded();
    audio.play("swing");
    expect(played).toHaveLength(0);
  });
});

describe("music in the game", () => {
  it("plays the boss track while a boss is awake, and the floor's again after", async () => {
    const asked: string[] = [];
    const { make, press } = setup((path) => (asked.push(path), bytes(path)));
    const audio = make();
    press("KeyW");
    const at = (type: number, state: number, over = false) => {
      audio.frame({ ...start, enemies: [{ ...enemy, type, state }], over });
      asked.length = 0;
      audio.floor(3);
      return asked.filter((p) => p.includes("music"));
    };
    expect(at(EnemyType.Clapper, EnemyState.Asleep)).toEqual([musicPath("dungeon-3")]);
    expect(at(EnemyType.Clapper, EnemyState.Walk)).toEqual([musicPath("boss-1")]);
    expect(at(EnemyType.King, EnemyState.Dazed)).toEqual([musicPath("finale-1")]);
    // Dead or lost, the floor's track is wanted again, which is loaded already.
    expect(at(EnemyType.King, EnemyState.Dying)).toEqual([]);
    expect(at(EnemyType.King, EnemyState.Walk, true)).toEqual([]);
  });

  it("starts with the first key and a floor, and M silences what is scheduled", async () => {
    const { make, played, press, gains } = setup(bytes);
    const audio = make();
    audio.floor(0);
    press("KeyW");
    audio.floor(undefined);
    await loaded();
    expect(played).toHaveLength(0);
    audio.floor(0);
    await loaded();
    audio.floor(0);
    expect(played).toEqual([musicPath(trackFor(0))]);
    expect(audio.echo).toBe(false);
    // Made on unlock, before the gain of any round: the only one that M turns off.
    expect(gains.filter((g) => g.gain.value === 0)).toHaveLength(0);
    press("KeyM");
    expect(gains.filter((g) => g.gain.value === 0)).toHaveLength(1);
    press("KeyM");
    expect(gains.filter((g) => g.gain.value === 0)).toHaveLength(0);
  });

  it("rings in the room of the place, one made for each and kept", async () => {
    const { context, make, press } = setup(bytes);
    const made: number[] = [];
    Object.assign(context, {
      createConvolver: () => {
        const room = { connect: (to: unknown) => to };
        Object.defineProperty(room, "buffer", {
          set: ({ duration }: { duration: number }) => made.push(duration),
        });
        return room;
      },
    });
    const audio = make();
    press("KeyW");
    await loaded();
    for (const level of [0, 1, 2, 4, 1, 7, 10]) audio.floor(level);
    const rooms = [1, 4, 7, 10].map((level) => placeLook(level).echo.seconds);
    expect(made.map((seconds) => Math.round(seconds * 10) / 10)).toEqual(rooms);
  });

  it("is not loaded for someone who has muted the game", async () => {
    const asked: string[] = [];
    const { make, press } = setup((path) => (asked.push(path), bytes(path)));
    const audio = make();
    press("KeyM");
    audio.floor(1);
    expect(audio.echo).toBe(true);
    await loaded();
    expect(asked).not.toContain(musicPath(trackFor(1)));
    press("KeyM");
    audio.floor(1);
    expect(asked).toContain(musicPath(trackFor(1)));
  });
});

describe("quiet changes in health", () => {
  const at = (health: number) => ({
    floor: 1,
    ownSlot: 0,
    heroes: [{ slot: 0, x: 0, y: 0, health, action: 0 }],
    enemies: [],
    gold: 0,
    gear: 0,
    exitOpen: false,
    cleared: false,
    over: false,
  });

  it("says nothing while resting or when a new floor raises the fallen", () => {
    for (const [from, to] of [
      [40, 41],
      [0, 100],
    ] as const) {
      const watcher = new SoundWatcher();
      watcher.watch(at(from));
      expect(watcher.watch(at(to))).toEqual([]);
    }
  });
});

describe("the dungeon itself", () => {
  const frame = (open: boolean, broken: boolean) => ({
    floor: 1,
    ownSlot: 0,
    heroes: [{ slot: 0, x: 0, y: 0, health: 10, action: 0 }],
    enemies: [],
    doors: [{ x: 40, y: 0, open }],
    containers: [
      { x: 40, y: 0, broken },
      { x: 5000, y: 0, broken },
    ],
    gold: 0,
    gear: 0,
    exitOpen: false,
    cleared: false,
    over: false,
  });

  it("creaks for a door and smashes for a barrel nearby", () => {
    const watcher = new SoundWatcher();
    expect(watcher.watch(frame(false, false))).toEqual([]);
    expect(watcher.watch(frame(true, false)).map((c) => c.name)).toEqual(["creak"]);
    expect(watcher.watch(frame(true, true)).map((c) => c.name)).toEqual(["smash"]);
    expect(watcher.watch(frame(true, true))).toEqual([]);
  });
});

describe("loading a sound file", () => {
  afterEach(() => vi.unstubAllGlobals());

  const answering = (protocol: string) => {
    const fetch = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 206 }));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("location", { protocol });
    return fetch;
  };

  it("asks the iOS app for all of it as a part, which alone is answered with a status", async () => {
    const fetch = answering("capacitor:");
    expect((await fetchBytes("assets/music/dungeon-1.m4a")).byteLength).toBe(3);
    expect(fetch).toHaveBeenCalledWith("assets/music/dungeon-1.m4a", {
      headers: { Range: "bytes=0-" },
    });
  });

  it("asks a website for the file as before", async () => {
    const fetch = answering("https:");
    await fetchBytes("assets/music/dungeon-1.m4a");
    expect(fetch).toHaveBeenCalledWith("assets/music/dungeon-1.m4a", undefined);
  });
});
