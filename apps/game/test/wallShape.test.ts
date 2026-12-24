import { generateFloor, parseRoom } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { isDrawn, landmarkCells, wallMask } from "../src/wallShape";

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

  it("are none where something large stands, and do not turn towards it", () => {
    const floor = generateFloor(5, 5);
    const cells = landmarkCells(floor);
    expect(cells.size).toBeGreaterThan(20);
    for (const cell of cells) {
      const [c, r] = [cell % floor.columns, Math.floor(cell / floor.columns)];
      expect(floor.walls[cell]).toBe(true);
      expect(isDrawn(floor, c, r)).toBe(false);
    }
  });

  it("stand behind something large, corners and all", () => {
    for (const level of [2, 5, 8]) {
      for (const seed of [1, 5, 9, 13]) {
        const floor = generateFloor(seed, level);
        const marks = landmarkCells(floor);
        const missing: number[] = [];
        for (const cell of marks) {
          for (const dr of [-1, 0, 1]) {
            for (const dc of [-1, 0, 1]) {
              const [c, r] = [(cell % floor.columns) + dc, Math.floor(cell / floor.columns) + dr];
              const near = r * floor.columns + c;
              if (floor.walls[near] && !marks.has(near) && !isDrawn(floor, c, r))
                missing.push(near);
            }
          }
        }
        expect(missing).toEqual([]);
      }
    }
  });

  it("join behind a cask as they would without it", () => {
    let [casks, corners] = [0, 0];
    for (const seed of [1, 5, 9, 13]) {
      const floor = generateFloor(seed, 2);
      const marks = landmarkCells(floor);
      const bare = {
        ...floor,
        walls: floor.walls.map((wall, i) => wall && !marks.has(i)),
        landmarks: [],
      };
      const doors = new Set(floor.doors.flatMap((d) => d.cells));
      for (const cell of marks) {
        casks++;
        for (const dr of [-1, 0, 1]) {
          for (const dc of [-1, 0, 1]) {
            const [c, r] = [(cell % floor.columns) + dc, Math.floor(cell / floor.columns) + dr];
            if (!isDrawn(floor, c, r)) continue;
            const mask = wallMask(floor, c, r, doors);
            expect(mask).toBe(wallMask(bare, c, r, doors));
            if (mask & 3 && mask & 12) corners++;
          }
        }
      }
    }
    expect(casks).toBeGreaterThan(50);
    expect(corners).toBeGreaterThan(10);
  });
});
