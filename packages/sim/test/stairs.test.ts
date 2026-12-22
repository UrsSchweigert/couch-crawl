import { Button } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  CLEARED_TICKS,
  EXIT_RADIUS,
  STAIR_TICKS,
  STAIR_RADIUS,
  STAIR_GATHER,
  addHero,
  createWorld,
  generateFloor,
  step,
  type Point,
  type World,
} from "../src/index";

function surface(heroes: number): World {
  const world = createWorld(7, generateFloor(7, 0));
  world.spawnPacks = true;
  for (let i = 0; i < heroes; i++) addHero(world);
  return world;
}

function put(world: World, at: Point, ...slots: number[]): void {
  for (const slot of slots) Object.assign(world.heroes[slot]!, { x: at.x, y: at.y, ready: true });
}

function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(world, new Map());
}

/** Clears the way down of the floor the world is on, and sends one hero down it. */
function descend(world: World): void {
  world.packsSpawned.fill(true);
  world.enemies = [];
  put(world, world.room.exit!, ...world.heroes.flatMap((h) => (h ? [h.slot] : [])));
  run(world, CLEARED_TICKS + 1);
  // Nobody wants a boon here.
  world.campTicks = 0;
}

describe("the surface and the stairs", () => {
  it("is a safe yard with only the way down", () => {
    const room = generateFloor(7, 0);
    expect(room.level).toBe(0);
    expect(room.packs).toEqual([]);
    expect(room.traps).toEqual([]);
    expect(room.up).toBeUndefined();
    expect(room.exit).toBeDefined();
  });

  it("goes down only when everybody is close and more than half have clicked", () => {
    const world = surface(4);
    put(world, world.room.exit!, 0, 1, 2);
    run(world, STAIR_TICKS + 2);
    // The fourth is still across the yard.
    expect(world.room.level).toBe(0);
    const exit = world.room.exit!;
    Object.assign(world.heroes[3]!, { x: exit.x + STAIR_GATHER - 5, y: exit.y });
    run(world, STAIR_TICKS + 1);
    expect(world.room.level).toBe(1);
    expect(world.room.up).toBeDefined();
  });

  it("does not use the stairs it arrives at", () => {
    const world = surface(3);
    put(world, world.room.exit!, 0, 1, 2);
    run(world, STAIR_TICKS + 1);
    for (const hero of world.heroes.slice(0, 3)) {
      const { up } = world.room;
      expect(Math.hypot(hero!.x - up!.x, hero!.y - up!.y)).toBeGreaterThan(EXIT_RADIUS);
    }
    run(world, STAIR_TICKS * 3);
    expect(world.room.level).toBe(1);
  });

  it("goes back up to a cleared floor, and finds the deepest one full again", () => {
    const world = surface(3);
    put(world, world.room.exit!, 0, 1, 2);
    run(world, STAIR_TICKS + 1);
    descend(world);
    expect(world.room.level).toBe(2);

    put(world, world.room.up!, 0, 1);
    run(world, STAIR_TICKS + 1);
    expect(world.room.level).toBe(1);
    expect(world.broken.every(Boolean)).toBe(true);
    run(world, 120);
    expect(world.enemies).toEqual([]);
    expect(world.exitOpen).toBe(true);

    put(world, world.room.exit!, 0, 1);
    run(world, STAIR_TICKS + 1);
    expect(world.room.level).toBe(2);
    expect(world.packsSpawned.some(Boolean)).toBe(false);
  });

  it("does not let one hero drag the party down from a floor cleared before", () => {
    const world = surface(3);
    put(world, world.room.exit!, 0, 1, 2);
    run(world, STAIR_TICKS + 1);
    descend(world);
    put(world, world.room.up!, 0, 1);
    run(world, STAIR_TICKS + 1);
    put(world, world.room.exit!, 0);
    run(world, CLEARED_TICKS + 1);
    expect(world.room.level).toBe(1);
  });

  it("keeps the deepest floor's barrels broken after a trip up", () => {
    const world = surface(1);
    put(world, world.room.exit!, 0);
    run(world, STAIR_TICKS + 1);
    world.broken[0] = true;
    put(world, world.room.up!, 0);
    run(world, STAIR_TICKS + 1);
    put(world, world.room.exit!, 0);
    run(world, STAIR_TICKS + 1);
    expect(world.room.level).toBe(1);
    expect(world.broken[0]).toBe(true);
    expect(world.broken.filter(Boolean)).toHaveLength(1);
  });

  it("does not wait on the stairs for a hero nobody is steering", () => {
    const world = surface(2);
    world.heroes[1]!.away = true;
    put(world, world.room.exit!, 0);
    run(world, STAIR_TICKS + 1);
    expect(world.room.level).toBe(1);
  });

  it("takes a click, not a walk across, and forgets it on the way off", () => {
    const world = surface(1);
    const exit = world.room.exit!;
    Object.assign(world.heroes[0]!, { x: exit.x, y: exit.y });
    run(world, STAIR_TICKS + 2);
    expect(world.room.level).toBe(0);
    step(world, new Map([[0, { stickX: 0, stickY: 0, buttons: Button.Use }]]));
    expect(world.heroes[0]!.ready).toBe(true);
    Object.assign(world.heroes[0]!, { x: exit.x + STAIR_RADIUS + 20 });
    step(world, new Map());
    expect(world.heroes[0]!.ready).toBe(false);
  });
});
