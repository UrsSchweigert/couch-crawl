import { describe, expect, it } from "vitest";
import { Action, EnemyState, EnemyType, SKILLS } from "@couch-crawl/sim";
import {
  type Effect,
  type EffectFrame,
  type EffectKind,
  EffectWatcher,
} from "../src/effectsEvents";
import { COLORS, EffectStore, MAX_PARTICLES, MAX_SHAPES } from "../src/effectsParticles";

const hero = { slot: 0, x: 0, y: 0, aimX: 1, aimY: 0, action: 0, health: 60, revive: 0 };
const fiend = {
  id: 1,
  type: EnemyType.Mudling as number,
  x: 30,
  y: 0,
  facing: 0,
  health: 1,
  state: EnemyState.Walk as number,
};
const base: EffectFrame = {
  floor: "a",
  ownSlot: 0,
  heroes: [hero],
  enemies: [fiend],
  shots: [],
  over: false,
};

/** The kinds that the second of two frames brings. */
function after(
  second: Partial<EffectFrame>,
  first: Partial<EffectFrame> = {},
  ticks = 1,
): EffectKind[] {
  const watcher = new EffectWatcher();
  watcher.watch({ ...base, ...first }, 0, 0);
  return watcher.watch({ ...base, ...first, ...second }, ticks, 1000).map((e) => e.kind);
}

describe("watching frames", () => {
  it("is silent on the first frame and on a new floor", () => {
    const watcher = new EffectWatcher();
    expect(watcher.watch(base, 0, 0)).toEqual([]);
    const next = { ...base, floor: "b", heroes: [{ ...hero, action: Action.Swing }] };
    expect(watcher.watch(next, 1, 16)).toEqual([]);
  });

  it("sees each ability once, when it starts", () => {
    const actions = [
      [Action.Swing, "swing"],
      [Action.BigSweep, "sweep"],
      [Action.BackOff, "backOff"],
      [Action.Taunt, "taunt"],
      [Action.Dodge, "dodge"],
      [Action.Bolt, "bolt"],
      [Action.Mend, "mend"],
      [Action.HealingCircle, "circle"],
      [Action.Flash, "flash"],
      [Action.Shot, "shot"],
      [Action.Volley, "volley"],
      [Action.Snare, "snare"],
      [Action.Stealth, "stealth"],
    ] as const;
    for (const [action, kind] of actions) {
      const heroes = [{ ...hero, action }];
      expect(after({ heroes })).toEqual([kind]);
      expect(after({ heroes }, { heroes })).toEqual([]);
    }
  });

  it("tells a potion from slow recovery", () => {
    expect(after({ heroes: [{ ...hero, health: 100 }] })).toEqual(["potion"]);
    expect(after({ heroes: [{ ...hero, health: 61 }] })).toEqual([]);
    // A healing circle.
    expect(after({ heroes: [{ ...hero, health: 64 }] })).toEqual(["soothed"]);
  });

  it("sees hurt, downed and revived, but no revival at a restart", () => {
    const down = [{ ...hero, health: 0 }];
    expect(after({ heroes: [{ ...hero, health: 50 }] })).toEqual(["hurt"]);
    expect(after({ heroes: down })).toEqual(["downed"]);
    expect(after({ heroes: [hero] }, { heroes: down })).toEqual(["revived"]);
    expect(after({ heroes: [hero], over: false }, { heroes: down, over: true })).toEqual([]);
  });

  it("sees a hit, and only the death for the last one", () => {
    expect(after({ enemies: [{ ...fiend, health: 0.5 }] })).toEqual(["hit"]);
    const dying = { ...fiend, health: 0, state: EnemyState.Dying };
    expect(after({ enemies: [dying] })).toEqual(["death"]);
    expect(after({ enemies: [dying] }, { enemies: [dying] })).toEqual([]);
    // Gone may only mean out of view.
    expect(after({ enemies: [] })).toEqual([]);
  });

  it("swipes after a full windup, not after one cut short", () => {
    const winding = [{ ...fiend, state: EnemyState.Windup }];
    const recovering = [{ ...fiend, state: EnemyState.Recover }];
    const run = (ticks: number): EffectKind[] => {
      const watcher = new EffectWatcher();
      watcher.watch(base, 0, 0);
      watcher.watch({ ...base, enemies: winding }, 0, 16);
      return watcher.watch({ ...base, enemies: recovering }, ticks, 600).map((e) => e.kind);
    };
    expect(run(36)).toEqual(["swipe"]);
    expect(run(8)).toEqual([]);
  });

  it("follows a charge to its end", () => {
    const big = { ...fiend, type: EnemyType.Boulderback };
    const charging = [{ ...big, state: EnemyState.Charge }];
    expect(after({ enemies: charging }, { enemies: [big] })).toEqual(["chargeTrail"]);
    const done = [{ ...big, state: EnemyState.Recover }];
    expect(after({ enemies: done }, { enemies: charging })).toEqual(["chargeEnd"]);
  });

  it("bursts a shot that ran out, not one that left the view", () => {
    const shot = { id: 9, x: 0, y: 0, fuse: 60 };
    expect(after({ shots: [shot] })).toEqual(["spit"]);
    expect(after({ shots: [] }, { shots: [{ ...shot, fuse: 2 }] })).toEqual(["burst"]);
    expect(after({ shots: [] }, { shots: [{ ...shot, fuse: 40 }] })).toEqual([]);
  });
});

