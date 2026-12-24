import { Button } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  CLEARED_TICKS,
  DOOR_REACH,
  ELITE_PACKS,
  FLOOR_CELL,
  HERO_RADIUS,
  generateFloor,
  openSecret,
  TILE_SIZE,
  addEnemy,
  addHero,
  collide,
  createWorld,
  isSolidAt,
  lineOfSight,
  openDoor,
  parseRoom,
  step,
  type HeroInput,
  type Room,
  type World,
  maxHealth,
  STAIR_ARRIVAL,
  STAIR_TICKS,
  RunResult,
} from "../src/index";
import { distanceMap } from "../src/room";

// A wall down the middle with a gap at the bottom.
const WALLED = parseRoom([
  "############",
  "#....#.....#",
  "#.H..#...E.#",
  "#....#.....#",
  "#....#.....#",
  "#..........#",
  "#..........#",
  "############",
]);

const still: HeroInput = { stickX: 0, stickY: 0, buttons: 0 };

function run(world: World, ticks: number, input: HeroInput = still): void {
  for (let t = 0; t < ticks; t++) step(world, new Map([[0, input]]));
}

function withHero(room: Room): World {
  const world = createWorld(3, room);
  addHero(world, 0);
  return world;
}

describe("walls", () => {
  it("stop a walking and a dodging hero, who slides along them", () => {
    const world = withHero(WALLED);
    const hero = world.heroes[0]!;
    [hero.x, hero.y] = [150, 100];
    run(world, 60, { stickX: 1, stickY: 0.5, buttons: 0 });
    run(world, 1, { stickX: 1, stickY: 0, buttons: Button.Dodge });
    run(world, 30, { stickX: 1, stickY: 0, buttons: 0 });
    expect(hero.x).toBeCloseTo(5 * TILE_SIZE - HERO_RADIUS);
    expect(hero.y).toBeGreaterThan(120);
  });

  it("never leave a circle inside them, corners included", () => {
    for (let x = 0; x <= WALLED.width; x += 7) {
      for (let y = 0; y <= WALLED.height; y += 7) {
        if (isSolidAt(WALLED, x, y)) continue;
        const at = collide(WALLED, x, y, HERO_RADIUS);
        for (let a = 0; a < 16; a++) {
          const angle = (a / 16) * Math.PI * 2;
          const reach = HERO_RADIUS - 0.01;
          const px = at.x + Math.cos(angle) * reach;
          const py = at.y + Math.sin(angle) * reach;
          expect(isSolidAt(WALLED, px, py)).toBe(false);
        }
      }
    }
  });

  it("block sight, and enemies walk around them to their target", () => {
    const world = withHero(WALLED);
    const hero = world.heroes[0]!;
    [hero.x, hero.y] = [100, 80];
    const enemy = addEnemy(world, 1, 340, 80)!;
    expect(lineOfSight(WALLED, enemy, hero)).toBe(false);
    run(world, 600);
    expect(Math.hypot(enemy.x - hero.x, enemy.y - hero.y)).toBeLessThan(45);
  });
});

describe("attacks", () => {
  it("do not reach through a wall", () => {
    const world = withHero(WALLED);
    const hero = world.heroes[0]!;
    [hero.x, hero.y] = [5 * TILE_SIZE - HERO_RADIUS, 80];
    const enemy = addEnemy(world, 1, 6 * TILE_SIZE + 12, 80)!;
    run(world, 30, { stickX: 0, stickY: 0, buttons: Button.Attack, aimX: 1, aimY: 0 });
    expect(enemy.health).toBe(enemy.maxHealth);
  });
});

