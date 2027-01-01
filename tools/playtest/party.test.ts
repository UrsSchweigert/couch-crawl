import { describe, expect, it } from "vitest";
import { FINAL_FLOOR, Quest, RunResult, STAFF, generateFloor, step } from "@couch-crawl/sim";
import { PROFILES, guard, partyOf } from "./bots";
import { BotParty, STUCK_TICKS, WATCHED, watchedWorld } from "./party";

const SECOND = 60;

describe("the party of bots to be watched", () => {
  it("walks from the surface down to floor 2 and picks its boons", { timeout: 60_000 }, () => {
    const world = watchedWorld(7, 0);
    const party = new BotParty(world, { profile: PROFILES["practised"]!, safe: true });
    let camped = 0;
    for (let t = 0; t < 1200 * SECOND && (world.room.level! < 2 || world.campTicks > 0); t++) {
      party.step();
      if (world.campTicks > 0) camped++;
    }
    expect(world.room.level).toBe(2);
    // Long enough to read the cards, and not until the time is up.
    expect(camped).toBeGreaterThan(3 * SECOND);
    expect(camped).toBeLessThan(18 * SECOND);
    // Gear that nobody needed has paid for something at the merchant's.
    expect(world.bought.length).toBeGreaterThan(0);
    for (const hero of world.heroes.slice(0, WATCHED.length)) {
      expect(hero!.boons.reduce((a, b) => a + b)).toBe(1);
    }
  });

  it("plays floor 1 with the Battlemage and the Rogue in it too", { timeout: 60_000 }, () => {
    const world = watchedWorld(5, 1, 0, 0, partyOf("wcbd"));
    const party = new BotParty(world, { profile: PROFILES["practised"]!, safe: true });
    for (let t = 0; t < 900 * SECOND && world.room.level! < 2; t++) party.step();
    expect(world.room.level).toBe(2);
    expect(party.helped).toEqual([]);
    for (const hero of world.heroes.slice(0, 4)) expect(hero!.stats.kills).toBeGreaterThan(0);
  });

  it("opens cages when the run has that quest", { timeout: 60_000 }, () => {
    const world = watchedWorld(4, 1, 0, 1);
    const party = new BotParty(world, { profile: PROFILES["practised"]!, safe: true });
    for (let t = 0; t < 900 * SECOND && world.questDone[0] !== 3; t++) party.step();
    expect(world.questDone[0]).toBe(3);
    expect(world.gifts).toBe(5);
    expect(party.helped).toEqual([]);
  });

  it("does the step of a boss's favour on its floor", { timeout: 60_000 }, () => {
    const world = watchedWorld(4, 2, 0, STAFF);
    const party = new BotParty(world, { profile: PROFILES["practised"]!, safe: true });
    for (let t = 0; t < 900 * SECOND && world.questDone[Quest.Afternoons] === 0; t++) party.step();
    expect(world.questDone[Quest.Afternoons]).toBe(0b010);
  });

  it("is not wiped in safe mode, whatever hits it", () => {
    const world = watchedWorld(3, FINAL_FLOOR);
    const party = new BotParty(world, { profile: PROFILES["new"]!, safe: true });
    for (let t = 0; t < 120 * SECOND; t++) {
      // Everybody one blow from falling.
      for (const hero of world.heroes) if (hero && hero.health > 1) hero.health = 1;
      party.step();
      expect(world.result).toBe(RunResult.None);
    }
  });

  it("keeps one hero up when circles land on everybody at once", () => {
    const world = watchedWorld(3, 1);
    const party = world.heroes.filter((h) => !!h);
    const { x, y } = party[0]!;
    for (const hero of party) Object.assign(hero, { x, y });
    guard(world);
    expect(party.filter((h) => h.invulnTicks > 0)).toHaveLength(0);
    const circle = { x, y, fuse: 1, targetSlot: 0, power: 400, damage: 10, radius: 40 };
    for (let id = 1; id <= 12; id++) world.shots.push({ ...circle, id });
    guard(world);
    step(world, new Map());
    expect(party.filter((h) => h.health > 0)).toHaveLength(1);
  });

  it("is set down where it was going when it does not get on", () => {
    const world = watchedWorld(5, 1);
    const party = new BotParty(world, { profile: PROFILES["casual"]!, safe: false });
    const { x, y } = generateFloor(5, 1).spawn;
    for (let t = 0; t < STUCK_TICKS + SECOND; t++) {
      // As if there were no way out of the first corner.
      if (party.helped.length === 0) {
        for (const hero of world.heroes) if (hero) Object.assign(hero, { x, y });
      }
      party.step();
    }
    expect(party.helped).toHaveLength(1);
    for (const hero of world.heroes) {
      if (hero) expect(Math.hypot(hero.x - x, hero.y - y)).toBeGreaterThan(100);
    }
  });
});
