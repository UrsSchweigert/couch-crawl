import { describe, expect, it } from "vitest";
import {
  LAMP_TICKS,
  breakContainer,
  SECRET_HINT_TICKS,
  STONE_TICKS,
  addHero,
  createWorld,
  generateFloor,
  secretFound,
  secretHinted,
  step,
  HeroWays,
  type Point,
  type Room,
  type SecretKind,
  type World,
} from "../src";

/** The first floor of a run that has a secret of the kind. */
function floorWith(kind: SecretKind): { seed: number; level: number } {
  for (let run = 1; run < 50; run++) {
    for (let level = 1; level < 10; level++) {
      const seed = run * 100 + level;
      if (generateFloor(seed, level).secret?.kind === kind) return { seed, level };
    }
  }
  throw new Error(`no floor with ${kind}`);
}

function setup(kind: SecretKind, heroes = 1): World {
  const { seed, level } = floorWith(kind);
  const world = createWorld(1, generateFloor(seed, level));
  for (let i = 0; i < heroes; i++) addHero(world);
  return world;
}

const put = (world: World, slot: number, at: Point): void =>
  void Object.assign(world.heroes[slot]!, { x: at.x, y: at.y });
function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(world, new Map());
}
const far = (room: Room): Point => room.spawn;

describe("floor secrets", () => {
  it("puts one on each floor from 1 to 9 and none above or in the last hall", () => {
    for (let runSeed = 1; runSeed <= 60; runSeed++) {
      expect(generateFloor(runSeed, 0).secret).toBeUndefined();
      expect(generateFloor(runSeed + 10, 10).secret).toBeUndefined();
      const kinds: string[] = [];
      for (let level = 1; level <= 9; level++) {
        const room = generateFloor(runSeed + level, level);
        const { secret } = room;
        expect(secret, `${runSeed} ${level}`).toBeDefined();
        kinds.push(secret!.kind);
        // Everything of it can be walked to from the stairs.
        const map = new HeroWays().map(room, room.spawn);
        const places = [...secret!.spots, ...secret!.containers.map((i) => room.containers[i]!)];
        for (const at of places) {
          const cell = Math.floor(at.y / room.tile) * room.columns + Math.floor(at.x / room.tile);
          expect(map[cell], `${runSeed} ${level}`).toBeGreaterThanOrEqual(0);
        }
      }
      // A place has no kind twice, unless barrels found no room and became stones.
      for (let place = 0; place < 3; place++) {
        const own = kinds.slice(place * 3, place * 3 + 3);
        expect(own.filter((k) => k === "lamps")).toHaveLength(1);
      }
    }
  });

  it("is solved on the stones in the order of their dots, a wrong one going back", () => {
    const world = setup("stones");
    const { spots, order } = world.room.secret!;
    const tread = (dots: number): void => {
      put(world, 0, spots[order.indexOf(dots)]!);
      run(world, STONE_TICKS);
      put(world, 0, far(world.room));
      run(world, 1);
    };
    tread(1);
    tread(3);
    expect(world.secret.step).toBe(0);
    for (const dots of [1, 2, 3]) tread(dots);
    expect(secretFound(world)).toBe(false);
    tread(4);
    expect(secretFound(world)).toBe(true);
  });

  it("wants all three lamps at once, and counts nothing of the downed", () => {
    const world = setup("lamps", 2);
    const [a, b, c] = world.room.secret!.spots;
    put(world, 0, a!);
    put(world, 1, far(world.room));
    run(world, 1);
    put(world, 0, b!);
    run(world, LAMP_TICKS + 1);
    put(world, 0, c!);
    run(world, 1);
    expect(secretFound(world)).toBe(false);
    // Let them all go out first.
    put(world, 0, far(world.room));
    run(world, LAMP_TICKS + 1);
    put(world, 1, b!);
    world.heroes[1]!.health = 0;
    put(world, 0, a!);
    run(world, 1);
    put(world, 0, c!);
    run(world, 1);
    expect(secretFound(world)).toBe(false);
    world.heroes[1]!.health = 10;
    run(world, 1);
    expect(secretFound(world)).toBe(true);
  });

  it("is found by breaking the three chalk barrels, which hold nothing", () => {
    const world = setup("barrels");
    const room = world.room;
    for (const i of room.secret!.containers) {
      const barrel = room.containers[i]!;
      expect(barrel.chalk).toBe(true);
      expect(secretFound(world)).toBe(false);
      breakContainer(world, i, world.heroes[0]);
      run(world, 1);
      expect(world.broken[i]).toBe(true);
    }
    expect(world.drops).toEqual([]);
    expect(secretFound(world)).toBe(true);
  });

  it("is shown on the map after five minutes on the floor, until found", () => {
    const world = setup("lamps");
    const level = world.room.level!;
    world.floorTicks[level] = SECRET_HINT_TICKS - 1;
    expect(secretHinted(world)).toBe(false);
    world.floorTicks[level] = SECRET_HINT_TICKS;
    expect(secretHinted(world)).toBe(true);
    world.found = 1 << (level - 1);
    expect(secretHinted(world)).toBe(false);
  });
});
