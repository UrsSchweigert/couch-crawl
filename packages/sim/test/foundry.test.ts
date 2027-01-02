/** The two floors of the Old Foundry, 11 and 12 (docs/specs/foundry.md, step B). */
import { Button, MAX_ELITES } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  CASTING_HALL,
  DEPART_TICKS,
  EnemyState,
  EnemyType,
  FINAL_FLOOR,
  FOUNDRY_ELITES,
  HERO_RADIUS,
  MAX_ENEMIES,
  Missile,
  Quest,
  RunResult,
  STAIR_TICKS,
  addEnemy,
  addHero,
  catchUp,
  blocksSight,
  collide,
  createWorld,
  distanceMap,
  fiendsAt,
  generateFloor,
  hashWorld,
  isBoss,
  isSolidAt,
  keeperSpot,
  lineOfSight,
  openWay,
  packSees,
  packWorld,
  questElite,
  questSpots,
  saveRun,
  step,
  unpackRun,
  unpackWorld,
  wayUp,
  type FiendType,
  type HeroInput,
  type Point,
  type Room,
  type World,
} from "../src/index";
import { ENEMY_WALL_RADIUS } from "../src/constants";
import { BURST_RADIUS, BURST_TICKS } from "../src/enemies";
import older from "./fixtures/before-foundry.json";

const { Bramblet, Frostling, Bogbelly, RimeSpitter, Snowroller } = EnemyType;
const FLOORS = [11, 12] as const;
const SEEDS = Array.from({ length: 25 }, (_, i) => 1000 + i * 77);

const through = (world: World): World => unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!;

function foundry(level: number, heroes = 1, seed = 5): World {
  const world = createWorld(seed, generateFloor(seed + level, level));
  world.spawnPacks = true;
  for (let slot = 0; slot < heroes; slot++) addHero(world, slot);
  return world;
}

const run = (world: World, ticks: number, input?: HeroInput): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map(input ? [[0, input]] : []));
};

