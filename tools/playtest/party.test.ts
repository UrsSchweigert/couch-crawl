import { describe, expect, it } from "vitest";
import { FINAL_FLOOR, RunResult, generateFloor } from "@couch-crawl/sim";
import { PROFILES, guard } from "./bots";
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

  it("opens cages when the run has that quest", { timeout: 60_000 }, () => {
    const world = watchedWorld(4, 1, 0, 1);
    const party = new BotParty(world, { profile: PROFILES["practised"]!, safe: true });
    for (let t = 0; t < 900 * SECOND && world.questDone[0] !== 3; t++) party.step();
    expect(world.questDone[0]).toBe(3);
    expect(world.gifts).toBe(5);
    expect(party.helped).toEqual([]);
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

  it("keeps one of three hurt heroes from falling with the others", () => {
    const world = watchedWorld(3, 1);
    const up = world.heroes.slice(0, 3).map((h) => h!);
    for (const hero of world.heroes) if (hero) hero.health = up.includes(hero) ? 20 : 0;
    guard(world);
    expect(up.filter((h) => h.invulnTicks > 0)).toHaveLength(1);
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
