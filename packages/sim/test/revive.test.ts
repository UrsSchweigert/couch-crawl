import { describe, expect, it } from "vitest";
import {
  ARENA,
  REVIVE_HEALTH,
  REVIVE_TICKS,
  addHero,
  createWorld,
  step,
  type World,
} from "../src/index";

function team(size: number): World {
  const world = createWorld(1, ARENA, "normal");
  for (let i = 0; i < size; i++) addHero(world, i);
  const [first] = world.heroes;
  for (const hero of world.heroes) if (hero) [hero.x, hero.y] = [first!.x, first!.y];
  first!.health = 0;
  return world;
}

const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};

describe("revive", () => {
  it("brings a downed hero back after a while next to a teammate", () => {
    const world = team(2);
    const downed = world.heroes[0]!;
    run(world, REVIVE_TICKS - 1);
    expect(downed.health).toBe(0);
    run(world, 1);
    // The Warrior's own recovery may add its 1.
    expect(downed.health - REVIVE_HEALTH).toBeLessThanOrEqual(1);
    expect(downed.health).toBeGreaterThanOrEqual(REVIVE_HEALTH);
    expect(downed.invulnTicks).toBeGreaterThan(0);
  });

  it("is quicker with more helpers and fades when they leave", () => {
    const world = team(3);
    run(world, REVIVE_TICKS / 2);
    // The Warrior's own recovery may add its 1.
    expect(world.heroes[0]!.health - REVIVE_HEALTH).toBeLessThanOrEqual(1);
    expect(world.heroes[0]!.health).toBeGreaterThanOrEqual(REVIVE_HEALTH);

    const other = team(2);
    run(other, 60);
    other.heroes[1]!.x += 200;
    run(other, 20);
    expect(other.heroes[0]!.reviveTicks).toBe(40);
  });

  it("does nothing for a hero left alone", () => {
    const world = team(1);
    run(world, REVIVE_TICKS * 2);
    expect(world.heroes[0]!.health).toBe(0);
  });
});
