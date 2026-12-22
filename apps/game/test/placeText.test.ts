import { describe, expect, it } from "vitest";
import { ICONS } from "../src/hudState";
import { iconSvg } from "../src/effectsIcons";
import { goal, notice, placeName } from "../src/placeText";

describe("the words in the corner", () => {
  it("name every place of a run", () => {
    expect([0, 1, 3, 4, 9, 10].map(placeName)).toEqual([
      "The Surface",
      "The Crypt, floor 1",
      "The Crypt, floor 3",
      "The Mossworks, floor 4",
      "The Icehouse, floor 9",
      "The Last Hall",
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
    expect(notice("removed", "running", 20)).toContain("removed you");
    expect(notice("unreachable", undefined, undefined)).toContain("cannot be reached");
  });
});

describe("the pictures of the skills", () => {
  it("are all there, each its own", () => {
    expect(new Set(ICONS.map(iconSvg)).size).toBe(ICONS.length);
    for (const icon of ICONS) expect(iconSvg(icon)).not.toMatch(/undefined|NaN/);
  });
});
