import type { RunSummary } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { STORY } from "../src/storyText";
import { endScreen, namesWebsite, whatNext } from "../src/summary";

const run = {
  ...{ won: false, floor: 4, bosses: 1, seconds: 605, beaten: 210, revives: 1 },
  quests: [] as RunSummary["quests"],
};

describe("the end screen", () => {
  it("says how far the party came and what everybody did best", () => {
    const awards: [number, number, number][] = [
      [0, 0, 1],
      [3, 6, 0],
    ];
    const screen = endScreen({ ...run, awards });
    expect(screen.title).toContain("down");
    expect(screen.lines).toEqual([
      "Reached floor 4 of 9",
      "Beaten: Old Clapper",
      "Time 10:05",
      "210 fiends beaten, 1 hero helped up",
    ]);
    expect(screen.awards).toEqual([
      { slot: 0, name: "Lifesaver", reason: "helped up 1 teammate" },
      { slot: 3, name: "Good company", reason: "was there" },
    ]);
  });

  it("says what the team lead can do next", () => {
    expect(whatNext(run)).toContain("below the last boss");
    expect(whatNext({ won: false, bosses: 0 })).toBe("Your team lead can start a new run.");
    expect(whatNext({ won: true, bosses: 4 })).toBe("Your team lead can start a new run.");
  });

  it("names the website at the end, to players, unless the lead has switched it off", () => {
    const at = { ended: true, allowed: true, host: false };
    expect(namesWebsite(false, at)).toBe(true);
    expect(namesWebsite(true, { ...at, ended: false })).toBe(true);
    // Lost, and about to try again.
    expect(namesWebsite(false, { ...at, ended: false })).toBe(false);
    for (const won of [true, false]) {
      expect(namesWebsite(won, { ...at, allowed: false })).toBe(false);
      expect(namesWebsite(won, { ...at, host: true })).toBe(false);
    }
  });

  it("counts what was done of the quests that were on", () => {
    const quests: RunSummary["quests"] = [
      [0, 45, 50],
      [1, 2, 3],
    ];
    expect(endScreen({ ...run, awards: [], quests }).lines.slice(-2)).toEqual([
      "Prisoners freed: 45 of 50",
      "Sealed doors: 2 of 3",
    ]);
  });

  it("has one line for all favours of the King's Staff", () => {
    const last = (done: number): string | undefined =>
      endScreen({ ...run, awards: [], quests: [[2, done, 1]] }).lines.at(-1);
    expect([last(0), last(1)]).toEqual(["Favours done: 0 of 1", "Favours done: 1 of 1"]);
  });

  it("says where the card is, if it was signed and the run won", () => {
    const story = (won: boolean, done: number): string =>
      endScreen({ ...run, won, awards: [], quests: [[5, done, 1]] }).story;
    const card = "The card hangs in the lamp store now";
    expect(story(true, 1)).toContain(card);
    expect(story(true, 1).startsWith(STORY.won.text)).toBe(true);
    expect(story(true, 0)).toBe(STORY.won.text);
    expect(story(false, 1)).not.toContain(card);
  });

  it("does not call a run lost that the end of the session stopped", () => {
    const screen = endScreen({ ...run, awards: [[0, 0, 1]] }, true);
    expect(screen.title).toBe("The session has ended");
    expect(screen.story).not.toContain("down");
    expect(screen.awards).toHaveLength(1);
  });

  it("tells a win from a defeat", () => {
    const won = endScreen({ ...run, won: true, awards: [], reward: "Pizza" });
    expect(won.title).toContain("did it");
    expect(won.reward).toBe("Pizza");
    expect(endScreen({ ...run, awards: [], reward: "Pizza" }).reward).toBeUndefined();
  });
});
