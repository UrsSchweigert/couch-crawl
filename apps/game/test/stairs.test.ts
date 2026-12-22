import { STAIR_RADIUS, generateFloor } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { gathering, stairsSign, stepHeight } from "../src/stairs";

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

  it("carry a figure level over the grate while they are barred", () => {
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

  it("count who has clicked: more than half of those standing", () => {
    const at = { x: exit.x, y: exit.y, health: 100, ready: true };
    const idle = { ...at, ready: false };
    const gone = { ...at, x: exit.x + STAIR_RADIUS + 1 };
    expect(gathering(exit, [at, idle, gone, { ...at, health: 0 }])).toEqual({ here: 1, needed: 2 });
    expect(gathering(exit, [at, at, idle, idle])).toEqual({ here: 2, needed: 3 });
  });

  it("say what to do", () => {
    const party = { here: 1, needed: 3 };
    expect(stairsSign("down", false, party, false)).toContain("barred");
    expect(stairsSign("up", true, party, false)).toContain("click");
    expect(stairsSign("up", true, party, true)).toContain("you are in, waiting (1 of 3)");
  });
});