describe("a floor of the Foundry", () => {
  it("has 36 packs, 12 of them with an elite, both at the stairs among them", () => {
    for (const level of FLOORS) {
      for (const seed of SEEDS) {
        const { packs, exit, secret, shrines, arena } = generateFloor(seed, level);
        expect(packs).toHaveLength(36);
        expect(packs.filter((p) => p.elite)).toHaveLength(FOUNDRY_ELITES);
        const guards = packs.filter((p) => p.x === exit!.x && p.y === exit!.y);
        expect(guards.map((p) => !!p.elite)).toEqual([true, true]);
        expect([secret, arena]).toEqual([undefined, undefined]);
        expect(shrines!.length).toBeGreaterThan(0);
      }
    }
    // Each told apart in the snapshot.
    expect(FOUNDRY_ELITES).toBeLessThanOrEqual(MAX_ELITES);
  });

  it("has slag in it that nobody is cut off by", () => {
    for (const level of FLOORS) {
      for (const seed of SEEDS) {
        const room = generateFloor(seed, level);
        const { columns, tile, slag, walls, solid, bridges } = room;
        const count = slag!.filter(Boolean).length;
        expect(count).toBeGreaterThan(300);
        expect(slag!.filter((molten, cell) => molten && !(walls[cell] && solid[cell]))).toEqual([]);
        // By those who open doors, over cells that the middle of a body fits through.
        const steps = distanceMap({ ...room, solid: walls as boolean[] }, room.spawn);
        const reached = ({ x, y }: Point): boolean =>
          steps[Math.floor(y / tile) * columns + Math.floor(x / tile)]! >= 0;
        for (const at of [
          ...[room.exit!, ...room.packs, ...room.containers, ...room.traps, ...room.shrines!],
          ...bridges!.flatMap(({ x, y, along }) => {
            const [dx, dy] = along === "x" ? [20, 10] : [10, 20];
            return [-1, 1].map((side) => ({ x: x + side * dx, y: y + side * dy }));
          }),
        ]) {
          expect(reached(at)).toBe(true);
          expect(isSolidAt(room, at.x, at.y)).toBe(false);
        }
        // No cell that one can stand on is an island.
        expect(walls.filter((wall, cell) => !wall && steps[cell]! < 0)).toEqual([]);
        // A plate lies over a gap as wide as a hero, with slag at both ends of it.
        for (const { x, y, along } of bridges!) {
          expect(collide(room, x, y, HERO_RADIUS)).toEqual({ x, y });
          const ends = [-30, 30].map((off) => (along === "x" ? [x, y + off] : [x + off, y]));
          const molten = ends.filter(([ex, ey]) => !blocksSight(room, ex!, ey!));
          expect(molten.some(([ex, ey]) => isSolidAt(room, ex!, ey!))).toBe(true);
        }
      }
    }
  });

  it("has no gap that is open to a way and too narrow for a hero", () => {
    for (const level of [1, 4, 7, ...FLOORS]) {
      for (const seed of SEEDS) {
        const { columns, walls } = generateFloor(seed, level);
        // Two open cells side by side are part of a square of four.
        const square = (cell: number): boolean =>
          [0, 1, columns, columns + 1].every((more) => walls[cell + more] === false);
        const tight = [...walls.keys()].filter((cell) => {
          if (walls[cell]) return false;
          const across = walls[cell + 1] === false && !square(cell) && !square(cell - columns);
          const down = walls[cell + columns] === false && !square(cell) && !square(cell - 1);
          return across || down;
        });
        expect(tight).toEqual([]);
      }
    }
  });

  it("is open to eyes and arrows across the slag, and not to feet", () => {
    const room = generateFloor(5 + 11, 11);
    const cell = room.slag!.findIndex(
      (molten, i) => molten && !room.walls[i - 1] && !room.walls[i + 1],
    );
    const at = {
      x: ((cell % room.columns) + 0.5) * room.tile,
      y: (Math.floor(cell / room.columns) + 0.5) * room.tile,
    };
    const [left, right] = [-20, 20].map((dx) => ({ x: at.x + dx, y: at.y }));
    expect([lineOfSight(room, left!, right!), openWay(room, left!, right!)]).toEqual([true, false]);
    expect([isSolidAt(room, at.x, at.y), blocksSight(room, at.x, at.y)]).toEqual([true, false]);

    const world = foundry(11);
    world.spawnPacks = false;
    Object.assign(world.heroes[0]!, left);
    const arrow = {
      ...{ id: 1, kind: Missile.Arrow, dx: 1, dy: 0, ticks: 20, damage: 5, owner: 0 },
    };
    world.bolts = [{ ...arrow, ...left! }];
    run(world, 3);
    expect(world.bolts[0]!.x).toBeGreaterThan(at.x);
    run(world, 120, { stickX: 1, stickY: 0, buttons: 0 });
    expect(world.heroes[0]!.x).toBeLessThan(at.x);
  });

  it("knows no quests, no floorkeeper and no keys", () => {
    for (const level of FLOORS) {
      const world = foundry(level);
      world.quests = 0b111111;
      expect(questSpots(world.room)).toEqual([]);
      expect(keeperSpot(world.room)).toBeUndefined();
      questElite(world);
      expect([world.cageKeys, world.quests & (1 << Quest.Fifty)]).toEqual([0, 1]);
      run(world, 30);
    }
  });
});

/** Everybody a floor has, pack by pack, with what came with each. */
function packsOf(level: number, heroes: number): { elite: boolean; types: number[] }[] {
  const world = foundry(level, heroes);
  return world.room.packs.map((spot, i) => {
    world.packsSpawned.fill(true);
    world.packsSpawned[i] = false;
    Object.assign(world, { enemies: [], shots: [], tick: 0 });
    for (const hero of world.heroes)
      if (hero) Object.assign(hero, { x: spot.x, y: spot.y, health: 100 });
    run(world, 1);
    return { elite: !!spot.elite, types: world.enemies.map((e) => e.type) };
  });
}

