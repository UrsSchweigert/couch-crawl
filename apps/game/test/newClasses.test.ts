/** What the page makes of a Battlemage's and a Rogue's actions, from what it sees. */
import { describe, expect, it, vi } from "vitest";
import { Action, EnemyState, EnemyType, Missile, QUICK_TICKS } from "@couch-crawl/sim";
import { type Effect, type EffectFrame, EffectWatcher, leapTo } from "../src/effectsEvents";
import { blowsOnBoss } from "../src/effectsHits";
import { look } from "../src/effectsLooks";
import { EffectStore, OTHERS_ALPHA } from "../src/effectsParticles";

/** Whether the system asks for less motion. */
const wish = vi.hoisted(() => ({ calm: false }));
vi.mock("../src/calm", () => ({ isCalm: () => wish.calm }));

const hero = { slot: 0, x: 0, y: 0, aimX: 1, aimY: 0, action: 0, health: 60, revive: 0 };
const fiend = {
  id: 1,
  type: EnemyType.Mudling as number,
  x: 40,
  y: 0,
  // At the hero.
  facing: Math.PI,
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
/** What each of several frames brings, a sixtieth of a second apart but where `ms` says more. */
function play(frames: Partial<EffectFrame>[], ms = 16): Effect[] {
  const watcher = new EffectWatcher();
  watcher.watch(base, 0, 0);
  return frames.flatMap((frame, i) => watcher.watch({ ...base, ...frame }, i + 1, (i + 1) * ms));
}
const kinds = (effects: readonly Effect[]): string[] => effects.map((e) => e.kind);
const acting = (action: number, more = {}) => [{ ...hero, action, ...more }];

describe("the Battlemage's moonlight", () => {
  const moon = { id: 9, kind: Missile.Pillar, x: 60, y: 0, angle: 0, radius: 80 };

  it("lies on the floor, then strikes all who are in it", () => {
    const far = { ...fiend, id: 2, x: 300 };
    const frames: Partial<EffectFrame>[] = [
      { heroes: acting(Action.Pillar) },
      ...Array.from({ length: 30 }, () => ({ missiles: [moon], enemies: [fiend, far] })),
      { missiles: [], enemies: [fiend, far] },
    ];
    const effects = play(frames);
    expect(kinds(effects)).toEqual(["moonCast", "moonLaid", "moonFalls", "moonlit"]);
    expect(effects.every((e) => e.own)).toBe(true);
    expect(effects[2]).toMatchObject({ radius: 80, x: 60 });
    expect(effects[2]!.big).toBeUndefined();
    expect(effects[3]!.x).toBe(fiend.x);
  });

  it("is a Moonrise when it is that wide", () => {
    const wide = { ...moon, radius: 140 };
    const frames = Array.from({ length: 60 }, () => ({ missiles: [wide] }));
    const falls = play([...frames, { missiles: [] }]).find((e) => e.kind === "moonFalls");
    expect(falls?.big).toBe(true);
  });

  it("does not strike when it has only left the view", () => {
    expect(kinds(play([{ missiles: [moon] }, { missiles: [moon] }, { missiles: [] }]))).toEqual([
      "moonLaid",
    ]);
  });
});

describe("the Battlemage's orb and ray", () => {
  it("bursts on whom it hits", () => {
    const orb = { id: 4, kind: Missile.Orb, x: 20, y: 0, angle: 0, radius: 0, look: 0 };
    const effects = play([{ heroes: acting(Action.Orb), missiles: [orb] }, { missiles: [] }]);
    expect(kinds(effects)).toEqual(["orb", "orbTrail", "orbBursts"]);
    expect(effects.at(-1)).toMatchObject({ own: true, slot: 0 });
  });

  it("goes as far as the next wall", () => {
    const ray = (solid?: (x: number) => boolean) =>
      play([{ heroes: acting(Action.Beam), ...(solid ? { solid } : {}) }])[0]!;
    expect(ray()).toMatchObject({ kind: "beam", to: { x: 320, y: 0 } });
    expect(ray((x) => x > 120).to!.x).toBeLessThan(140);
  });

  it("is seen to hit those in its lane and nobody beside it", () => {
    const at = (y: number) => {
      const enemy = { ...fiend, x: 200, y };
      const hurt = { enemies: [{ ...enemy, health: 0.5 }] };
      const watcher = new EffectWatcher();
      watcher.watch({ ...base, enemies: [enemy] }, 0, 0);
      const first = watcher.watch(
        { ...base, enemies: [enemy], heroes: acting(Action.Beam) },
        1,
        16,
      );
      return kinds([...first, ...watcher.watch({ ...base, ...hurt }, 2, 32)]);
    };
    expect(at(0)).toEqual(["beam", "moonlit", "hit"]);
    expect(at(90)).toEqual(["beam", "hit"]);
  });
});

describe("the Rogue's blows", () => {
  const cut = (facing: number): Effect | undefined => {
    const enemies = [{ ...fiend, facing }];
    const hurt = [{ ...fiend, facing, health: 0.5 }];
    return play([{ enemies, heroes: acting(Action.TwinCut) }, { enemies: hurt }]).find(
      (e) => e.kind === "stab",
    );
  };

  it("are copper on a fiend that looks at somebody else", () => {
    expect(cut(Math.PI)).toBeDefined();
    expect(cut(Math.PI)!.blind).toBeUndefined();
    expect(cut(0)!.blind).toBe(true);
    expect(cut(Math.PI / 2)!.blind).toBe(true);
  });

  it("leave a trail of copper for as long as the hands are quick", () => {
    const run = (x: number, action = 0) => ({ heroes: [{ ...hero, x, action }] });
    const frames = Array.from({ length: 400 }, (_, i) => run(i * 3, i < 5 ? Action.QuickHands : 0));
    const effects = play(frames, 1000 / 60);
    const trail = effects.filter((e) => e.kind === "quickTrail");
    expect(trail.length).toBeGreaterThan(20);
    expect(Math.max(...trail.map((e) => e.x))).toBeLessThanOrEqual((QUICK_TICKS + 2) * 3);
  });

  it("leap to the nearest fiend ahead", () => {
    const near = { ...fiend, id: 2, x: 90 };
    const behind = { ...fiend, id: 3, x: -30 };
    const dying = { ...fiend, id: 4, x: 20, state: EnemyState.Dying };
    expect(leapTo(hero, [behind, near, dying])?.id).toBe(2);
    expect(leapTo(hero, [behind, { ...near, x: 400 }])).toBeUndefined();
    const [effect] = play([{ enemies: [near], heroes: acting(Action.Lunge) }]);
    expect(effect).toMatchObject({ kind: "lunge", to: { x: 90, y: 0 } });
  });

  it("come from everywhere, eight of them, with a pale figure each", () => {
    const enemies = [fiend, { ...fiend, id: 2, x: -60 }, { ...fiend, id: 3, x: 500 }];
    const frames = Array.from({ length: 96 }, () => ({
      enemies,
      heroes: acting(Action.Everywhere),
    }));
    const effects = play([...frames, { enemies }], 1000 / 60);
    const of = (kind: string) => effects.filter((e) => e.kind === kind);
    expect(of("everywhere")).toHaveLength(1);
    expect(of("stab")).toHaveLength(8);
    expect(of("afterImage")).toHaveLength(8);
    // In turn, and nobody out of reach.
    expect(of("stab").filter((e) => e.x > 0)).toHaveLength(4);
    expect(of("stab").every((e) => e.x < 200)).toBe(true);
  });

  it("have pale figures for the own hero and the two nearest others only", () => {
    const heroes = [3, 2, 1, 0].map((slot) => ({
      ...hero,
      slot,
      x: slot * 10,
      action: Action.Everywhere,
    }));
    const effects = play([{ heroes }]);
    expect(effects.filter((e) => e.kind === "afterImage").map((e) => e.slot)).toEqual([0, 1, 2]);
    expect(effects.filter((e) => e.kind === "stab")).toHaveLength(4);
  });

  it("are heard on a boss", () => {
    const boss = { ...fiend, type: EnemyType.Boulderback, boss: EnemyType.Clapper };
    const effects = play([{ enemies: [boss], heroes: acting(Action.TwinCut) }]);
    expect(blowsOnBoss(effects).map((e) => e.kind)).toEqual(["stab"]);
  });
});

it("draws what others do faintly", () => {
  for (const kind of ["tide", "twinCut", "moonFalls", "beam", "everywhere"] as const) {
    const store = new EffectStore();
    const effect = { kind, x: 0, y: 0, angle: 0, slot: 1, type: 0, own: false, to: { x: 9, y: 0 } };
    look(store, effect, 0x56b4e9);
    expect(store.shapes.length, kind).toBeGreaterThan(0);
    expect(Math.max(...store.shapes.map((s) => s.alpha)), kind).toBeLessThanOrEqual(OTHERS_ALPHA);
  }
});

describe("moonlight that falls, which covers much of the view", () => {
  const seen = (radius: number, big?: true): EffectStore => {
    const store = new EffectStore();
    const at = { x: 0, y: 0, angle: 0, slot: 0, type: 0, own: true };
    look(store, { kind: "moonFalls", ...at, radius, ...(big && { big }) }, 0x56b4e9);
    return store;
  };
  const glows = ({ particles, count }: EffectStore): number =>
    particles.slice(0, count).filter((p) => p.sprite === "glow").length;

  it("is no flash", () => {
    expect(glows(seen(80))).toBe(0);
    expect(glows(seen(140, true))).toBe(0);
  });

  it("is a still circle with less motion", () => {
    expect(seen(140, true).shapes.map((s) => s.kind)).toEqual(["column", "wave"]);
    wish.calm = true;
    const still = seen(140, true);
    wish.calm = false;
    expect(still.shapes.map((s) => s.kind)).toEqual(["column"]);
    const moving = still.particles.slice(0, still.count).map((p) => p.sprite);
    expect(moving).not.toContain("beam");
    expect(moving).not.toContain("streak");
  });
});
