import { describe, expect, it } from "vitest";
import {
  ARENA,
  EnemyState,
  FINAL_FLOOR,
  LAST_FLOOR,
  RunResult,
  SECOND_WIND_TICKS,
  STAIR_TICKS,
  addHero,
  createWorld,
  fiendAt,
  generateFloor,
  giveAwards,
  maxHealth,
  newStats,
  placeOf,
  step,
  summarise,
  type World,
} from "../src/index";

const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};

function on(level: number, heroes = 1): World {
  const world = createWorld(5 + level, generateFloor(5 + level, level));
  world.spawnPacks = true;
  for (let i = 0; i < heroes; i++) addHero(world, i);
  return world;
}

/** Everybody on the stairs down, and through. */
function descend(world: World): void {
  const { x, y } = world.room.exit!;
  for (const hero of world.heroes) if (hero) Object.assign(hero, { x, y, ready: true });
  run(world, STAIR_TICKS + 1);
}

describe("the strength of a floor", () => {
  it.each([
    [1, 36, 43],
    [6, 50, 50],
    [9, 95, 85],
  ])("on floor %i the small fiend has %i health for one hero", (level, health, power) => {
    const spot = { x: 300, y: 270, kind: "swarm" as const };
    const world = createWorld(1, { ...ARENA, level, packs: [spot] });
    world.spawnPacks = true;
    addHero(world, 0);
    run(world, 1);
    const small = world.enemies.find((e) => e.type === fiendAt(level, 1))!;
    expect([small.maxHealth, small.power]).toEqual([health, power]);
  });

  it("knows three places of three floors", () => {
    expect([0, 1, 3, 4, 6, 7, 9].map(placeOf)).toEqual([0, 0, 0, 1, 1, 2, 2]);
  });
});

describe("second wind", () => {
  it("raises one or two heroes once a floor, before the run counts as lost", () => {
    const world = on(1);
    const hero = world.heroes[0]!;
    hero.health = 0;
    run(world, SECOND_WIND_TICKS - 1);
    expect([hero.health, world.result]).toEqual([0, RunResult.None]);
    run(world, 1);
    // The Warrior's own recovery may add its 1.
    expect(hero.health - maxHealth(hero) * 0.4).toBeLessThanOrEqual(1);
    expect(hero.health).toBeGreaterThanOrEqual(maxHealth(hero) * 0.4);
    hero.health = 0;
    run(world, 1);
    expect(world.result).toBe(RunResult.Wiped);
  });

  it("comes back on the next floor, and not on one seen before", () => {
    const world = on(1);
    const hero = world.heroes[0]!;
    hero.secondWindUsed = true;
    descend(world);
    expect([world.room.level, hero.secondWindUsed]).toEqual([2, false]);
    hero.secondWindUsed = true;
    Object.assign(hero, world.room.up!, { ready: true });
    run(world, STAIR_TICKS + 1);
    descend(world);
    expect([world.room.level, hero.secondWindUsed]).toEqual([2, true]);
  });

  it("is not for three or more", () => {
    const world = on(1, 3);
    for (const hero of world.heroes) if (hero) hero.health = 0;
    run(world, 1);
    expect(world.result).toBe(RunResult.Wiped);
  });
});

describe("the end of a run", () => {
  it("is won when the last boss is beaten, below the last floor", () => {
    const world = on(LAST_FLOOR);
    world.bossesBeaten = 3;
    // The stairs open; a click before that would not count.
    run(world, 1);
    descend(world);
    expect([world.room.level, world.result]).toEqual([FINAL_FLOOR, RunResult.None]);
    world.campTicks = 0;
    run(world, 1);
    const king = world.enemies.find((e) => e.id === world.boss?.id)!;
    Object.assign(king, { state: EnemyState.Walk, health: 0 });
    run(world, 1);
    expect(world.result).toBe(RunResult.Won);
    expect(summarise(world)).toMatchObject({ won: true, floor: 10, bosses: 4 });
  });

  it("gives everybody an award of their own while there are some that fit", () => {
    const hero = (slot: number, more: object) => ({ slot, stats: { ...newStats(), ...more } });
    expect(
      giveAwards([
        hero(0, { kills: 50, damageTaken: 300 }),
        hero(1, { kills: 60, healing: 500 }),
        hero(2, { kills: 10 }),
        hero(5, {}),
      ]),
    ).toEqual([
      [0, 2, 300],
      [1, 1, 500],
      [2, 3, 10],
      [5, 6, 0],
    ]);
  });
});
