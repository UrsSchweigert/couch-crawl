import { Button, HeroClass } from "@couch-crawl/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PAD,
  PadReader,
  followGamepads,
  nextBox,
  padPlays,
  playWith,
  type PadButton,
  type PadLike,
} from "../src/gamepad";
import { Thumbs, type Sight } from "../src/thumbs";
import { screenDirToWorld } from "../src/view";

const pad = (held: readonly PadButton[] = [], axes: readonly number[] = [0, 0, 0, 0]): PadLike => ({
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.some((b) => PAD[b] === i) })),
  axes,
});

describe("reading a controller", () => {
  it("tells of a button once as it goes down and once as it comes up", () => {
    const reader = new PadReader();
    expect([...reader.read(pad(["a"]), 0).down]).toEqual(["a"]);
    const held = reader.read(pad(["a"]), 16);
    expect([held.down.size, held.up.size]).toEqual([0, 0]);
    expect([...reader.read(pad(), 32).up]).toEqual(["a"]);
  });

  it("takes the stick or the cross, but not a stick at rest", () => {
    const reader = new PadReader();
    expect(reader.read(pad([], [0.12, -0.08]), 0).way).toBeUndefined();
    const { way } = reader.read(pad([], [0.4, 0.3]), 0);
    expect(way!.x).toBeCloseTo(0.8);
    expect(way!.y).toBeCloseTo(0.6);
    expect(reader.read(pad(["up"], [0.9, 0]), 0).way).toEqual({ x: 0, y: -1 });
    // One with fewer parts than usual.
    expect(reader.read({ buttons: [], axes: [] }, 0).way).toBeUndefined();
  });

  it("goes one step in a menu, and on while it is held", () => {
    const reader = new PadReader();
    const down = pad(["down"]);
    const steps = [0, 100, 300, 400, 500, 560].map((now) => !!reader.read(down, now).step);
    expect(steps).toEqual([true, false, false, true, false, true]);
    expect(reader.read(pad(["right"]), 570).step).toEqual({ x: 1, y: 0 });
    expect(reader.read(pad(), 580).step).toBeUndefined();
  });
});

describe("a controller in a menu", () => {
  const box = (left: number, top: number, width = 100, height = 40) => ({
    left,
    top,
    width,
    height,
  });
  it("goes to what lies ahead, straight before aslant", () => {
    const boxes = [box(0, 50), box(120, 50), box(0, 100), box(240, 0)];
    expect(nextBox(box(0, 0), { x: 0, y: 1 }, boxes)).toBe(0);
    expect(nextBox(box(0, 0), { x: 1, y: 0 }, boxes)).toBe(3);
    expect(nextBox(box(0, 0), { x: -1, y: 0 }, boxes)).toBe(-1);
  });
});

describe("a controller that goes away", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("holds nothing any more, also when it is back", () => {
    const heard = new Map<string, () => void>();
    let [there, picture]: [PadLike | undefined, ((now: number) => void) | undefined] = [
      undefined,
      undefined,
    ];
    let now = 0;
    vi.stubGlobal("window", {
      addEventListener: (name: string, then: () => void) => heard.set(name, then),
    });
    vi.stubGlobal("document", {
      documentElement: { classList: { add: () => undefined } },
      querySelector: () => null,
    });
    vi.stubGlobal("navigator", {
      getGamepads: () => [there ? { connected: true, mapping: "standard", ...there } : null],
    });
    vi.stubGlobal("requestAnimationFrame", (then: (now: number) => void) => (picture = then));
    /** The next picture with this controller, or with none. */
    const next = (held?: PadLike): void => {
      there = held;
      const draw = picture;
      picture = undefined;
      draw?.((now += 16));
    };
    const thumbs = new Thumbs();
    padPlays(thumbs, () => true);
    followGamepads();
    heard.get("gamepadconnected")!();
    next(pad(["a"], [1, 0]));
    expect(thumbs.attacking).toBe(true);
    expect(thumbs.padWay).toBeDefined();
    next();
    expect(thumbs.attacking).toBe(false);
    expect(thumbs.padWay).toBeUndefined();
    // It asks no more until there is one again, whose first press counts as one.
    expect(picture).toBeUndefined();
    heard.get("gamepadconnected")!();
    next(pad(["a"]));
    expect(thumbs.attacking).toBe(true);
    next(pad());
    expect(thumbs.attacking).toBe(false);
  });
});

describe("a controller in play", () => {
  const sight: Sight = {
    ...{ hero: { x: 0, y: 0 }, heroClass: HeroClass.Ranger, fiends: [], things: [] },
    ...{ seen: () => true, turned: false },
  };
  it("walks, attacks as long as it is held, and presses the rest", () => {
    const [thumbs, reader] = [new Thumbs(), new PadReader()];
    playWith(thumbs, reader.read(pad(["a"], [1, 0]), 0));
    const right = screenDirToWorld(1, 0);
    for (let i = 0; i < 60; i++) {
      const { stickX, buttons } = thumbs.sample(sight);
      expect(stickX).toBeCloseTo(right.x);
      expect(buttons).toBe(Button.Attack);
    }
    playWith(thumbs, reader.read(pad(), 1000));
    for (let i = 0; i < 10; i++) thumbs.sample(sight);
    expect(thumbs.sample(sight)).toMatchObject({ stickX: 0, stickY: 0, buttons: 0 });
    for (const [name, button] of [
      ["b", Button.Dodge],
      ["x", Button.Skill1],
      ["y", Button.Skill2],
      ["r1", Button.Skill3],
      ["l1", Button.Potion],
      ["r2", Button.Use],
      ["l2", Button.Skill4],
      // The stick one walks with is pressed by accident.
      ["l3", 0],
      ["r3", Button.Skill5],
    ] as const) {
      thumbs.clear();
      playWith(thumbs, reader.read(pad([name]), 2000));
      expect(thumbs.sample(sight).buttons, name).toBe(button);
    }
  });
});
