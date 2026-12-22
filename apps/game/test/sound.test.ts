import { describe, expect, it } from "vitest";
import { Action, EnemyState } from "@couch-crawl/sim";
import manifest from "../../../tools/audio/manifest.json" with { type: "json" };
import { checkAll, measure, problems } from "../../../tools/audio/loudness";
import { GameAudio } from "../src/sound";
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

  it("finds what is wrong with a bad sound", () => {
    // Half a second of silence, then full scale.
    const bad = new Float32Array(48000).fill(1, 24000);
    expect(problems(measure(bad, 48000), 0.5)).toHaveLength(5);
    expect(problems(measure(new Float32Array(100), 48000), 1).length).toBeGreaterThan(0);
  });
});

const hero = { slot: 0, x: 0, y: 0, health: 100, action: 0 };
const mate = { ...hero, slot: 1, x: 100 };
const enemy = { id: 7, x: 0, y: 0, health: 1, state: EnemyState.Walk as number };
const start: SoundFrame = {
  floor: "a",
  ownSlot: 0,
  heroes: [hero, mate],
  enemies: [enemy],
  gold: 0,
  items: 0,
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

  it("notices changes of live objects that the caller reuses", () => {
    const live = { ...enemy };
    const watcher = new SoundWatcher();
    const frame = { ...start, enemies: [live] };
    watcher.watch(frame);
    live.health = 0.5;
    expect(watcher.watch(frame)).toEqual([{ name: "hit", gain: 1 }]);
  });

  it("hears the own hero hurt and healed, and anybody going down and up", () => {
    expect(heard({ heroes: [{ ...hero, health: 60 }, mate] })).toEqual(["hurt"]);
    expect(heard({ heroes: [hero, { ...mate, health: 60 }] })).toEqual([]);
    expect(heard({}, {})).toEqual([]);
    const hurt = { heroes: [{ ...hero, health: 60 }, mate] };
    expect(heard({ heroes: [hero, mate] }, hurt)).toEqual(["heal"]);
    const down = { heroes: [hero, { ...mate, health: 0 }] };
    expect(heard(down)).toEqual(["downed"]);
    // A revive gives 40 health; a restart raises the fallen to full.
    expect(heard({ heroes: [hero, { ...mate, health: 40 }] }, down)).toEqual(["revived"]);
    expect(heard({ heroes: [hero, mate] }, { ...down, over: true })).toEqual([]);
  });

  it("hears the own actions only", () => {
    const acting = (action: number) => heard({ heroes: [{ ...hero, action }, mate] });
    expect(acting(Action.Swing)).toEqual(["swing"]);
    expect(acting(Action.BackOff)).toEqual(["skill"]);
    expect(acting(Action.Dodge)).toEqual(["dodge"]);
    expect(heard({ heroes: [hero, { ...mate, action: Action.Swing }] })).toEqual([]);
  });

  it("hears pickups and the run's turns", () => {
    expect(heard({ gold: 5, items: 1 })).toEqual(["coin", "item"]);
    expect(heard({ exitOpen: true })).toEqual(["exit"]);
    expect(heard({ cleared: true }, { exitOpen: true })).toEqual(["cleared"]);
    expect(heard({ over: true })).toEqual(["over"]);
  });
});

/** Just enough of an AudioContext to see what would be played. */
function fakeContext() {
  const played: number[] = [];
  const node = () => ({ gain: { value: 1 }, connect: (to: unknown) => to });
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
    createGain: node,
    createDynamicsCompressor: node,
    createBuffer: (_: number, length: number) => {
      const data = new Float32Array(length);
      return { length, getChannelData: () => data };
    },
    createBufferSource: () => {
      const source = {
        ...node(),
        buffer: undefined as { length: number } | undefined,
        start: () => played.push(source.buffer!.length),
      };
      return source;
    },
  };
  return { context, played };
}

function setup() {
  const target = new EventTarget();
  const store = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  const { context, played } = fakeContext();
  const createContext = () => context as unknown as AudioContext;
  const make = () => new GameAudio({ target, storage, createContext });
  const press = (code: string, extra: object = {}) =>
    target.dispatchEvent(Object.assign(new Event("keydown"), { code, ...extra }));
  return { target, context, played, make, press };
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

describe("quiet changes in health", () => {
  const at = (health: number) => ({
    floor: 1,
    ownSlot: 0,
    heroes: [{ slot: 0, x: 0, y: 0, health, action: 0 }],
    enemies: [],
    gold: 0,
    items: 0,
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
