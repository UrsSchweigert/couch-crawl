import { describe, expect, it } from "vitest";
import { Action, EnemyState, EnemyType, Missile, SKILLS, TrapPhase } from "@couch-crawl/sim";
import {
  type Effect,
  type EffectFrame,
  type EffectKind,
  EffectWatcher,
} from "../src/effectsEvents";
import { blowsOnBoss } from "../src/effectsHits";
import { joltOf } from "../src/effectsLooks";
import { COLORS, EffectStore, MAX_MARKS, MAX_PARTICLES, MAX_SHAPES } from "../src/effectsParticles";
import { FINE, GRAND, weaponColors } from "../src/weaponColors";
import { ROSE } from "../src/roseWindow";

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
      [Action.Brace, "brace"],
      [Action.Guardian, "guardian"],
      [Action.Inspire, "inspire"],
      [Action.NewDawn, "newDawn"],
      [Action.FireArrow, "fireArrow"],
      [Action.ArrowRain, "arrowRain"],
      [Action.Orb, "orb"],
      [Action.Pillar, "moonCast"],
      [Action.Tide, "tide"],
      [Action.Beam, "beam"],
      [Action.Mark, "mark"],
      [Action.Moonrise, "moonCast"],
      [Action.TwinCut, "twinCut"],
      [Action.Lunge, "lunge"],
      [Action.Trip, "trip"],
      [Action.Soot, "soot"],
      [Action.QuickHands, "quickHands"],
      [Action.Everywhere, "everywhere"],
    ] as const;
    for (const [action, kind] of actions) {
      const heroes = [{ ...hero, action }];
      expect(after({ heroes }, { enemies: [] })).toEqual([kind]);
      // Everywhere at Once goes on striking, but it starts only once.
      expect(after({ heroes }, { heroes })).not.toContain(kind);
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

describe("impacts", () => {
  /** Plays the frames 50 ms apart and gives back everything after the first. */
  function play(...frames: Partial<EffectFrame>[]): Effect[] {
    const watcher = new EffectWatcher();
    return frames.flatMap((frame, i) => watcher.watch({ ...base, ...frame }, i * 3, i * 50));
  }
  const find = (effects: Effect[], kind: EffectKind): Effect[] =>
    effects.filter((e) => e.kind === kind);
  const doing = (action: number, more = {}) => [{ ...hero, action, ...more }];
  const hurt = [{ ...fiend, health: 0.5 }];
  const arrow = { id: 5, kind: Missile.Arrow, x: 0, y: 0, angle: 0, radius: 0 };
  const king = { ...fiend, type: EnemyType.Boulderback, boss: EnemyType.King, x: 50 };

  it("lands each blow on whom it hit, also when the health follows later", () => {
    const blows = [
      [Action.Swing, "cut"],
      [Action.BigSweep, "crush"],
      [Action.BackOff, "shove"],
      [Action.Flash, "burn"],
    ] as const;
    for (const [action, kind] of blows) {
      const heroes = doing(action);
      expect(find(play({}, { heroes, enemies: hurt }), kind)).toMatchObject([{ own: true }]);
      expect(find(play({}, { heroes }, { heroes, enemies: hurt }), kind)).toHaveLength(1);
      const dead = [{ ...fiend, health: 0, state: EnemyState.Dying }];
      const last = play({}, { heroes, enemies: dead }).map((e) => e.kind);
      expect(last).toContain(kind);
      expect(last).toContain("death");
    }
  });

  it("does not credit a swing with an enemy behind the hero or far away", () => {
    for (const x of [-50, 200]) {
      const enemies = [{ ...fiend, x }];
      const effects = play(
        { enemies },
        { heroes: doing(Action.Swing), enemies: [{ ...enemies[0]!, health: 0.5 }] },
      );
      expect(find(effects, "cut")).toEqual([]);
      expect(find(effects, "hit")).toHaveLength(1);
    }
  });

  it("strikes a boss at once, but not through the shield or its sleep", () => {
    const swing = (state: number): Effect[] => {
      const enemies = [{ ...king, state }];
      return find(play({ enemies }, { heroes: doing(Action.Swing), enemies }), "cut");
    };
    expect(swing(EnemyState.Dazed)).toMatchObject([{ boss: EnemyType.King }]);
    expect(swing(EnemyState.Walk)).toEqual([]);
    expect(swing(EnemyState.Asleep)).toEqual([]);
    // Each is heard once; its shield and what it does itself are not blows.
    expect(blowsOnBoss(swing(EnemyState.Dazed))).toHaveLength(1);
    const { boss, ...plain } = swing(EnemyState.Dazed)[0]!;
    expect(blowsOnBoss([plain, { ...plain, kind: "slam", boss: boss! }])).toEqual([]);
  });

  it("ends a missile in an enemy, a wall or nothing, for the hero who sent it", () => {
    const heroes = doing(Action.Shot);
    const far = [{ ...fiend, x: 100 }];
    const flight = (x: number, more: Partial<EffectFrame>): Effect[] =>
      play(
        { enemies: far, ...more },
        { heroes, enemies: far, ...more, missiles: [arrow] },
        { heroes, enemies: far, ...more, missiles: [{ ...arrow, x }] },
        { heroes, enemies: far, ...more, missiles: [] },
      );
    expect(find(flight(70, {}), "pierce")).toMatchObject([{ own: true, slot: 0 }]);
    expect(find(flight(20, {}), "fizzle")).toHaveLength(1);
    expect(find(flight(20, { solid: (x) => x > 40 }), "wall")).toHaveLength(1);
    // The loss of health it causes is not somebody's blow on top.
    const light = { ...arrow, kind: Missile.Light, x: 25 };
    const zapped = play(
      {},
      { heroes: doing(Action.Bolt), missiles: [light] },
      { heroes: doing(Action.Bolt), missiles: [], enemies: hurt },
    );
    expect(find(zapped, "zap")).toHaveLength(1);
  });

  it("lights whom a burning arrow hits, and keeps them alight", () => {
    const heroes = doing(Action.FireArrow);
    const fire = { ...arrow, kind: Missile.FireArrow, x: 25 };
    const burning = [{ ...fiend, health: 0.9, burning: true }];
    const effects = play(
      {},
      { heroes, missiles: [fire] },
      { heroes, missiles: [], enemies: burning },
      { enemies: burning },
      { enemies: burning },
      { enemies: burning },
    );
    expect(find(effects, "emberTrail")).toMatchObject([{ own: true }]);
    expect(find(effects, "ignite")).toMatchObject([{ own: true, slot: 0 }]);
    expect(find(effects, "flames").length).toBeGreaterThan(0);
    expect(find(effects, "arrowTrail")).toEqual([]);
    const later = play({ enemies: burning }, { enemies: [{ ...burning[0]!, health: 0.8 }] });
    // One second of the fire is nobody's blow.
    expect(later.map((e) => e.kind)).toEqual(["hit", "flames"]);
  });

  it("tells the light of a New Dawn from a potion", () => {
    const friend = { ...hero, slot: 1, x: 80, health: 20 };
    const down = { ...hero, slot: 2, x: 90, health: 0 };
    const effects = play(
      { heroes: [hero, friend, down], enemies: [] },
      {
        heroes: [...doing(Action.NewDawn), { ...friend, health: 80 }, { ...down, health: 50 }],
        enemies: [],
      },
    );
    expect(effects.map((e) => e.kind)).toEqual(["newDawn", "mended", "revived"]);
  });

  it("shows whom a Guardian calls", () => {
    const enemies = [
      { ...fiend, x: 150 },
      { ...fiend, id: 2, x: 200 },
    ];
    const effects = play({ enemies }, { enemies, heroes: doing(Action.Guardian) });
    expect(find(effects, "taunted")).toMatchObject([{ x: 150 }]);
  });

  it("shows a point-blank shot that nobody saw fly", () => {
    const effects = play({}, { heroes: doing(Action.Shot), enemies: hurt });
    expect(find(effects, "pierce")).toHaveLength(1);
  });

  it("sends a Mend from the healer to the hurt, and tells it from a potion", () => {
    const friend = { ...hero, slot: 1, x: 80, health: 20 };
    const effects = play(
      { heroes: [hero, friend], enemies: [] },
      { heroes: [...doing(Action.Mend), { ...friend, health: 65 }], enemies: [] },
    );
    expect(find(effects, "mended")).toMatchObject([{ slot: 1, x: 80 }]);
    expect(find(effects, "stream")).toMatchObject([{ x: 0, to: { x: 80, y: 0 }, own: true }]);
    expect(find(effects, "potion")).toEqual([]);
  });

  it("sends the light of a Mend after health that was there first", () => {
    const [hurtHero, cleric] = [
      { ...hero, health: 20 },
      { ...hero, slot: 1, x: 80 },
    ];
    const effects = play(
      { heroes: [hurtHero, cleric], enemies: [] },
      { heroes: [hero, cleric], enemies: [] },
      { heroes: [hero, { ...cleric, action: Action.Mend }], enemies: [] },
    );
    expect(find(effects, "stream")).toMatchObject([{ slot: 1, x: 80, to: { x: 0, y: 0 } }]);
  });

  it("does not end the furthest missile when the server has sent all it can", () => {
    const missiles = Array.from({ length: 16 }, (_, i) => ({ ...arrow, id: i, x: 200 + i * 10 }));
    const gone = (id: number): Effect[] =>
      play({ missiles, enemies: [] }, { missiles: missiles.filter((m) => m.id !== id) });
    expect(find(gone(15), "fizzle")).toEqual([]);
    expect(find(gone(3), "fizzle")).toHaveLength(1);
  });

  it("sees circles, nets and patches land once", () => {
    const zones = [
      [Missile.Circle, Action.HealingCircle, "circleLaid"],
      [Missile.Net, Action.Snare, "netLands"],
      [Missile.Patch, Action.None, "patchLands"],
      [Missile.Rain, Action.ArrowRain, "rainBegins"],
    ] as const;
    for (const [kind, action, effect] of zones) {
      const next = { heroes: doing(action), missiles: [{ ...arrow, kind, x: 90, radius: 80 }] };
      expect(find(play({}, next, next), effect)).toMatchObject([{ radius: 80, x: 90 }]);
    }
  });

  it("raises dust where the Supper bell came down, not where its hero fell or left", () => {
    const bell = { id: 9, x: 40, y: 20, fuse: 2 };
    expect(after({ bell: undefined }, { bell })).toEqual(["bellLands"]);
    expect(after({ bell: undefined }, { bell: { ...bell, fuse: 90 } })).toEqual([]);
    expect(after({ bell: { ...bell, fuse: 1 } }, { bell })).toEqual([]);
  });

  it("tells a boss's slam and hammer from a spore", () => {
    const land = (radius: number, enemy: typeof king): EffectKind[] => {
      const shot = { id: 9, x: 0, y: 0, fuse: 2, radius };
      const enemies = [enemy];
      return play({ enemies, shots: [shot] }, { enemies, shots: [] }).map((e) => e.kind);
    };
    expect(land(140, king)).toContain("slam");
    expect(land(60, king)).toContain("hammer");
    expect(land(40, king)).toContain("burst");
  });

  it("sees a boss wake, lose its shield and fall", () => {
    const at = (state: number) => ({ enemies: [{ ...king, state }] });
    const { Asleep, Recover, Dazed, Dying } = EnemyState;
    const kinds = play(at(Asleep), at(Recover), at(Dazed), at(Dying)).map((e) => e.kind);
    expect(kinds).toEqual(["wake", "shieldBreak", "bossDeath"]);
  });

  it("sees traps click and strike, barrels break, a dodge end and Stealth end", () => {
    const trap = (phase: number) => ({ traps: [{ x: 0, y: 0, phase }] });
    const traps = play(trap(TrapPhase.Armed), trap(TrapPhase.Warning), trap(TrapPhase.Up));
    expect(traps.map((e) => e.kind)).toEqual(["trapClick", "trapStrike"]);
    const containers = [{ x: 5, y: 5 }];
    const barrels = play(
      { containers, broken: new Set() },
      { containers, broken: new Set([0]) },
      { containers, broken: new Set([0]) },
    );
    expect(barrels.map((e) => e.kind)).toEqual(["smash"]);
    const rest = play({ heroes: doing(Action.Dodge, { hidden: true }) }, {});
    expect(rest.map((e) => e.kind)).toEqual(["dodgeEnd", "appear"]);
  });

  it("shakes the screen for the own hero and the bosses only", () => {
    const effect = { x: 0, y: 0, angle: 0, slot: 1, type: 0, own: false };
    expect(joltOf({ ...effect, kind: "sweep", own: true })).toBeGreaterThan(0);
    expect(joltOf({ ...effect, kind: "sweep" })).toBe(0);
    expect(joltOf({ ...effect, kind: "chargeEnd" })).toBe(0);
    expect(joltOf({ ...effect, kind: "chargeEnd", boss: EnemyType.Hog })).toBeGreaterThan(0);
    expect(joltOf({ ...effect, kind: "hurt", own: true })).toBe(0);
    expect(joltOf({ ...effect, kind: "hurt", own: true, big: true })).toBeGreaterThan(0);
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

  it("keeps a few marks, the own ones longest", () => {
    const store = new EffectStore();
    store.emit(effect("sweep", true), 0xffffff);
    for (let i = 0; i < 50; i++) store.emit(effect("slam", false), 0xffffff);
    expect(store.marks).toHaveLength(MAX_MARKS);
    expect(store.marks[0]!.own).toBe(true);
    for (let i = 0; i < 100; i++) store.update(0.05);
    expect(store.marks).toEqual([]);
  });

  it("makes less of everything but the own hero's effects when much is going on", () => {
    const made = (store: EffectStore, own: boolean): number => {
      const before = store.count;
      store.emit(effect("death", own), 0xffffff);
      return store.count - before;
    };
    const quiet = made(new EffectStore(), false);
    const store = new EffectStore();
    while (store.count < MAX_PARTICLES / 2) store.emit(effect("death", false), 0xffffff);
    expect(made(store, false)).toBeLessThan(quiet * 0.7);
    expect(made(store, true)).toBe(quiet);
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
    const rings = store.shapes.filter((s) => s.kind === "brass");
    expect(rings).toHaveLength(3);
    expect(new Set(rings.map((s) => s.color))).toEqual(new Set([COLORS.shout]));
    expect(rings[0]!.radius).toBe(SKILLS[2].range);
    expect([COLORS.heal, 0xff1f4b]).not.toContain(COLORS.shout);
  });

  it("never comes near the red of the warnings, also as sparks cool", () => {
    const store = new EffectStore();
    const heroes: EffectKind[] = ["swing", "sweep", "backOff", "taunt", "cut", "crush", "shove"];
    const casts: EffectKind[] = ["zap", "circleLaid", "mended", "flash", "volley", "netLands"];
    const rest: EffectKind[] = ["stealth", "dodgeTrail", "potion", "hurt", "downed", "revived"];
    const fiends: EffectKind[] = ["death", "burst", "chargeEnd", "swipe"];
    const newer: EffectKind[] = ["brace", "guardian", "inspire", "newDawn", "fireArrow", "ignite"];
    const rain: EffectKind[] = ["emberTrail", "flames", "arrowRain", "rainBegins", "rainFalls"];
    const moon: EffectKind[] = [
      "orb",
      "orbTrail",
      "orbBursts",
      "moonCast",
      "moonLaid",
      "moonFalls",
    ];
    const mage: EffectKind[] = ["tide", "beam", "mark", "moonlit"];
    const rogue: EffectKind[] = ["twinCut", "lunge", "trip", "soot", "quickHands", "quickTrail"];
    const dance: EffectKind[] = ["everywhere", "afterImage", "stab", "tripped"];
    store.emit({ ...effect("stab", true), blind: true }, 0x56b4e9);
    const latest = [...moon, ...mage, ...rogue, ...dance];
    for (const kind of [...heroes, ...casts, ...rest, ...fiends, ...newer, ...rain, ...latest]) {
      for (const look of [0, 1, 2]) {
        const weapon = weaponColors(look);
        store.emit({ ...effect(kind, true), ...(weapon ? { weapon } : {}) }, 0x56b4e9);
      }
    }
    expect(Object.values({ ...GRAND }).every((c) => ((c >> 8) & 255) >= 0x50)).toBe(true);
    const alive = store.particles.slice(0, store.count);
    const tints = [
      ...alive.flatMap((p) => [p.tint, p.cool]),
      ...store.shapes.map((s) => s.color),
      ...store.marks.map((m) => m.color),
    ];
    // 0xff1f4b: much red, little of the rest.
    const alarming = tints.filter((c) => c >> 16 > 150 && ((c >> 8) & 255) < 0x40);
    expect(alarming).toEqual([]);
  });
});

describe("the colours of a weapon", () => {
  const attack = (action: number, look: 0 | 1 | 2, ownSlot = 0): Effect[] => {
    const watcher = new EffectWatcher();
    const looks = [look, 0] as const;
    watcher.watch({ ...base, ownSlot, heroes: [{ ...hero, looks }] }, 0, 0);
    return watcher.watch(
      {
        ...base,
        ownSlot,
        heroes: [{ ...hero, looks, action }],
        enemies: [{ ...fiend, health: 0.5 }],
      },
      1,
      1000,
    );
  };
  const tints = (effects: readonly Effect[]): Set<number> => {
    const store = new EffectStore();
    for (const e of effects) store.emit(e, 0x123456);
    return new Set(store.particles.slice(0, store.count).map((p) => p.tint));
  };

  it("are none for a plain one, pale blue for a fine and fire for a grand one", () => {
    expect([undefined, 0, 1, 2].map(weaponColors)).toEqual([undefined, undefined, FINE, GRAND]);
  });

  it("show in every hero's blow and in what it hits, not only in the own one's", () => {
    for (const ownSlot of [0, 5]) {
      const effects = attack(Action.Swing, 2, ownSlot);
      expect(effects.map((e) => [e.kind, e.weapon])).toEqual([
        ["swing", GRAND],
        ["cut", GRAND],
        ["hit", undefined],
      ]);
      expect(tints(effects)).toContain(GRAND.spark);
      expect(tints(attack(Action.Swing, 1, ownSlot))).toContain(FINE.spark);
    }
    expect(tints(attack(Action.Swing, 0))).toContain(COLORS.spark);
    expect(attack(Action.Swing, 0).every((e) => !("weapon" in e))).toBe(true);
  });

  it("stay with an arrow or light on its way, whatever its hero holds by then", () => {
    for (const [kind, ends] of [
      [Missile.Arrow, "pierce"],
      [Missile.Light, "zap"],
    ] as const) {
      const shot = { id: 7, kind, x: 20, y: 0, angle: 0, radius: 0, look: 1 };
      const watcher = new EffectWatcher();
      const heroes = [{ ...hero, looks: [2, 0] as const }];
      watcher.watch({ ...base, heroes, missiles: [shot] }, 0, 0);
      const effects = watcher.watch({ ...base, heroes, missiles: [] }, 1, 1000);
      expect(effects.find((e) => e.kind === ends)?.weapon, ends).toEqual(FINE);
    }
  });

  it("change neither healing, a shield, a Taunt nor what fiends do", () => {
    const store = (kind: EffectKind, weapon: typeof GRAND | undefined): number[] => {
      const s = new EffectStore();
      const e = { kind, x: 0, y: 0, angle: 0, slot: 0, type: EnemyType.Mudling, own: true };
      s.emit({ ...e, ...(weapon ? { weapon } : {}) }, 0x123456);
      return s.particles.slice(0, s.count).map((p) => p.tint);
    };
    const same: EffectKind[] = [
      "mend",
      "circle",
      "mended",
      "taunt",
      "backOff",
      "shove",
      "netLands",
    ];
    for (const kind of [...same, "swipe", "burst", "slam"] as EffectKind[]) {
      expect(store(kind, GRAND), kind).toEqual(store(kind, undefined));
    }
  });
});

describe("the rose window", () => {
  it("keeps its panes inside the circle that heals, and its middle free for the cross", () => {
    const shares = ROSE.flatMap((pane) => pane.edge.map(([, far]) => far));
    expect(Math.max(...shares)).toBeLessThan(0.92);
    expect(Math.min(...shares)).toBeGreaterThan(0.2);
  });
});