describe("the exit", () => {
  const room = parseRoom([
    "##############################",
    "#............................#",
    "#.H...E.....................S#",
    "#............................#",
    "##############################",
  ]);

  it("is open from the start, whatever stands around, and starts the room over", () => {
    const world = withHero(room);
    world.spawnPacks = true;
    const hero = world.heroes[0]!;
    const exit = room.exit!;
    run(world, 1);
    expect(world.enemies).toHaveLength(0);
    expect(world.exitOpen).toBe(true);

    hero.x = room.packs[0]!.x - 300;
    run(world, 6);
    expect(world.enemies.length).toBeGreaterThan(0);
    const count = world.enemies.length;
    run(world, 1);
    expect(world.enemies).toHaveLength(count);

    hero.health = 40;
    [hero.x, hero.y] = [exit.x, exit.y];
    run(world, 1);
    expect(world.clearedTicks).toBe(CLEARED_TICKS);
    run(world, CLEARED_TICKS);
    expect(world.exitOpen).toBe(true);
    expect(world.enemies).toEqual([]);
    expect(world.packsSpawned).toEqual([false]);
    expect(hero.health).toBe(maxHealth(hero));
    expect(Math.hypot(hero.x - room.spawn.x, hero.y - room.spawn.y)).toBeLessThan(60);
  });

  it("ends the run when every hero is down", () => {
    const world = withHero(room);
    world.spawnPacks = true;
    const hero = world.heroes[0]!;
    Object.assign(hero, { health: 0, secondWindUsed: true });
    run(world, CLEARED_TICKS * 2);
    expect([world.result, world.clearedTicks, hero.health]).toEqual([RunResult.Wiped, 0, 0]);
  });

  it("stays shut until the run starts", () => {
    const world = withHero(room);
    run(world, 5);
    expect(world.exitOpen).toBe(false);
  });
});

