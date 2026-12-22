import { Button } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  CLEARED_TICKS,
  FIRST_ROOM,
  HERO_RADIUS,
  TILE_SIZE,
  addEnemy,
  addHero,
  collide,
  createWorld,
  isSolidAt,
  lineOfSight,
  parseRoom,
  step,
  type HeroInput,
  type Room,
  type World,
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

  it("opens once every pack has appeared and is beaten, and starts the room over", () => {
    const world = withHero(room);
    world.spawnPacks = true;
    const hero = world.heroes[0]!;
    const exit = room.exit!;
    run(world, 1);
    expect(world.enemies).toHaveLength(0);
    expect(world.exitOpen).toBe(false);

    hero.x = room.packs[0]!.x - 300;
    run(world, 1);
    expect(world.enemies.length).toBeGreaterThan(0);
    const count = world.enemies.length;
    run(world, 1);
    expect(world.enemies).toHaveLength(count);

    world.enemies = [];
    hero.health = 40;
    run(world, 1);
    expect(world.exitOpen).toBe(true);
    [hero.x, hero.y] = [exit.x, exit.y];
    run(world, 1);
    expect(world.clearedTicks).toBe(CLEARED_TICKS);
    run(world, CLEARED_TICKS);
    expect(world.exitOpen).toBe(false);
    expect(world.packsSpawned).toBe(0);
    expect(hero.health).toBe(100);
    expect(Math.hypot(hero.x - room.spawn.x, hero.y - room.spawn.y)).toBeLessThan(60);
  });

  it("starts the room over when every hero is down", () => {
    const world = withHero(room);
    world.spawnPacks = true;
    const hero = world.heroes[0]!;
    hero.x = room.packs[0]!.x - 300;
    run(world, 1);
    hero.health = 0;
    run(world, 1);
    expect(world.clearedTicks).toBe(CLEARED_TICKS);
    run(world, CLEARED_TICKS);
    expect([hero.health, world.enemies.length, world.packsSpawned]).toEqual([100, 0, 0]);
  });

  it("stays shut while packs are off", () => {
    const world = withHero(room);
    run(world, 5);
    expect(world.exitOpen).toBe(false);
  });
});

describe("the first room", () => {
  it("can be walked from the spawn to the exit and every pack", () => {
    const map = distanceMap(FIRST_ROOM, FIRST_ROOM.spawn);
    const at = (p: { x: number; y: number }): number =>
      map[Math.floor(p.y / TILE_SIZE) * FIRST_ROOM.columns + Math.floor(p.x / TILE_SIZE)]!;
    for (const place of [FIRST_ROOM.exit!, ...FIRST_ROOM.packs])
      expect(at(place)).toBeGreaterThan(0);
  });

  it("lets a new hero stand around before the first pack appears", () => {
    const world = withHero(FIRST_ROOM);
    world.spawnPacks = true;
    run(world, 60);
    expect(world.enemies).toHaveLength(0);
  });
});
