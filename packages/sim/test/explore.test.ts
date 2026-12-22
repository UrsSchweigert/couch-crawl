import { describe, expect, it } from "vitest";
import {
  CLEARED_TICKS,
  EXPLORE_CELL,
  addHero,
  createWorld,
  exploreCell,
  generateFloor,
  hashWorld,
  step,
  type World,
} from "../src/index";
import { EXPLORE_RADIUS, EXPLORE_TICKS } from "../src/explore";

function start(level: number, heroes = 1): World {
  const world = createWorld(7, generateFloor(7, level));
  for (let i = 0; i < heroes; i++) addHero(world);
  return world;
}

function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(world, new Map());
}

describe("explored squares", () => {
  it("are those near any hero, and stay once found", () => {
    const world = start(1, 2);
    const { room } = world;
    const exit = room.exit!;
    run(world, EXPLORE_TICKS);
    const [hero, other] = [world.heroes[0]!, world.heroes[1]!];
    expect(world.explored.has(exploreCell(room, hero.x, hero.y))).toBe(true);
    expect(world.explored.has(exploreCell(room, exit.x, exit.y))).toBe(false);
    const most = (Math.PI * (EXPLORE_RADIUS + EXPLORE_CELL) ** 2) / EXPLORE_CELL ** 2;
    expect(world.explored.size).toBeLessThan(2 * most);

    const before = [...world.explored];
    Object.assign(other, { x: exit.x, y: exit.y });
    run(world, EXPLORE_TICKS);
    expect(world.explored.has(exploreCell(room, exit.x, exit.y))).toBe(true);
    // In the order they were found: the server sends what was added since.
    expect([...world.explored].slice(0, before.length)).toEqual(before);
  });

  it("stay inside the floor for a hero in its corner", () => {
    const world = start(1);
    const { room } = world;
    Object.assign(world.heroes[0]!, { x: room.width - 30, y: room.height - 30 });
    run(world, EXPLORE_TICKS);
    const last = exploreCell(room, room.width - 1, room.height - 1);
    expect(Math.max(...world.explored)).toBe(last);
  });

  it("are remembered for a floor the party comes back to", () => {
    const world = start(0);
    run(world, EXPLORE_TICKS);
    const yard = world.explored;
    const travel = (way: 1 | -1): void => {
      world.travel = way;
      world.clearedTicks = 1;
      run(world, 1);
    };
    expect(CLEARED_TICKS).toBeGreaterThan(1);
    travel(1);
    expect(world.room.level).toBe(1);
    expect(world.explored).not.toBe(yard);
    travel(-1);
    expect(world.room.level).toBe(0);
    expect(world.explored).toBe(yard);
  });

  it("count towards the hash of the world", () => {
    const world = start(1);
    const hash = hashWorld(world);
    world.explored.add(1);
    expect(hashWorld(world)).not.toBe(hash);
  });
});
