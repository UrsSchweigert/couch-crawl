import { HeroClass } from "@couch-crawl/protocol";
import {
  BOSS_ALONE,
  HeroWays,
  addHero,
  clericShare,
  createWorld,
  generateFloor,
  maxHealth,
  packWorld,
  partyPower,
  removeHero,
  step,
  unpackWorld,
} from "@couch-crawl/sim";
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

  it("are the computer's own: with both healers fiends hit harder, also in a saved run", () => {
    const { world, slots, ways } = party();
    step(world, botInputs(world, slots, ways));
    expect(clericShare(world)).toBe(210);
    expect(clericShare(unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!)).toBe(210);
    removeHero(world, slots.pop()!);
    expect(clericShare(world)).toBe(100);
  });

  it("take nothing off a boss by coming in the middle of a fight and going again", () => {
    const world = createWorld(7, generateFloor(7, 3));
    world.spawnPacks = true;
    addHero(world, 0, HeroClass.Warrior);
    const { x, y } = world.room.arena!;
    const ways = new HeroWays();
    const slots: number[] = [];
    const play = (): number => {
      for (let tick = 0; tick < 30; tick++) {
        world.packsSpawned.fill(true);
        for (const hero of world.heroes)
          if (hero) Object.assign(hero, { x, y: y + 200, health: 90 });
        step(world, botInputs(world, slots, ways));
      }
      const { scaledFor, share } = world.bosses[0]!;
      return partyPower(world, scaledFor, share);
    };
    const alone = play();
    expect(world.bosses[0]).toMatchObject({
      ...{ scaledFor: 1, share: BOSS_ALONE[HeroClass.Warrior]![0] },
    });
    slots.push(addHero(world, undefined, HeroClass.Warrior));
    expect(play()).toBeGreaterThanOrEqual(alone);
    expect(world.bosses[0]!.scaledFor).toBe(2);
    removeHero(world, slots.pop()!);
    expect(play()).toBeGreaterThanOrEqual(alone);
  });
});
