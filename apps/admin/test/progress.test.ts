import { describe, expect, it } from "vitest";
import type { ProgressState } from "@couch-crawl/protocol";
import { ALL_BOSSES as TOGETHER, BOSSES } from "../../../packages/sim/src/index";
import {
  ALL_BOSSES,
  aboutRetry,
  bossName,
  clock,
  paceLine,
  placeOnTheWay,
  retryWords,
  usedNow,
  voteLine,
} from "../src/progress";

const at = (floor: number, result = 0, limit = 4 * 3600): ProgressState => ({
  floor,
  bosses: 0,
  result,
  used: 0,
  limit,
  since: 0,
  target: 0,
  left: 0,
  retry: 0,
  intro: 0,
});
const minutes = (n: number): number => n * 60;

describe("progress on the lead's page", () => {
  it("names the bosses as the game does", () => {
    for (const [type, { name }] of Object.entries(BOSSES)) expect(bossName(+type)).toBe(name);
    expect([ALL_BOSSES, bossName(TOGETHER)]).toEqual([TOGETHER, "All four bosses"]);
  });

  it("says where the party is, also below the last hall", () => {
    expect([0, 4, 10, 11, 12, 13].map(placeOnTheWay)).toEqual([
      ...["Not below yet", "Floor 4 of 10", "Floor 10 of 10", "Floor 11, the Old Foundry"],
      ...["Floor 12, the Old Foundry", "The Casting Hall"],
    ]);
  });

  it("says which boss a restart goes back to", () => {
    expect(aboutRetry(4)).toMatch(/floor 4: .*Old Clapper fell/);
    expect(aboutRetry(7)).toMatch(/floor 7: .*Mother Morel fell/);
    expect(aboutRetry(7)).not.toContain("left floor");
    expect(aboutRetry(10)).toMatch(/floor 10: .*left floor 9.*Hoarfrost Hog fell/);
  });

  it("has words of its own for the hall below the King, where the win stands", () => {
    expect([4, 13].map(retryWords)).toEqual([
      "Restart from floor 4",
      "Restart from the Casting Hall",
    ]);
    expect(aboutRetry(13)).toMatch(/Casting Hall: .*The win over the King stands/);
    expect(aboutRetry(13)).not.toContain("floor 13");
    const line = (result: number) => paceLine({ ...at(13, result), retry: 13 }, minutes(200));
    expect(line(0)).toBe("The King is beaten, and that win stands. Now all four bosses at once.");
    expect(line(1)).toBe("The run is won, and all four bosses at once are beaten too.");
    expect(line(2)).toMatch(/win stands\. .*down\. Restart from the Casting Hall, or/);
  });

  it("knows the two floors between him and that hall", () => {
    expect(aboutRetry(11)).toMatch(/^Restart from floor 11: .*The win over the King stands/);
    const line = (floor: number, result = 0) =>
      paceLine({ ...at(floor, result), retry: floor }, minutes(200));
    expect(line(11)).toBe(
      "The King is beaten, and that win stands. " +
        "Now two floors of the Old Foundry, then all four bosses at once.",
    );
    expect(line(12)).toMatch(/Now the second floor of the Old Foundry, then all four/);
    expect(line(12, 2)).toMatch(/win stands\. .*down\. Restart from floor 12, or/);
  });

  it("says how the vote stands", () => {
    const vote = { yes: 4, voters: 6, needed: 4, seconds: 90 };
    expect(voteLine(vote)).toBe("4 of 6 want to go down, 4 needed");
    expect(voteLine({ ...vote, yes: 1 })).toBe("1 of 6 wants to go down, 4 needed");
  });

  it("says whether the team is on pace", () => {
    const line = (floor: number, used: number) => paceLine(at(floor), minutes(used));
    expect(line(0, 0)).toBe("Not started. The run is planned for 90 to 120 minutes.");
    // After a restart the pace is that of the new run.
    expect(paceLine({ ...at(0), since: minutes(40) }, minutes(41))).toMatch(/On pace/);
    expect(paceLine({ ...at(1), since: minutes(180) }, minutes(181))).toMatch(/less than 2 hours/);
    expect(paceLine({ ...at(1), since: minutes(120) }, minutes(121))).toMatch(/On pace/);
    // The longer end of the plan counts: 12 minutes a floor.
    expect(line(5, 60)).toBe("On pace for the planned 90 to 120 minutes.");
    expect(line(5, 61)).toMatch(/still fine/);
    expect(line(5, 90)).toMatch(/still fine/);
    expect(line(5, 91)).toMatch(/Slow:/);
    expect(line(5, 121)).toMatch(/not be finished/);
    expect(line(10, 180)).toMatch(/still fine/);
    expect(paceLine(at(10, 1), minutes(100))).toMatch(/won/);
    expect(paceLine(at(2, 2), minutes(10))).toMatch(/down. Start a new run/);
    expect(paceLine({ ...at(5, 2), retry: 4 }, minutes(50))).toMatch(/from floor 4, or/);
    expect(paceLine(at(1, 0, 3600), minutes(10))).toMatch(/trial.* 90 to 120 minutes/);
  });

  it("counts the time on from what the server said, up to the end of the session", () => {
    const state = { ...at(2), used: 100, at: 5000 };
    expect(usedNow(state, 15_000)).toBe(110);
    expect(usedNow({ ...state, used: 0 }, 15_000)).toBe(0);
    expect(usedNow(state, 1e9)).toBe(4 * 3600);
    expect(clock(3905)).toBe("1:05");
  });
});
