import { describe, expect, it } from "vitest";
import { ICONS } from "../src/hudState";
import { iconSvg } from "../src/effectsIcons";
import { CORNER_MS, CornerClock, goal, notice, placeName, type CornerNews } from "../src/placeText";

describe("the words in the corner", () => {
  it("tells the host of a kick-off what they are there for, on every floor", () => {
    const at = { level: 0, exitOpen: false, leaving: false, host: true };
    expect(goal(at)).toContain("You are the host");
    expect(goal({ ...at, level: 3, boss: "Old Clapper" })).toBe(goal(at));
    expect(goal({ ...at, level: 1, resting: true })).toContain("rests");
    expect(goal({ ...at, leaving: true })).toBe("Down the stairs");
  });

  it("name every place of a run", () => {
    expect([0, 1, 3, 4, 9, 10, 13].map(placeName)).toEqual([
      "The Surface",
      "The Crypt, floor 1",
      "The Crypt, floor 3",
      "The Mossworks, floor 4",
      "The Icehouse, floor 9",
      "The Last Hall",
      "The Casting Hall",
    ]);
  });

  it("say what to do next", () => {
    const floor = { level: 3, exitOpen: true, leaving: false };
    expect(goal({ ...floor, level: 0 })).toContain("click the stairs");
    expect(goal(floor)).toBe("Find the stairs down");
    expect(goal({ ...floor, boss: "Old Clapper", exitOpen: false })).toBe(
      "Find and beat Old Clapper",
    );
    expect(goal({ level: 10, boss: "The Lantern King", exitOpen: false, leaving: false })).toBe(
      "Beat the Lantern King",
    );
    const four = { level: 13, boss: "Old Clapper", exitOpen: false, leaving: false };
    expect(goal(four)).toBe("Beat all four of them");
    expect(goal({ ...four, exitOpen: true })).toBe("The run is won");
    expect(goal({ ...floor, boss: "Old Clapper" })).toBe("Find the stairs down");
    expect(goal({ ...floor, leaving: true, goingUp: true })).toBe("Up the stairs");
  });

  it("speak up only when something is in the way", () => {
    expect(notice("playing", "running", 3000)).toBe("");
    expect(notice("playing", undefined, undefined)).toBe("");
    expect(notice("playing", "running", 600)).toBe("The session ends in 10 minutes.");
    expect(notice("playing", "paused", 45)).toBe(
      "Paused by the team lead. The session ends in 45 seconds.",
    );
    expect(notice("playing", "lobby", undefined)).toBe("Waiting for the team lead to start.");
    const begins = "2027-01-05T10:00:00.000Z";
    const at = new Date(begins).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    expect(notice("playing", "lobby", undefined, begins)).toBe(
      `You are early: the session begins at ${at}.`,
    );
    expect(notice("disconnected", "lobby", undefined, begins)).not.toContain("early");
    // The panel over the game says why somebody is out.
    expect(notice("removed", "running", 20)).toBe("");
  });
});

describe("the clock of the corner", () => {
  const news: CornerNews = {
    seed: 7,
    goal: "Find the stairs down",
    quests: ["Free the Fifty: 3 of 50 · keys 0"],
    found: 0b1,
    beaten: 0,
    hint: false,
    ring: false,
    boon: 0,
    camp: false,
  };
  /** Frame by frame, for so long. Whether it shows at the end. */
  const watch = (clock: CornerClock, what: CornerNews, ms: number): boolean => {
    let shows = clock.shows(what, 0);
    for (let t = 0; t < ms; t += 100) shows = clock.shows(what, 100);
    return shows;
  };

  it("lets the words go 30 seconds after the last change", () => {
    expect(CORNER_MS).toBe(30_000);
    const clock = new CornerClock();
    expect(watch(clock, news, CORNER_MS - 100)).toBe(true);
    expect(watch(clock, news, 100)).toBe(false);
    expect(watch(clock, news, CORNER_MS * 3)).toBe(false);
  });

  it("brings them back when the camp closes on a floor already faded", () => {
    const clock = new CornerClock();
    expect(watch(clock, { ...news, camp: true }, CORNER_MS * 2)).toBe(false);
    expect(clock.shows(news, 16)).toBe(true);
  });

  it.each([
    ["another floor", { seed: 8 }],
    ["another goal", { goal: "Down the stairs" }],
    ["a prisoner freed", { quests: ["Free the Fifty: 4 of 50 · keys 0"] }],
    ["a secret found", { found: 0b11 }],
    ["a boss beaten", { beaten: 1 }],
    ["the mark on the map", { hint: true }],
    ["the boon of a shrine", { boon: 2 }],
    ["the camp over the floor", { camp: true }],
  ])("brings them back for another 30 at %s", (_, change) => {
    const clock = new CornerClock();
    expect(watch(clock, news, CORNER_MS)).toBe(false);
    const now = { ...news, ...change };
    expect(clock.shows(now, 16)).toBe(true);
    expect(watch(clock, now, CORNER_MS - 100)).toBe(true);
    expect(watch(clock, now, 100)).toBe(false);
  });

  it("holds them while a ring of light waits, also when nothing changes", () => {
    const clock = new CornerClock();
    expect(watch(clock, { ...news, hint: true }, CORNER_MS * 2)).toBe(false);
    const waiting = { ...news, hint: true, ring: true };
    expect(clock.shows(waiting, 16)).toBe(true);
    expect(watch(clock, waiting, CORNER_MS * 3)).toBe(true);
    const gone = { ...news, hint: true };
    expect(watch(clock, gone, CORNER_MS - 100)).toBe(true);
    expect(watch(clock, gone, 100)).toBe(false);
  });

  it("starts again at a change while they still show", () => {
    const clock = new CornerClock();
    watch(clock, news, CORNER_MS - 1000);
    expect(watch(clock, { ...news, found: 0b11 }, CORNER_MS - 100)).toBe(true);
  });
});

describe("the pictures of the skills", () => {
  it("are all there, each its own", () => {
    expect(new Set(ICONS.map(iconSvg)).size).toBe(ICONS.length);
    for (const icon of ICONS) expect(iconSvg(icon)).not.toMatch(/undefined|NaN/);
  });
});
