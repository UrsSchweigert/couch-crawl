import { FINAL_FLOOR, STAIR_GATHER, generateFloor } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { missingLine } from "../src/secretText";
import { gathering, lastStairsSign, lockedSign, stairsSign, stepHeight } from "../src/stairs";

const room = generateFloor(11, 2);
const exit = room.exit!;
const up = room.up!;

describe("the stairs", () => {
  it("lower and raise whoever stands on them, and nobody beside them", () => {
    expect(stepHeight(room, true, exit)).toBeLessThan(-15);
    expect(stepHeight(room, true, { x: exit.x, y: exit.y + 25 })).toBe(0);
    expect(stepHeight(room, true, up)).toBeGreaterThan(15);
    expect(stepHeight(room, true, { x: up.x, y: up.y + 40 })).toBe(0);
  });

  it("carry a figure level over the grate while they are shut", () => {
    expect(stepHeight(room, false, exit)).toBe(0);
  });

  it("have no jump on the way onto them from in front", () => {
    let before = 0;
    for (let y = 40; y > 0; y--) {
      const here = stepHeight(room, true, { x: up.x, y: up.y + y });
      expect(Math.abs(here - before)).toBeLessThan(3);
      before = here;
    }
  });

  it("count who is near and who has clicked", () => {
    const at = { x: exit.x, y: exit.y, health: 100, ready: true };
    const idle = { ...at, ready: false };
    const far = { ...idle, x: exit.x + STAIR_GATHER + 1 };
    expect(gathering(exit, [at, idle, far, { ...far, health: 0 }])).toEqual({
      near: 2,
      party: 3,
      here: 1,
      needed: 2,
    });
  });

  it("say at the last ones that there is no way back", () => {
    const party = { near: 2, party: 4, here: 0, needed: 1 };
    expect(lastStairsSign(false, party, false, "The Hoarfrost Hog")).toContain("beat");
    expect(lastStairsSign(true, party, false)).toMatch(/All go.*no way back/);
    expect(lastStairsSign(true, party, true)).toContain("2 of 4");
    // What it costs is there before anybody clicks, as long as there is something to fetch.
    const sign = lastStairsSign(true, party, false, undefined, missingLine(0b111_000_110));
    expect(sign).toMatch(/no way back\n4 of 9 secrets are.*Lantern King is 2 times as tough/);
    expect(missingLine(0b111_111_110)).toMatch(/^1 of 9 secrets is .* 1.25 times/);
    expect(
      lastStairsSign(true, party, false, undefined, missingLine((1 << (FINAL_FLOOR - 1)) - 1)),
    ).toBe(lastStairsSign(true, party, false));
    expect(lastStairsSign(true, party, false, undefined, "", true)).toMatch(/Casting Hall.*no way/);
    expect(lockedSign(false)).toContain("locked");
    expect(lockedSign(true)).toContain("about to go down");
  });

  it("say what to do", () => {
    const party = { near: 2, party: 4, here: 1, needed: 3 };
    expect(stairsSign("down", false, party, false)).toContain("when the run starts");
    expect(stairsSign("up", true, party, false)).toContain("everyone close: 2 of 4");
    expect(stairsSign("up", true, { ...party, near: 4 }, true)).toContain("everyone is here");
  });
});
