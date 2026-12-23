import { describe, expect, it } from "vitest";
import {
  STAIRS_HINT_TICKS,
  addHero,
  createWorld,
  generateFloor,
  stairsHinted,
  step,
  type World,
} from "../src";

function run(world: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(world, new Map());
}

function floor(): World {
  const world = createWorld(1, generateFloor(1, 1));
  addHero(world);
  return world;
}

describe("the hint at the stairs", () => {
  it("comes after eight minutes on the floor, not counted in the lobby or in a camp", () => {
    const world = floor();
    run(world, 100);
    expect(world.floorTicks[1] ?? 0).toBe(0);
    world.spawnPacks = true;
    world.campTicks = 100;
    // Somebody with a boon still to pick holds the camp open.
    Object.assign(world.heroes[0]!, { offer: [0, 1, 2], picked: -1 });
    run(world, 50);
    expect(world.floorTicks[1] ?? 0).toBe(0);
    world.campTicks = 0;
    // Set ahead: eight minutes of steps take long.
    world.floorTicks[1] = STAIRS_HINT_TICKS - 2;
    run(world, 1);
    expect(stairsHinted(world)).toBe(false);
    run(world, 1);
    expect(stairsHinted(world)).toBe(true);
  });

  it("counts each floor for itself", () => {
    const world = floor();
    world.floorTicks[2] = STAIRS_HINT_TICKS;
    expect(stairsHinted(world)).toBe(false);
    world.room = generateFloor(2, 2);
    expect(stairsHinted(world)).toBe(true);
  });
});
