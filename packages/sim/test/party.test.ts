import { describe, expect, it } from "vitest";
import {
  GROUP_RANGE,
  addHero,
  bringToParty,
  createWorld,
  generateFloor,
  lineOfSight,
  type World,
} from "../src/index";

/** A party on the surface: heroes 0 to 2 together, 3 and 4 far off. */
function spread(): World {
  const world = createWorld(1, generateFloor(1, 0));
  for (let i = 0; i < 5; i++) addHero(world, i);
  const at = [
    [200, 600],
    [240, 600],
    [220, 640],
    [800, 600],
    [830, 600],
  ];
  world.heroes.forEach((hero, i) => {
    if (hero) [hero.x, hero.y] = at[i] as [number, number];
  });
  return world;
}

const distance = (world: World, a: number, b: number): number =>
  Math.hypot(world.heroes[a]!.x - world.heroes[b]!.x, world.heroes[a]!.y - world.heroes[b]!.y);

describe("bringing a hero to the party", () => {
  it("puts them on a free spot by the largest group", () => {
    const world = spread();
    expect(bringToParty(world, 3)).toBe(true);
    expect(distance(world, 3, 0)).toBeLessThan(GROUP_RANGE / 2);
    for (const other of [0, 1, 2]) expect(distance(world, 3, other)).toBeGreaterThanOrEqual(20);
    expect(lineOfSight(world.room, world.heroes[0]!, world.heroes[3]!)).toBe(true);
  });

  it("leaves out the downed and those nobody steers when it looks for the group", () => {
    const world = spread();
    for (const slot of [0, 1]) world.heroes[slot]!.health = 0;
    world.heroes[2]!.away = true;
    expect(bringToParty(world, 2)).toBe(true);
    expect(distance(world, 2, 3)).toBeLessThan(GROUP_RANGE / 2);
  });

  it("moves a downed hero, who stays down", () => {
    const world = spread();
    Object.assign(world.heroes[4]!, { health: 0, reviveTicks: 50 });
    expect(bringToParty(world, 4)).toBe(true);
    expect(world.heroes[4]).toMatchObject({ health: 0, reviveTicks: 0 });
    expect(distance(world, 4, 0)).toBeLessThan(GROUP_RANGE / 2);
  });

  it("does nothing when nobody else stands, or for a free slot", () => {
    const world = spread();
    for (const slot of [0, 1, 2, 3]) world.heroes[slot]!.health = 0;
    const before = world.heroes[4]!.x;
    expect(bringToParty(world, 4)).toBe(false);
    expect(world.heroes[4]!.x).toBe(before);
    expect(bringToParty(world, 9)).toBe(false);
  });
});