describe("pools", () => {
  const effect = (kind: EffectKind, own: boolean, slot = own ? 0 : -1): Effect => ({
    kind,
    x: 0,
    y: 0,
    angle: 0,
    slot,
    type: EnemyType.Boulderback,
    own,
  });

  it("never holds more than the caps, and lets the own hero through", () => {
    const store = new EffectStore();
    for (let i = 0; i < 200; i++) store.emit(effect("death", false), 0xffffff);
    for (let i = 0; i < 100; i++) store.emit(effect("sweep", false, 3), 0xffffff);
    expect(store.count).toBe(MAX_PARTICLES);
    expect(store.shapes.length).toBe(MAX_SHAPES);
    store.emit(effect("potion", true), 0x123456);
    store.emit(effect("swing", true), 0x123456);
    expect(store.count).toBe(MAX_PARTICLES);
    expect(store.particles.some((p) => p.important)).toBe(true);
    expect(store.shapes.at(-1)).toMatchObject({ color: 0x123456, alpha: 1 });
  });

  it("empties itself and uses the same objects again", () => {
    const store = new EffectStore();
    for (let i = 0; i < 100; i++) store.emit(effect("death", false), 0xffffff);
    const made = store.particles.length;
    for (let i = 0; i < 60; i++) store.update(0.05);
    expect(store.count).toBe(0);
    expect(store.shapes).toEqual([]);
    for (let i = 0; i < 100; i++) store.emit(effect("death", false), 0xffffff);
    expect(store.particles.length).toBe(made);
    expect(new Set(store.particles).size).toBe(made);
  });

  it("keeps others faint", () => {
    const store = new EffectStore();
    store.emit(effect("swing", false, 2), 0xffffff);
    expect(store.shapes[0]!.alpha).toBeCloseTo(0.35);
  });

  it("shouts in a colour of its own, neither healing nor a warning", () => {
    const store = new EffectStore();
    store.emit(effect("taunt", true), 0x56b4e9);
    const rings = store.shapes.filter((s) => s.kind === "ring");
    expect(rings.map((s) => s.color)).toEqual([COLORS.shout, COLORS.shout]);
    expect(rings[0]!.radius).toBe(SKILLS[2].range);
    expect([COLORS.heal, 0xff1f4b]).not.toContain(COLORS.shout);
  });

  it("never uses the red of the warnings", () => {
    const store = new EffectStore();
    const kinds: EffectKind[] = ["hurt", "downed", "death", "burst", "chargeEnd", "swipe"];
    for (const kind of kinds) store.emit(effect(kind, true), 0x56b4e9);
    const tints = [
      ...store.particles.slice(0, store.count).map((p) => p.tint),
      ...store.shapes.map((s) => s.color),
    ];
    expect(tints).not.toContain(0xff1f4b);
  });
});