describe("a generated floor", () => {
  const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 1);

  it("is the same for the same seed and different for another", () => {
    expect(generateFloor(5)).toEqual(generateFloor(5));
    expect(generateFloor(5).walls).not.toEqual(generateFloor(6).walls);
  });

  it("can be walked from the spawn to the exit, every pack and every door", () => {
    for (const seed of SEEDS) {
      const floor = generateFloor(seed);
      const paths = { ...floor, solid: floor.walls as boolean[] };
      const map = distanceMap(paths, floor.spawn);
      const at = (p: { x: number; y: number }): number =>
        map[Math.floor(p.y / floor.tile) * floor.columns + Math.floor(p.x / floor.tile)]!;
      for (const place of [floor.exit!, ...floor.packs, ...floor.doors]) {
        expect(at(place), `seed ${seed}`).toBeGreaterThan(0);
      }
      // Every floor cell belongs to the one dungeon, a hollow corner once its wall has fallen.
      const open = openSecret(floor);
      const all = distanceMap({ ...open, solid: open.walls as boolean[] }, open.spawn);
      expect(open.walls.every((wall, i) => wall || all[i]! >= 0)).toBe(true);
      expect(floor.doors.length).toBeGreaterThan(5);
      expect(floor.packs).toHaveLength(36);
    }
  });

  it("has a few elite packs of every kind, never at the exit", () => {
    for (const seed of SEEDS) {
      const { packs, exit } = generateFloor(seed);
      const elites = packs.filter((p) => p.elite);
      expect(elites).toHaveLength(ELITE_PACKS);
      expect(new Set(elites.map((p) => p.elite))).toEqual(new Set([1, 2, 3]));
      expect(elites.some((p) => p.x === exit!.x && p.y === exit!.y)).toBe(false);
    }
  });

  it("has doors one hero wide", () => {
    for (const door of generateFloor(4).doors) {
      expect(door.cells.length * FLOOR_CELL).toBeGreaterThanOrEqual(2 * HERO_RADIUS);
      expect(door.cells.length * FLOOR_CELL).toBeLessThan(4 * HERO_RADIUS);
    }
  });

  it("opens a door for a hero, never for an enemy", () => {
    const floor = generateFloor(11);
    const world = createWorld(11, floor);
    const door = floor.doors[0]!;
    const cell = door.cells[1]!;
    const enemy = addEnemy(world, 1, door.x, door.y)!;
    run(world, 120);
    expect(world.doorsOpen[0]).toBe(false);
    expect(world.room.solid[cell]).toBe(true);
    world.enemies = [];
    expect(enemy.health).toBeGreaterThan(0);

    addHero(world, 0);
    const hero = world.heroes[0]!;
    [hero.x, hero.y] = [door.x + DOOR_REACH - 1, door.y];
    run(world, 1);
    expect(world.doorsOpen[0]).toBe(true);
    expect(world.room.solid[cell]).toBe(false);
    // The floor it was generated from is untouched.
    expect(floor.solid[cell]).toBe(true);
  });

  it("shuts a door by hand and keeps it shut until the hero walks into it", () => {
    const floor = generateFloor(11);
    const world = createWorld(11, floor);
    const door = floor.doors[0]!;
    const cell = door.cells[0]!;
    const alongX = door.cells[1]! - cell === 1;
    addHero(world, 0);
    const hero = world.heroes[0]!;
    const [ax, ay] = alongX ? [0, 1] : [1, 0];
    [hero.x, hero.y] = [door.x - ax * 30, door.y - ay * 30];
    const press = (buttons: number, stickX = 0, stickY = 0): void =>
      step(world, new Map([[0, { stickX, stickY, buttons }]]));
    press(0);
    expect(world.doorsOpen[0]).toBe(true);
    press(Button.Use);
    for (let t = 0; t < 30; t++) press(0);
    expect([world.doorsOpen[0], world.room.solid[cell]]).toEqual([false, true]);
    for (let t = 0; t < 30; t++) press(0, ax, ay);
    expect(world.doorsOpen[0]).toBe(true);

    // Nobody is shut in the doorway.
    [hero.x, hero.y] = [door.x, door.y];
    press(0);
    press(Button.Use);
    expect(world.doorsOpen[0]).toBe(true);
  });

  it("lets a party leave by stairs still full of enemies", () => {
    const floor = generateFloor(5);
    const world = createWorld(5, floor);
    addHero(world, 0);
    world.spawnPacks = true;
    const hero = world.heroes[0]!;
    [hero.x, hero.y] = [floor.exit!.x, floor.exit!.y];
    run(world, 6);
    expect(world.enemies.length).toBeGreaterThan(0);
    hero.ready = true;
    run(world, STAIR_TICKS + 1);
    expect(world.room.level).toBe(2);
    expect(world.enemies).toEqual([]);
  });

  it("is followed by the next floor once cleared", () => {
    const world = createWorld(3, generateFloor(3));
    addHero(world, 0);
    world.spawnPacks = true;
    const hero = world.heroes[0]!;
    world.packsSpawned[0] = world.packsSpawned[1] = true;
    [hero.x, hero.y] = [world.room.exit!.x, world.room.exit!.y];
    hero.ready = true;
    run(world, CLEARED_TICKS + 1);
    expect(world.room.seed).toBe(4);
    expect(Math.hypot(hero.x - world.room.spawn.x, hero.y - world.room.spawn.y)).toBeLessThan(
      STAIR_ARRIVAL + 22,
    );
  });

  it("lets enemies of every size chase a hero through a doorway", () => {
    for (const type of [1, 2, 3] as const) {
      for (const seed of SEEDS.slice(0, 8)) {
        const floor = generateFloor(seed);
        const world = createWorld(seed, floor);
        const door = floor.doors[0]!;
        openDoor(world.room, world.doorsOpen, 0);
        addHero(world, 0);
        const hero = world.heroes[0]!;
        const sideways = door.cells[1]! - door.cells[0]! !== 1;
        const [dx, dy] = sideways ? [100, 0] : [0, 100];
        [hero.x, hero.y] = [door.x + dx, door.y + dy];
        const enemy = addEnemy(world, type, door.x - dx, door.y - dy)!;
        hero.invulnTicks = 100000;
        let closest = Infinity;
        for (let t = 0; t < 1200; t++) {
          hero.invulnTicks = 100;
          run(world, 1);
          closest = Math.min(closest, Math.hypot(enemy.x - hero.x, enemy.y - hero.y));
        }
        expect(closest, `type ${type}, seed ${seed}`).toBeLessThan(type === 2 ? 270 : 60);
      }
    }
  }, 20_000);

  it("brings large enemies round corners from anywhere nearby", () => {
    let stuck = 0;
    for (const seed of SEEDS.slice(0, 20)) {
      const floor = generateFloor(seed);
      const paths = { ...floor, solid: floor.walls as boolean[] };
      const map = distanceMap(paths, floor.spawn);
      const cells = [...map.keys()].filter((i) => map[i]! > 12 && map[i]! < 28);
      for (let n = 0; n < 5; n++) {
        const world = createWorld(seed, floor);
        floor.doors.forEach((_, i) => openDoor(world.room, world.doorsOpen, i));
        addHero(world, 0);
        const cell = cells[(n * 97) % cells.length]!;
        const enemy = addEnemy(
          world,
          3,
          ((cell % floor.columns) + 0.5) * floor.tile,
          (Math.floor(cell / floor.columns) + 0.5) * floor.tile,
        )!;
        const hero = world.heroes[0]!;
        let closest = Infinity;
        for (let t = 0; t < 1500 && closest > 120; t++) {
          hero.invulnTicks = 100;
          run(world, 1);
          closest = Math.min(closest, Math.hypot(enemy.x - hero.x, enemy.y - hero.y));
        }
        if (closest > 120) stuck++;
      }
    }
    expect(stuck).toBe(0);
  }, 30_000);

  it("stays under 4 ms a tick with 10 heroes and 100 enemies", () => {
    const floor = generateFloor(9);
    const world = createWorld(9, floor);
    for (let i = 0; i < 10; i++) addHero(world, i);
    for (let i = 0; i < 100; i++) {
      const spot = floor.packs[i % floor.packs.length]!;
      addEnemy(world, ((i % 3) + 1) as 1 | 2 | 3, spot.x + (i % 5) * 8, spot.y);
    }
    const start = performance.now();
    run(world, 600);
    expect((performance.now() - start) / 600).toBeLessThan(4);
  });
});

