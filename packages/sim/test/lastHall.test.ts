/** The way to the last hall: the party goes down as a whole and does not come back. */
import { Button } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  CAMP_TICKS,
  DEPART_TICKS,
  EnemyState,
  FINAL_FLOOR,
  LAST_FLOOR,
  LOAD_LEAST_TICKS,
  LOAD_TICKS,
  RunResult,
  STAIR_GATHER,
  STAIR_TICKS,
  addHero,
  createWorld,
  generateFloor,
  hashWorld,
  maxHealth,
  pickBoon,
  resumeRun,
  saveRun,
  step,
  wayUp,
  type Hero,
  type HeroInput,
  type World,
} from "../src/index";

/** Floor 9 with the boss beaten, everybody at the stairs up. */
function last(heroes: number, level = LAST_FLOOR): World {
  const world = createWorld(5, generateFloor(5 + level, level));
  world.spawnPacks = true;
  world.bossesBeaten = 3;
  world.packsSpawned.fill(true);
  for (let i = 0; i < heroes; i++) addHero(world, i);
  // The stairs down open.
  step(world, new Map());
  return world;
}

const USE: HeroInput = { stickX: 0, stickY: 0, buttons: Button.Use };
const run = (world: World, ticks: number, inputs = new Map<number, HeroInput>()): void => {
  for (let t = 0; t < ticks; t++) step(world, inputs);
};
const place = (world: World, ...slots: number[]): void => {
  const { x, y } = world.room.exit!;
  for (const slot of slots) Object.assign(world.heroes[slot]!, { x, y });
};
const heroes = (world: World): Hero[] => world.heroes.filter((h): h is Hero => !!h);
/** Everybody picks at once. */
const pick = (world: World): void => {
  for (const { slot } of heroes(world)) {
    pickBoon(world, slot, 0);
    world.heroes[slot]!.shopped = true;
  }
};

describe("the stairs to the last hall", () => {
  it("take everybody down half a minute after the first, wherever and however they are", () => {
    const world = last(5);
    place(world, 0);
    run(world, 5);
    // Standing there is not enough.
    expect(world.departTicks).toBe(0);
    step(world, new Map([[0, USE]]));
    expect(world.departTicks).toBe(DEPART_TICKS);
    world.heroes[1]!.health = 0;
    world.heroes[2]!.away = true;
    Object.assign(world.heroes[3]!, { health: 0, away: true });
    run(world, DEPART_TICKS - 1);
    expect([world.departTicks, world.clearedTicks]).toEqual([1, 0]);
    run(world, 1 + STAIR_TICKS);
    expect(world.room.level).toBe(FINAL_FLOOR);
    expect(heroes(world)).toHaveLength(5);
    for (const hero of heroes(world)) expect(hero.health).toBe(maxHealth(hero));
  });

  it("go at once when everybody who can act is close, clicked or not", () => {
    const world = last(4);
    place(world, 0);
    step(world, new Map([[0, USE]]));
    run(world, 100);
    world.heroes[1]!.health = 0;
    world.heroes[2]!.away = true;
    run(world, 1);
    expect(world.clearedTicks).toBe(0);
    const { x, y } = world.room.exit!;
    Object.assign(world.heroes[3]!, { x: x + STAIR_GATHER - 5, y });
    run(world, 1);
    expect([world.departTicks, world.clearedTicks]).toEqual([0, STAIR_TICKS]);
  });

  it("need no countdown for one alone", () => {
    const world = last(1);
    place(world, 0);
    step(world, new Map([[0, USE]]));
    expect([world.departTicks, world.clearedTicks]).toEqual([0, STAIR_TICKS]);
  });

  it("cannot be taken back: neither by walking off nor by the stairs up", () => {
    const world = last(3);
    place(world, 0);
    step(world, new Map([[0, USE]]));
    const { x, y } = world.room.up!;
    for (const hero of heroes(world)) Object.assign(hero, { x, y, ready: true });
    run(world, 50);
    expect(world.departTicks).toBe(DEPART_TICKS - 50);
    expect(world.clearedTicks).toBe(0);
  });

  it("do not save a party that falls before it goes", () => {
    const world = last(3);
    place(world, 0);
    step(world, new Map([[0, USE]]));
    for (const hero of heroes(world)) hero.health = 0;
    run(world, 1);
    expect([world.result, world.departTicks]).toEqual([RunResult.Wiped, 0]);
  });

  it("are not taken by a click from before the boss fell", () => {
    const world = last(3);
    world.bossesBeaten = 2;
    run(world, 1);
    expect(world.exitOpen).toBe(false);
    place(world, 0);
    step(world, new Map([[0, USE]]));
    expect(world.heroes[0]!.ready).toBe(false);
    world.bossesBeaten = 3;
    // The key is still held as it falls.
    run(world, 10, new Map([[0, USE]]));
    expect([world.exitOpen, world.departTicks]).toEqual([true, 0]);
    run(world, 1);
    step(world, new Map([[0, USE]]));
    expect(world.departTicks).toBe(DEPART_TICKS);
  });

  it("are the only ones that work so: higher up more than half have to say yes", () => {
    const world = last(3, 8);
    place(world, 0);
    step(world, new Map([[0, USE]]));
    run(world, DEPART_TICKS + STAIR_TICKS + 5);
    expect([world.room.level, world.departTicks]).toEqual([8, 0]);
  });
});

