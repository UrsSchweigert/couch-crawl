import { describe, expect, it } from "vitest";
import {
  ARENA,
  CHARGE_STEP,
  ENEMY_KINDS,
  EnemyState,
  EnemyType,
  HERO_SPEED,
  Missile,
  SHOT_FUSE,
  TICK_RATE,
  TRAP_WARN_TICKS,
  addEnemy,
  addHero,
  baseOf,
  chargeOf,
  createWorld,
  fiendAt,
  generateFloor,
  hashWorld,
  isBoss,
  step,
  packOf,
  type BaseType,
  type FiendType,
  type Hero,
  type World,
} from "../src/index";

const IDLE = { stickX: 0, stickY: 0, buttons: 0 };
const run = (world: World, ticks: number, stickX = 0): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map([[0, { ...IDLE, stickX }]]));
};

/** One hero in the open and a fiend that can act at once. */
function meet(type: FiendType, distance: number): { world: World; hero: Hero } {
  const world = createWorld(3, ARENA, "normal");
  addHero(world, 0);
  const hero = world.heroes[0]!;
  Object.assign(hero, { x: 400, y: 270, health: 100 });
  const fiend = addEnemy(world, type, 400 + distance, 270)!;
  fiend.stateTicks = 1;
  return { world, hero };
}
const until = (world: World, done: () => boolean): void => {
  for (let t = 0; t < 400 && !done(); t++) run(world, 1);
  expect(done()).toBe(true);
};

