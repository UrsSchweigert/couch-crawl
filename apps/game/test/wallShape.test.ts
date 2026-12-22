import { generateFloor, parseRoom } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { wallMask } from "../src/wallShape";

const NONE = new Set<number>();

describe("wall pieces", () => {
  it("run along the floor, turn corners and stand alone as pillars", () => {
    const room = parseRoom(["#####", "#H..#", "#.#.#", "#...#", "#####"]);
    expect(wallMask(room, 2, 0, NONE)).toBe(1 | 2);
    expect(wallMask(room, 0, 0, NONE)).toBe(1 | 4);
    expect(wallMask(room, 2, 2, NONE)).toBe(0);
  });

  it("do not tie two walls lying side by side", () => {
    const room = parseRoom(["H....", "#####", "#####", "....."]);
    expect(wallMask(room, 2, 1, NONE)).toBe(1 | 2);
  });

  it("reach the doors of a floor", () => {
    const floor = generateFloor(2);
    const cells = new Set(floor.doors.flatMap((d) => d.cells));
    for (const door of floor.doors) {
      const step = door.cells[1]! - door.cells[0]!;
      const before = door.cells[0]! - step;
      const c = before % floor.columns;
      const r = Math.floor(before / floor.columns);
      expect(wallMask(floor, c, r, cells) & (step === 1 ? 1 : 4)).not.toBe(0);
    }
  });
});