describe("the rooms of each place", () => {
  const SEEDS = Array.from({ length: 30 }, (_, i) => i * 104729 + 3);
  const SECTION = 16;
  const sectionOf = (floor: Room, p: { x: number; y: number }): string =>
    [p.x, p.y].map((v) => Math.floor(v / floor.tile / SECTION)).join();

  it("can all be walked, on every floor", () => {
    for (let level = 1; level <= 9; level++) {
      for (const seed of SEEDS) {
        const floor = generateFloor(seed, level);
        const map = distanceMap({ ...floor, solid: floor.walls as boolean[] }, floor.spawn);
        const at = (p: { x: number; y: number }): number =>
          map[Math.floor(p.y / floor.tile) * floor.columns + Math.floor(p.x / floor.tile)]!;
        const places = [floor.exit!, floor.up, ...floor.packs, ...floor.doors, ...floor.traps];
        for (const place of [...places, ...(floor.shrines ?? [])]) {
          if (place) expect(at(place), `floor ${level}, seed ${seed}`).toBeGreaterThanOrEqual(0);
        }
        const open = openSecret(floor);
        const all = distanceMap({ ...open, solid: open.walls as boolean[] }, open.spawn);
        expect(open.walls.every((wall, i) => wall || all[i]! >= 0)).toBe(true);
      }
    }
  });

  it("have large things that are walls, away from the middle, the finds and each other", () => {
    const kinds = new Map<number, Set<string>>();
    for (const level of [1, 2, 4, 5, 7, 8]) {
      for (const seed of SEEDS) {
        const floor = generateFloor(seed, level);
        const place = Math.floor((level - 1) / 3);
        const seen = kinds.get(place) ?? new Set();
        kinds.set(place, seen);
        const cells = floor.landmarks!.flatMap((mark) => mark.cells);
        expect(new Set(cells).size).toBe(cells.length);
        expect(cells.every((cell) => floor.walls[cell] && floor.solid[cell])).toBe(true);
        for (const mark of floor.landmarks!) {
          seen.add(mark.kind);
          const middle = [mark.x, mark.y].map((v) => Math.abs(((v / floor.tile) % SECTION) - 8.5));
          if (Math.max(...middle) <= 3) expect(mark).toBe("away from the middle");
        }
        const finds = floor.containers.map(
          (p) => Math.floor(p.y / floor.tile) * floor.columns + Math.floor(p.x / floor.tile),
        );
        expect(cells.filter((cell) => finds.includes(cell))).toEqual([]);
      }
    }
    expect([...kinds.get(0)!]).toEqual(["cask"]);
    expect([...kinds.get(1)!].sort()).toEqual(["bedx0", "bedx1", "bedy0", "bedy1", "tableShrooms"]);
    expect([...kinds.get(2)!]).toEqual(["stall"]);
  });

  it("differ in size: small ones in the Crypt, long halls in the Icehouse", () => {
    /** Of the chambers with a pack, the share with this cell, counted from the middle, as given. */
    const share = (level: number, across: number, down: number, wall: boolean): number => {
      const found = SEEDS.flatMap((seed) => {
        const floor = generateFloor(seed, level);
        return floor.packs.map(({ x, y }) => {
          const [c, r] = [Math.floor(x / floor.tile) + across, Math.floor(y / floor.tile) + down];
          return floor.walls[r * floor.columns + c] === wall;
        });
      });
      return found.filter(Boolean).length / found.length;
    };
    // The outermost cells inside a chamber of the usual size, away from doorways and large things.
    expect(share(2, -7, 4, true)).toBeGreaterThan(0.1);
    expect([share(5, -7, 4, true), share(8, -7, 4, true)]).toEqual([0, 0]);
    // Where the wall between two chambers runs, two cells beside a doorway at most.
    expect(share(8, 8, 4, false)).toBeGreaterThan(0.04);
    expect([share(2, 8, 4, false), share(5, 8, 4, false)]).toEqual([0, 0]);
  });

  it("are left as they were in the last hall and above ground", () => {
    expect(generateFloor(3, 10).landmarks ?? []).toEqual([]);
    expect(generateFloor(3, 0).landmarks ?? []).toEqual([]);
  });

  it("keep the hidden thing in a chamber with four walls and without large things", () => {
    for (const level of [2, 5, 8]) {
      for (const seed of SEEDS) {
        const floor = generateFloor(seed, level);
        for (const spot of floor.secret?.spots ?? []) {
          const same = floor.landmarks!.filter(
            (m) => sectionOf(floor, m) === sectionOf(floor, spot),
          );
          for (const mark of same) {
            expect(Math.hypot(mark.x - spot.x, mark.y - spot.y)).toBeGreaterThan(2 * floor.tile);
          }
        }
      }
    }
  });

  it("leave the whole patch free where a party arrives, at both stairs", () => {
    for (let level = 1; level <= 10; level++) {
      const blocked: string[] = [];
      for (let seed = 1; seed <= 150; seed++) {
        const floor = generateFloor(seed * 7919, level);
        for (const stairs of [floor.up, floor.exit]) {
          if (!stairs) continue;
          // As far as `spawnPoint` in world.ts spreads them.
          for (const dx of [-15, -8, 0, 8, 15]) {
            for (const dy of [-15, -8, 0, 8, 15]) {
              const at = { x: stairs.x + dx, y: stairs.y + STAIR_ARRIVAL + dy };
              const put = collide(floor, at.x, at.y, HERO_RADIUS);
              if (put.x !== at.x || put.y !== at.y) blocked.push(`${seed}: ${dx}, ${dy}`);
            }
          }
        }
      }
      expect(blocked, `floor ${level}`).toEqual([]);
    }
  }, 30_000);
});