describe("the fiends of a place", () => {
  it("are three of its own, and those of the Crypt in the last hall", () => {
    const at = (level: number): number[] => ([1, 2, 3] as const).map((b) => fiendAt(level, b));
    expect(at(3)).toEqual([1, 2, 3]);
    expect(at(4)).toEqual([4, 5, 6]);
    expect(at(9)).toEqual([7, 8, 9]);
    expect(at(10)).toEqual([1, 2, 3]);
    for (const type of at(9).concat(at(4))) {
      const [own, like] = [type as FiendType, baseOf(type as FiendType)];
      expect(ENEMY_KINDS[own].behaviour).toBe(ENEMY_KINDS[like].behaviour);
    }
  });

  it("come one kind on the first floor of a place, two on the second and three on the third", () => {
    for (const [level, types] of [
      [1, [1]],
      [2, [1, 2]],
      [3, [1, 2, 3]],
      [4, [4]],
      [5, [4, 5]],
      [6, [4, 5, 6]],
      [7, [7]],
      [8, [7, 8]],
      [9, [7, 8, 9]],
    ] as const) {
      const world = createWorld(5, generateFloor(5, level));
      addHero(world, 0);
      world.spawnPacks = true;
      const met = new Set<number>();
      world.room.packs.forEach((spot, i) => {
        world.packsSpawned.fill(true);
        world.packsSpawned[i] = false;
        world.enemies = [];
        world.tick = 0;
        Object.assign(world.heroes[0]!, { x: spot.x, y: spot.y, health: 100 });
        run(world, 1);
        // Led by the strongest there is, if its own kind is not about yet.
        const base = spot.elite && fiendAt(level, Math.min(spot.elite, types.length) as BaseType);
        expect(world.enemies.filter((e) => e.elite).map((e) => e.type)).toEqual(base ? [base] : []);
        for (const e of world.enemies) if (!isBoss(e.type)) met.add(e.type);
      });
      expect([...met].sort()).toEqual([...types]);
    }
  });

  it("make up for a missing kind with more of the others", () => {
    for (const heroes of [1, 6, 10]) {
      for (const kind of ["swarm", "heavy"] as const) {
        const sizes = [1, 2, 3].map((kinds) =>
          packOf(kind, heroes, kinds).reduce((sum, n) => sum + n, 0),
        );
        expect(sizes[0]).toBeGreaterThan(sizes[2]!);
        expect(sizes[0]).toBeGreaterThanOrEqual(sizes[1]!);
        expect(sizes[1]).toBeGreaterThanOrEqual(sizes[2]!);
      }
    }
    expect([1, 2, 3].map((kinds) => packOf("heavy", 6, kinds))).toEqual([
      [15, 0, 0],
      [11, 2, 0],
      [7, 0, 2],
    ]);
  });

  it("swipe: a Bramblet and a Frostling hurt as much as their table says", () => {
    for (const type of [EnemyType.Bramblet, EnemyType.Frostling]) {
      const { world, hero } = meet(type, 30);
      until(world, () => hero.health < 100);
      expect(100 - hero.health).toBe(ENEMY_KINDS[type].damage);
    }
  });

  it("lob: a Bogbelly leaves a patch for 4 s in which one walks at half speed", () => {
    const { world, hero } = meet(EnemyType.Bogbelly, 200);
    until(world, () => world.zones.length > 0);
    expect(100 - hero.health).toBe(8);
    expect(world.zones[0]).toMatchObject({ kind: Missile.Patch, radius: 40, total: 240 });
    world.enemies = [];
    run(world, 1);
    const { x } = hero;
    run(world, 1, 1);
    expect(hero.x - x).toBeCloseTo(HERO_SPEED / 2 / TICK_RATE);
    run(world, 240);
    expect(world.zones).toHaveLength(0);
    // A Puffcap leaves none.
    const crypt = meet(EnemyType.Puffcap, 200);
    until(crypt.world, () => crypt.hero.health < 100);
    expect(crypt.world.zones).toHaveLength(0);
  });

  it("lob: a Rime Spitter throws at the target and 70 ahead of it", () => {
    const { world, hero } = meet(EnemyType.RimeSpitter, 200);
    [hero.facingX, hero.facingY] = [-1, 0];
    until(world, () => world.shots.length > 0);
    expect(world.shots.map((s) => [Math.round(s.x - hero.x), Math.round(s.y - hero.y)])).toEqual([
      [0, 0],
      [-70, 0],
    ]);
    // Standing still, only the first one hits.
    run(world, SHOT_FUSE);
    expect(100 - hero.health).toBe(8);
  });

  it("charge: a Snowroller runs further than a Boulderback", () => {
    const ran = (type: FiendType): number => {
      const { world, hero } = meet(type, 190);
      const fiend = world.enemies[0]!;
      until(world, () => fiend.state === EnemyState.Charge);
      const from = fiend.x;
      Object.assign(hero, { x: 400, y: 40 });
      until(world, () => fiend.state === EnemyState.Recover);
      return from - fiend.x;
    };
    expect(ran(EnemyType.Boulderback)).toBeCloseTo(chargeOf(3).ticks * CHARGE_STEP);
    expect(ran(EnemyType.Snowroller)).toBeCloseTo(chargeOf(9).ticks * CHARGE_STEP);
    expect(chargeOf(9).ticks * CHARGE_STEP + chargeOf(9).side).toBe(350);
  });

  it("play out the same with the same seed", () => {
    const play = (): number => {
      const world = createWorld(9, {
        ...ARENA,
        level: 8,
        packs: [{ x: 480, y: 270, kind: "heavy" }],
      });
      addHero(world, 0);
      world.spawnPacks = true;
      for (const type of [5, 6, 8, 9] as const) addEnemy(world, type, 300, 100 + type * 30);
      run(world, 600, 1);
      return hashWorld(world);
    };
    expect(play()).toBe(play());
  });
});

describe("the traps of a place", () => {
  it("hurt less where they slow", () => {
    for (const [level, damage, slow] of [
      [1, 20, 0],
      [4, 8, 180],
      [7, 14, 120],
    ] as const) {
      const world = createWorld(8, generateFloor(8, level), "normal");
      addHero(world, 0);
      const hero = world.heroes[0]!;
      const { x, y } = world.room.traps[0]!;
      Object.assign(hero, { x, y, health: 100 });
      run(world, 1 + TRAP_WARN_TICKS);
      expect([100 - hero.health, hero.slowTicks]).toEqual([damage, slow]);
    }
  });
});
