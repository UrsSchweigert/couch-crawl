import { DOUBTS } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { giveBack, lookLines } from "../src/operator/looks";

describe("a session that needs a look", () => {
  it("has words for every reason", () => {
    const look = { away: [20, 35] as [number, number], hit: [3, 4] as [number, number] };
    const lines = lookLines({ ...look, doubts: [...DOUBTS] });
    expect(new Set(lines).size).toBe(DOUBTS.length);
    expect(lines[0]).toContain("between 20 and 35 minutes");
    expect(lines.join("\n")).toContain("3 of 4 people");
    expect(lines.join("\n")).not.toContain("undefined");
    expect(lookLines({ doubts: ["game-failed"], hit: [1, 1] })[0]).toContain("1 of 1 person,");
  });

  it("gives back a paid one, invites again after a trial, and nothing twice", () => {
    const look = { doubts: ["unseen" as const] };
    expect(giveBack({ kind: "play", look })!.outcome).toContain("comes back as credit");
    expect(giveBack({ kind: "trial", look })!.outcome).not.toContain("credit");
    const given = { ...look, given: 1 };
    expect(giveBack({ kind: "play", look: given })!.outcome).toContain("on top of what you gave");
    // With a discount of 100% nothing was paid; with less it comes back as ever.
    const free = { percent: 100, normal: 199, price: 0 };
    for (const seen of [look, given]) {
      expect(giveBack({ kind: "play", look: seen, discount: free })).toEqual({
        label: "Say sorry and invite again",
        outcome: "the team lead gets a mail that invites them to ask for a new session",
      });
    }
    const some = { percent: 20, normal: 199, price: 159.2 };
    expect(giveBack({ kind: "play", look, discount: some })!.outcome).toContain("back as credit");
    const spent = { ...look, spent: true };
    expect(giveBack({ kind: "play", look: spent })).toBeUndefined();
    expect(lookLines(spent).at(-1)).toContain("Money has gone back");
  });
});