describe("the last hall", () => {
  const arrived = (count = 3): World => {
    const world = last(count);
    place(world, ...heroes(world).map((h) => h.slot));
    step(world, new Map([[0, USE]]));
    run(world, STAIR_TICKS);
    expect(world.room.level).toBe(FINAL_FLOOR);
    return world;
  };

  it("has a locked door: nobody goes back up", () => {
    const world = arrived();
    pick(world);
    run(world, 1);
    expect(wayUp(world.room)).toBeUndefined();
    const { x, y } = world.room.up!;
    for (const hero of heroes(world)) Object.assign(hero, { x, y });
    run(world, 3, new Map(heroes(world).map(({ slot }) => [slot, USE])));
    expect(heroes(world).some((h) => h.ready)).toBe(false);
    for (const hero of heroes(world)) hero.ready = true;
    run(world, STAIR_TICKS + 5);
    expect(world.room.level).toBe(FINAL_FLOOR);
  });

  it("waits after the camp until it is loaded for everybody who is there", () => {
    const world = arrived();
    expect(world.loadTicks).toBe(LOAD_TICKS);
    world.heroes[1]!.loading = true;
    Object.assign(world.heroes[2]!, { loading: true, away: true });
    pick(world);
    run(world, 200);
    expect(world.campTicks).toBe(0);
    expect(world.loadTicks).toBe(LOAD_TICKS - 200);
    const { x, y } = world.heroes[0]!;
    const walk = new Map([[0, { stickX: 0, stickY: -1, buttons: 0 }]]);
    const { runTicks } = world;
    run(world, 10, walk);
    // Nobody moves and the run's time stands still.
    expect(world.heroes[0]).toMatchObject({ x, y });
    expect(world.runTicks).toBe(runTicks);
    expect(world.enemies).toEqual([]);
    world.heroes[1]!.loading = false;
    run(world, 10, walk);
    expect(world.loadTicks).toBe(0);
    expect(world.heroes[0]!.y).toBeLessThan(y);
    // Whoever is still loading later, a late joiner, stops nobody.
    world.heroes[1]!.loading = true;
    run(world, 5);
    expect(world.runTicks).toBeGreaterThan(runTicks + 5);
  });

  it("waits only so long for a computer that never says so", () => {
    const world = arrived();
    world.heroes[1]!.loading = true;
    pick(world);
    run(world, LOAD_TICKS - 1);
    expect([world.loadTicks, world.enemies.length]).toEqual([1, 0]);
    run(world, 1);
    expect(world.loadTicks).toBe(0);
    expect(world.enemies.some((e) => e.state === EnemyState.Asleep)).toBe(true);
  });

  it("leaves some of the wait after a camp that has used it up, but no more than that", () => {
    const world = arrived();
    world.heroes[1]!.loading = true;
    // Nobody picks; as long as with the merchant.
    world.campTicks = CAMP_TICKS + 15 * 60;
    run(world, LOAD_TICKS + 1);
    expect(world.loadTicks).toBe(0);
    expect(world.campTicks).toBeGreaterThan(0);
    while (world.campTicks > 0) run(world, 1);
    expect(world.loadTicks).toBe(LOAD_LEAST_TICKS);
    run(world, LOAD_LEAST_TICKS - 1);
    expect([world.loadTicks, world.enemies.length]).toEqual([1, 0]);
    run(world, 1);
    expect(world.loadTicks).toBe(0);
    expect(world.enemies).toHaveLength(1);
  });

  it("does not wait after a long camp if everybody has it", () => {
    const world = arrived();
    world.campTicks = CAMP_TICKS + 15 * 60;
    while (world.campTicks > 0) run(world, 1);
    expect(world.loadTicks).toBe(0);
  });

  it("starts everybody at full health, whatever they pick, also after a restart there", () => {
    const world = last(3);
    const saved = saveRun(world);
    const back = resumeRun(
      saved,
      world,
      heroes(world).map(({ slot, heroClass }) => ({ slot, heroClass, kept: saved.heroes[slot] })),
    );
    for (const hall of [arrived(), back]) {
      expect([hall.room.level, hall.loadTicks]).toEqual([FINAL_FLOOR, LOAD_TICKS]);
      pick(hall);
      run(hall, 3);
      expect(hall.campTicks).toBe(0);
      for (const hero of heroes(hall)) expect(hero.health).toBe(maxHealth(hero));
    }
  });

  it("is in the hash, countdown and wait", () => {
    const world = last(2);
    const seen = new Set([hashWorld(world)]);
    world.departTicks = 5;
    seen.add(hashWorld(world));
    world.loadTicks = 5;
    seen.add(hashWorld(world));
    world.heroes[1]!.loading = true;
    seen.add(hashWorld(world));
    expect(seen.size).toBe(4);
  });
});
