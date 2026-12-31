import { describe, expect, it } from "vitest";
import {
  LAMP_TICKS,
  RING_RADIUS,
  RING_TICKS,
  WALL_TICKS,
  distanceMap,
  breakContainer,
  hallOf,
  SECRET_HINT_TICKS,
  STONE_TICKS,
  WINDOW_TICKS,
  WINDOW_TICKS_A_TOUGH,
  FINAL_FLOOR,
  ALL_SECRETS,
  EnemyState,
  isBoss,
  toughness,
  type Enemy,
  addHero,
  createWorld,
  generateFloor,
  secretFound,
  secretHinted,
  secretProgress,
  step,
  HeroWays,
  openSecret,
  type Point,
  type Room,
  type SecretKind,
  type World,
} from "../src";
import { bossWorld, think } from "./bossBots";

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
        // Everything of it can be walked to from the stairs, once a hollow wall has fallen.
        const map = new HeroWays().map(openSecret(room), room.spawn);
        const places = [...secret!.spots, ...secret!.containers.map((i) => room.containers[i]!)];
        for (const at of places) {
          const cell = Math.floor(at.y / room.tile) * room.columns + Math.floor(at.x / room.tile);
          expect(map[cell], `${runSeed} ${level}`).toBeGreaterThanOrEqual(0);
        }
      }
      // A place has no kind twice, unless barrels found no room and became stones.
      for (let place = 0; place < 3; place++) {
        const own = kinds.slice(place * 3, place * 3 + 3);
        const others = own.filter((k) => k !== "stones");
        expect(new Set(others).size, `${runSeed} ${place}`).toBe(others.length);
      }
    }
  }, 30_000);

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
    expect(world.secret.ring).toBe(true);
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

  /** The riddle is solved: the ring is there. */
  function ringed(heroes: number): World {
    const world = setup("barrels", heroes);
    const { containers } = world.room.secret!;
    for (let i = 0; i < heroes; i++) put(world, i, far(world.room));
    for (const i of containers) breakContainer(world, i, world.heroes[0]);
    run(world, 1);
    return world;
  }

  it.each([
    [2, 2],
    [3, 2],
    [4, 3],
    [5, 4],
    [6, 4],
    [7, 5],
    [8, 5],
    [9, 6],
    [10, 6],
  ])("wants of %i heroes %i together in the ring, for two seconds", (heroes, needed) => {
    const world = ringed(heroes);
    const { chamber } = world.room.secret!;
    expect([world.secret.ring, secretFound(world)]).toEqual([true, false]);
    // So that whoever was not there finds the way.
    expect(secretHinted(world)).toBe(true);
    for (let i = 1; i < needed; i++)
      put(world, i, { x: chamber.x + RING_RADIUS - 5, y: chamber.y });
    run(world, 2 * RING_TICKS);
    expect(secretProgress(world).ring).toEqual([needed - 1, needed, 0]);
    expect(secretFound(world)).toBe(false);
    put(world, 0, chamber);
    run(world, RING_TICKS - 1);
    expect(secretProgress(world).ring).toEqual([needed, needed, 9]);
    expect(secretFound(world)).toBe(false);
    run(world, 1);
    expect([secretFound(world), secretProgress(world).ring]).toEqual([true, null]);
  });

  it("starts the two seconds anew when somebody steps out of the ring", () => {
    const world = ringed(2);
    const { chamber } = world.room.secret!;
    put(world, 0, chamber);
    put(world, 1, chamber);
    run(world, RING_TICKS - 1);
    put(world, 1, { x: chamber.x + RING_RADIUS + 2, y: chamber.y });
    run(world, 1);
    put(world, 1, chamber);
    run(world, RING_TICKS - 1);
    expect(secretFound(world)).toBe(false);
    run(world, 1);
    expect(secretFound(world)).toBe(true);
  });

  it("asks nothing of those nobody steers, but has the downed helped up first", () => {
    const world = ringed(3);
    const { chamber } = world.room.secret!;
    put(world, 0, chamber);
    world.heroes[1]!.health = 0;
    expect(secretProgress(world).ring).toEqual([1, 2, 0]);
    run(world, 2 * RING_TICKS);
    expect(secretFound(world)).toBe(false);
    // Only bots are left with the first.
    world.heroes[1]!.away = world.heroes[2]!.away = true;
    run(world, 1);
    expect(secretFound(world)).toBe(true);
  });

  it("needs no ring for whoever is alone", () => {
    const world = ringed(1);
    expect([secretFound(world), secretProgress(world).ring]).toEqual([true, null]);
  });

  it("starts afresh with its riddle when the party leaves before", () => {
    const world = ringed(2);
    Object.assign(world, { travel: 1, clearedTicks: 1, spawnPacks: true });
    run(world, 1);
    expect([world.secret.ring, world.secret.gather]).toEqual([false, 0]);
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

describe("bosses and the secrets still missing", () => {
  it("are 1.75 times as tough with none, the last one 3.25 times, and as designed with all", () => {
    for (const [boss, found, times] of [
      [10, 0, 1.75],
      [10, 0b1, 1.5],
      [10, 0b111, 1],
      [11, 0b111, 1.75],
      [11, 0b101000, 1.25],
      [13, 0, 3.25],
      [13, 0b111, 2.5],
      [13, ALL_SECRETS, 1],
    ] as const) {
      expect(toughness(found, boss), `${boss} ${found}`).toBe(times);
    }
  });

  it("takes the health off a boss already awake, keeping the share it has left", () => {
    const world = bossWorld(3, 3);
    world.found = 0;
    const boss = (): Enemy => world.enemies.find((e) => isBoss(e.type))!;
    for (let i = 0; i < 600 && boss()?.state !== EnemyState.Recover; i++) run(world, 1);
    const full = boss().maxHealth;
    boss().health = Math.round(full / 2);
    world.found = 0b11;
    run(world, 1);
    expect(boss().maxHealth).toBe(Math.round((full * 1.25) / 1.75));
    expect(boss().health / boss().maxHealth).toBeCloseTo(0.5, 2);
  });
});

describe("the King's window", () => {
  it("is longer for every time he is tougher", () => {
    for (const [found, ticks] of [
      [ALL_SECRETS, WINDOW_TICKS],
      [0, WINDOW_TICKS + 2.25 * WINDOW_TICKS_A_TOUGH],
    ] as const) {
      const world = bossWorld(FINAL_FLOOR, 3, 1, 2);
      world.found = found;
      const hall = (): number => hallOf(world)?.window ?? 0;
      for (let t = 0; t < 60 * 60 * 5 && hall() === 0; t++) {
        const inputs = new Map(world.heroes.flatMap((h) => (h ? [[h.slot, think(world, h)]] : [])));
        for (const hero of world.heroes) if (hero) hero.health = 1000;
        step(world, inputs);
      }
      // One tick of it may have passed already.
      expect(ticks - hall()).toBeLessThanOrEqual(1);
    }
  });
});

describe("the hollow wall", () => {
  const at = () => {
    for (let seed = 101; ; seed += 100) {
      const room = generateFloor(seed, 1);
      if (room.secret?.kind === "wall") return room;
    }
  };

  it("falls in when leant on, and the chest behind it solves the secret", () => {
    const world = createWorld(1, at());
    const hero = world.heroes[addHero(world)]!;
    const { spots, chest, cells } = world.room.secret!;
    const reachable = () => distanceMap(world.room, hero)[cellOf(chest!)]! >= 0;
    const cellOf = (p: { x: number; y: number }) =>
      Math.floor(p.y / world.room.tile) * world.room.columns + Math.floor(p.x / world.room.tile);
    [hero.x, hero.y] = [spots[0]!.x + 24, spots[0]!.y];
    expect(reachable()).toBe(false);
    for (let t = 1; t < WALL_TICKS; t++) step(world, new Map());
    expect(world.room.walls[cells![0]!]).toBe(true);
    step(world, new Map());
    expect(world.room.walls[cells![0]!]).toBe(false);
    expect(reachable()).toBe(true);
    expect(world.found).toBe(0);
    [hero.x, hero.y] = [chest!.x, chest!.y];
    step(world, new Map());
    expect(world.found).toBe(1);
  });
});
