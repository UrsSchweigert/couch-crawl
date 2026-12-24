import { HeroClass } from "@couch-crawl/protocol";
import { HeroWays, addHero, createWorld, generateFloor, maxHealth, step } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { addHealers, botInputs } from "../src/bots";

describe("bots of local play", () => {
  const party = () => {
    const world = createWorld(7, generateFloor(7, 1));
    addHero(world, 0, HeroClass.Warrior);
    return { world, slots: addHealers(world, 2), ways: new HeroWays() };
  };

  it("are Clerics, and no more than there is room for", () => {
    const { world, slots } = party();
    expect(slots.map((slot) => world.heroes[slot]!.heroClass)).toEqual([
      HeroClass.Cleric,
      HeroClass.Cleric,
    ]);
    expect(addHealers(world, 99)).toHaveLength(7);
  });

  it("do not count as players, and get the fallen player up again", () => {
    const { world, slots, ways } = party();
    const player = world.heroes[0]!;
    player.health = 0;
    for (let tick = 0; tick < 60 * 20 && player.health === 0; tick++) {
      step(world, botInputs(world, slots, ways));
    }
    expect(slots.every((slot) => world.heroes[slot]!.away)).toBe(true);
    expect(player.health).toBeGreaterThan(0);
    expect(player.health).toBeLessThanOrEqual(maxHealth(player));
  });
});
