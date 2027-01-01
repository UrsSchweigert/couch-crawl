import type { RunSummary } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { STORY } from "../src/storyText";
import {
  endScreen,
  fellBelow,
  retryWords,
  namesWebsite,
  offerScreen,
  whatNext,
  type Vote,
} from "../src/summary";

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
    expect(whatNext({ won: false, floor: 1, bosses: 0 })).toBe(
      "Your team lead can start a new run.",
    );
    expect(whatNext({ won: true, floor: 10, bosses: 4 })).toBe(
      "Your team lead can start a new run.",
    );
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

describe("the offer below the King", () => {
  const vote: Vote = {
    ...{ yes: ["Ada", "Bo", "Cleo", "Dan"], needed: 4, voters: 6, own: 1, seconds: 65 },
    ...{ left: 105 * 60 + 20, paused: false, host: false },
  };

  it("says what it is, how long it takes and how much of the session is left", () => {
    const { title, text, time } = offerScreen(vote);
    expect(title).toBe("One more shift?");
    expect(text).toBe(
      "Two floors through the Old Foundry, then all four of them at once in the Casting Hall. Very hard: almost nobody beats it. About 50 minutes.",
    );
    expect(time).toBe("Your session still runs for 1 h 45 min.");
    expect(offerScreen({ ...vote, left: 3 * 3600 }).time).toBe("Your session still runs for 3 h.");
    expect(offerScreen({ ...vote, left: undefined }).time).toBe("");
  });

  it("names who wants to and says how many it takes, but never who does not", () => {
    const count = (yes: string[]): string => offerScreen({ ...vote, yes }).count;
    expect(count([])).toBe("Who wants to go down? 0 of 6, 4 needed.");
    expect(count(["Ada"])).toBe("Who wants to go down? Ada wants to: 1 of 6, 4 needed.");
    expect(count(["Ada", "Bo", "Cleo"])).toBe(
      "Who wants to go down? Ada, Bo and Cleo want to: 3 of 6, 4 needed.",
    );
  });

  it("has two buttons with the own word marked, which wait in a pause", () => {
    expect(offerScreen(vote)).toMatchObject({
      clock: "The vote ends in 1:05.",
      ways: [
        { yes: true, words: "Go down", chosen: true, able: true },
        { yes: false, words: "Not today", chosen: false, able: true },
      ],
    });
    const paused = offerScreen({ ...vote, own: -1, paused: true });
    expect(paused.clock).toBe("Paused by the team lead: the vote waits.");
    expect(paused.ways.map(({ chosen, able }) => [chosen, able])).toEqual([
      [false, false],
      [false, false],
    ]);
    // The host sees how it stands.
    expect(offerScreen({ ...vote, host: true })).toMatchObject({
      ...{ ways: [], count: expect.stringContaining("4 of 6, 4 needed") },
    });
  });

  it("is one press and no clock where one plays alone", () => {
    expect(offerScreen()).toMatchObject({ time: "", count: "", clock: "" });
    expect(offerScreen().ways).toEqual([
      { yes: true, words: "Go down", able: true },
      { yes: false, words: "End here", able: true },
    ]);
  });
});

describe("the end screen of the Casting Hall", () => {
  const below = { ...run, won: true, floor: 13, bosses: 4, awards: [] };

  it("keeps the win for who has fallen there, and says what can come next", () => {
    const screen = endScreen(below);
    expect(screen.title).toBe("You fell in the Casting Hall. Your win stands.");
    expect(screen.story).toBe(STORY.handsWiped.text);
    expect(screen.lines[0]).toBe(
      "All 9 floors and the Lantern King in one run, then down to the Casting Hall",
    );
    expect(fellBelow(below)).toBe(true);
    expect(whatNext(below)).toBe(
      "Your team lead can restart from the Casting Hall, or start a new run.",
    );
  });

  it("knows who fell on the way there", () => {
    const foundry = { ...below, floor: 12 };
    const screen = endScreen(foundry);
    expect(screen.title).toBe("You fell in the Old Foundry. Your win stands.");
    expect(screen.story).toBe(STORY.foundryWiped.text);
    expect(screen.lines[0]).toBe(
      "All 9 floors and the Lantern King in one run, then down to floor 12",
    );
    expect(fellBelow(foundry)).toBe(true);
    expect(whatNext(foundry)).toBe(
      "Your team lead can restart from the Old Foundry, or start a new run.",
    );
    expect([11, 12, 13].map(retryWords)).toEqual([
      "Restart from floor 11",
      "Restart from floor 12",
      "Restart from the Casting Hall",
    ]);
  });

  it("is another one for all four beaten, and that of the King stays what it was", () => {
    const screen = endScreen({ ...below, bosses: 5 });
    expect(screen.title).toBe("All Hands: beaten");
    expect(screen.story).toBe(STORY.hands.text);
    expect(screen.lines[0]).toMatch(/, then all four bosses at once$/);
    expect(whatNext({ ...below, bosses: 5 })).toBe("Your team lead can start a new run.");
    expect(fellBelow({ ...below, bosses: 5 })).toBe(false);
    const king = endScreen({ ...below, floor: 10 });
    expect(king.title).toBe("You did it: the dungeon is yours");
    expect(king.lines[0]).toBe("All 9 floors and the Lantern King in one run");
  });
});