describe("its fiends", () => {
  it("are the three known ones on floor 11 and all five on floor 12", () => {
    for (const [level, all] of [
      [11, [Bramblet, Bogbelly, Frostling]],
      [12, [Bramblet, Bogbelly, Frostling, RimeSpitter, Snowroller]],
    ] as const) {
      const met = new Set(packsOf(level, 3).flatMap(({ types }) => types));
      expect([...met].sort((a, b) => a - b)).toEqual([...all].sort((a, b) => a - b));
      const listed = ([1, 2, 3] as const).flatMap((base) => fiendsAt(level, base));
      expect(new Set(listed)).toEqual(met);
    }
    // Above they are who they were.
    expect(([1, 2, 3] as const).map((base) => fiendsAt(8, base))).toEqual([[7], [8], [9]]);
  });

  it("do not stop at slag to throw, and walk round it to strike", () => {
    const world = foundry(11);
    const { room } = world;
    // A runnel along the left side, and the chamber to the right of it.
    const plate = room.bridges!.find(({ along }) => along === "x")!;
    const [hero, far] = [
      { x: plate.x - 20, y: plate.y + 40 },
      { x: plate.x + 60, y: plate.y + 40 },
    ];
    const fight = (type: FiendType): World => {
      const w = foundry(11);
      w.spawnPacks = false;
      Object.assign(w.heroes[0]!, hero);
      const fiend = addEnemy(w, type, far.x, far.y)!;
      fiend.state = EnemyState.Walk;
      return w;
    };
    const thrower = fight(Bogbelly);
    run(thrower, 2);
    expect(thrower.shots).toHaveLength(1);
    const walker = fight(Frostling);
    let crossed = false;
    for (let t = 0; t < 300 && walker.heroes[0]!.health === 180; t++) {
      run(walker, 1);
      const { x, y } = walker.enemies[0]!;
      crossed ||= room.bridges!.some((b) => Math.abs(x - b.x) < 10 && Math.abs(y - b.y) <= 20);
      const at = collide(room, x, y, ENEMY_WALL_RADIUS);
      expect(Math.hypot(at.x - x, at.y - y)).toBeLessThan(0.01);
    }
    expect([crossed, walker.heroes[0]!.health < 180]).toEqual([true, true]);
  });

  it("do not stop to throw past the edge of a corner, where no bolt would come back", () => {
    /** As an arrow flies: in steps of six. */
    const flies = (room: Room, from: Point, to: Point): boolean => {
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      for (let far = 6; far < length; far += 6) {
        const t = far / length;
        if (blocksSight(room, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) {
          return false;
        }
      }
      return true;
    };
    let corners = 0;
    for (const seed of SEEDS.slice(0, 4)) {
      const { room } = createWorld(seed, generateFloor(seed, 11));
      const open = ({ x, y }: Point): boolean => {
        const at = collide(room, x, y, ENEMY_WALL_RADIUS);
        return !isSolidAt(room, x, y) && Math.hypot(at.x - x, at.y - y) < 0.01;
      };
      let found = 0;
      for (let i = 0; found < 8 && i < 400_000; i++) {
        // Spread over the floor without a pattern of its own.
        const hero = { x: (i * 73.3) % room.width, y: (i * 41.7) % room.height };
        const way = i * 2.4;
        const far = { x: hero.x + Math.cos(way) * 200, y: hero.y + Math.sin(way) * 200 };
        if (!open(hero) || !open(far)) continue;
        if (!lineOfSight(room, far, hero) || flies(room, hero, far)) continue;
        found++;
        const world = createWorld(seed, structuredClone(room));
        world.spawnPacks = false;
        addHero(world, 0);
        const fiend = addEnemy(world, Bogbelly, far.x, far.y)!;
        fiend.state = EnemyState.Walk;
        for (let t = 0; t < 1800 && world.shots.length === 0; t++) {
          Object.assign(world.heroes[0]!, hero, { health: 180 });
          run(world, 1);
        }
        expect(world.shots).toHaveLength(1);
        expect(flies(room, hero, fiend)).toBe(true);
      }
      corners += found;
    }
    expect(corners).toBeGreaterThan(8);
  });
});

describe("who comes late below the King", () => {
  it("has gear as the Foundry gives it, in the Casting Hall too: nothing under rare", () => {
    for (const level of [11, 12, 13]) {
      const world = createWorld(5, generateFloor(5, level));
      for (let slot = 0; slot < 10; slot++) addHero(world, slot);
      for (const hero of world.heroes) catchUp(world, hero!);
      const rarities = world.heroes.flatMap((hero) => hero!.gear);
      expect(Math.min(...rarities)).toBe(3);
    }
  });
});

describe("its elites", () => {
  it("burst once they have fallen, all around where they lie", () => {
    const world = foundry(12, 2);
    world.spawnPacks = false;
    // A vent there would hurt as well.
    Object.assign(world.room, { traps: [] });
    const spot = world.room.packs[0]!;
    const elite = addEnemy(world, Frostling, spot.x, spot.y, 100, true, 100, 2)!;
    const other = addEnemy(world, Frostling, spot.x + 200, spot.y)!;
    const [near, off] = [world.heroes[0]!, world.heroes[1]!];
    Object.assign(near, { x: spot.x + BURST_RADIUS - 5, y: spot.y });
    Object.assign(off, { x: spot.x - BURST_RADIUS - 15, y: spot.y });
    elite.health = other.health = 0;
    run(world, 1);
    expect(world.shots).toHaveLength(1);
    expect(world.shots[0]).toMatchObject({ x: elite.x, y: elite.y, radius: BURST_RADIUS });
    run(world, BURST_TICKS - 1);
    expect(near.health).toBe(180);
    run(world, 1);
    expect([near.health < 180, off.health, world.shots.length]).toEqual([true, 180, 0]);
    // Nowhere else do they.
    const above = createWorld(5, generateFloor(14, 9));
    addHero(above, 0);
    addEnemy(above, Frostling, 300, 300, 100, true)!.health = 0;
    run(above, 1);
    expect(above.shots).toEqual([]);
  });

  it("bring the nearest ordinary pack along, as large as their own, unless a door is shut", () => {
    let [alone, two] = [0, 0];
    for (const level of FLOORS) {
      for (const seed of [5, 6, 7]) {
        const fresh = foundry(level, 3, seed);
        fresh.room.packs.forEach((spot, i) => {
          if (!spot.elite) return;
          const world = foundry(level, 3, seed);
          for (const hero of world.heroes) if (hero) Object.assign(hero, { x: spot.x, y: spot.y });
          // Who would wake by themselves are up already.
          world.packsSpawned = world.room.packs.map(
            (p, k) => k !== i && (!!p.elite || packSees(world.room, p, spot)),
          );
          const before = world.packsSpawned.slice();
          run(world, 1);
          const woken = world.packsSpawned.flatMap((now, k) => (now && !before[k] ? [k] : []));
          const brought = woken.filter((k) => k !== i);
          const guards = spot.x === world.room.exit!.x && spot.y === world.room.exit!.y;
          if (guards) return;
          for (const k of brought) expect(world.room.packs[k]!.elite).toBeUndefined();
          if (brought.length > 0) two++;
          else alone++;
          expect(world.enemies.length).toBeLessThanOrEqual(MAX_ENEMIES);
        });
      }
    }
    // Often enough to be a habit, and not always.
    expect(two / (two + alone)).toBeGreaterThan(0.5);
    expect(alone).toBeGreaterThan(0);
  });

  it("do so on no other floor", () => {
    const world = createWorld(5, generateFloor(13, 8));
    world.spawnPacks = true;
    addHero(world, 0);
    const at = world.room.packs.findIndex((p) => p.elite);
    Object.assign(world.heroes[0]!, { x: world.room.packs[at]!.x, y: world.room.packs[at]!.y });
    run(world, 1);
    expect(world.packsSpawned.filter(Boolean)).toHaveLength(1);
  });
});

describe("the way through the Foundry", () => {
  const use: HeroInput = { stickX: 0, stickY: 0, buttons: Button.Use };

  it("leads from the last hall over both floors to the Casting Hall, and never back up into a hall", () => {
    const world = foundry(11, 2);
    world.spawnPacks = false;
    expect(wayUp(world.room)).toBeUndefined();
    world.spawnPacks = true;
    world.packsSpawned.fill(true);
    const down = (): void => {
      const { exit, level } = world.room;
      for (const hero of world.heroes) if (hero) Object.assign(hero, { ...exit!, prevButtons: 0 });
      for (let t = 0; t < DEPART_TICKS + STAIR_TICKS + 5 && world.room.level === level; t++) {
        step(world, new Map([0, 1].map((slot) => [slot, t % 2 ? use : { ...use, buttons: 0 }])));
      }
    };
    down();
    expect(world.room.level).toBe(12);
    expect([wayUp(world.room) !== undefined, world.campTicks > 0, world.loadTicks]).toEqual([
      true,
      true,
      0,
    ]);
    Object.assign(world, { campTicks: 0 });
    world.packsSpawned.fill(true);
    down();
    expect(world.room).toMatchObject({ level: CASTING_HALL });
    expect([world.bossesBeaten, world.result, world.loadTicks > 0]).toEqual([4, 0, true]);
  });

  it("takes the whole party to the Casting Hall once somebody uses the stairs there", () => {
    const world = foundry(12, 3);
    world.packsSpawned.fill(true);
    Object.assign(world.heroes[0]!, world.room.exit);
    run(world, 1);
    run(world, 1, use);
    expect(world.departTicks).toBe(DEPART_TICKS);
    run(world, DEPART_TICKS + STAIR_TICKS + 2);
    expect(world.room.level).toBe(CASTING_HALL);
  });

  it("is saved and read at any moment, and a checkpoint leads to the next floor", () => {
    for (const level of FLOORS) {
      const world = foundry(level, 3);
      const spot = world.room.packs.find((p) => p.elite)!;
      for (const hero of world.heroes) if (hero) Object.assign(hero, { x: spot.x, y: spot.y });
      run(world, 200);
      const saved = through(world);
      expect(hashWorld(saved)).toBe(hashWorld(world));
      run(saved, 300);
      run(world, 300);
      expect(hashWorld(saved)).toBe(hashWorld(world));
      expect(saveRun(world).floor).toBe(level + 1);
    }
    expect(unpackWorld(packWorld(Object.assign(foundry(11), { bossesBeaten: 4 })))).toBeDefined();
  });
});

describe("a run saved before there was a Foundry", () => {
  const json = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));

  it("goes on in the Casting Hall as it stood", () => {
    const world = unpackWorld(json(older.fight))!;
    expect(hashWorld(world)).toBe(older.then.loaded);
    expect(world.room.level).toBe(CASTING_HALL);
    expect(world.enemies.filter((e) => isBoss(e.type))).toHaveLength(4);
    run(world, 600);
  });

  it("goes down into the Foundry from the stairs and from the moment the King fell", () => {
    const world = unpackWorld(json(older.stairs))!;
    expect(world.room.level).toBe(FINAL_FLOOR);
    run(world, STAIR_TICKS);
    expect(world).toMatchObject({ deepest: 11, gold: 77, result: RunResult.None });
    expect(older.run.floor).toBe(13);
    expect(unpackRun(json(older.run))).toMatchObject({ floor: 11, travel: 1 });
  });
});
