import { describe, expect, it } from "vitest";
import { decodeServerMessage, encodeMessage, type LeadState } from "../src/index";

const STATE: LeadState = {
  ...{ level: 5, seconds: 2460, beaten: 214, gold: 340, camp: 42, shop: true },
  bought: [[2, 0, 50]],
  ...{ boss: 0, bossHealth: 0, delay: 30 },
  heroes: [
    [0, 0, 88, 25, 1, 61, 0, 1, 940, 3, 120],
    [2, 1, 0, -1, 0, 8, 1240, 4, 310, 0, 90],
  ],
  names: [[0, "Ada", 3]],
};
const decoded = (change: object) =>
  decodeServerMessage(JSON.stringify({ type: "lead", ...STATE, ...change }));

describe("what the lead is told of the party", () => {
  it("survives the way", () => {
    expect(decodeServerMessage(encodeMessage({ type: "lead", ...STATE }))).toEqual({
      type: "lead",
      ...STATE,
    });
  });

  it("knows the hall below the last one", () => {
    expect(decoded({ level: 13 })).toMatchObject({ level: 13 });
    const resumed = { type: "resumed", floor: 13 };
    expect(decodeServerMessage(JSON.stringify(resumed))).toEqual(resumed);
  });

  it.each([
    { level: 14 },
    { level: -1 },
    { gold: -1 },
    { bossHealth: 101 },
    { delay: -2 },
    { shop: 1 },
    { bought: [[1, 2]] },
    { heroes: [[0, 0, 88]] },
    { heroes: [[0, 9, 88, 25, 1, 61, 0, 1, 940, 3, 120]] },
    { heroes: [[10, 0, 88, 25, 1, 61, 0, 1, 940, 3, 120]] },
    { names: [[0, 5, 3]] },
    { names: [null] },
    { names: undefined },
  ])("is refused where it is malformed: %j", (change) => {
    expect(decoded(change)).toBeUndefined();
  });

  it("is small: ten heroes well into a run take less than a kilobyte", () => {
    const row = STATE.heroes[1]!;
    const heroes = Array.from({ length: 10 }, (_, i): typeof row => [i, ...row.slice(1)] as never);
    expect(encodeMessage({ type: "lead", ...STATE, heroes, names: [] }).length).toBeLessThan(1000);
  });
});
