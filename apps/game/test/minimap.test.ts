import { EXPLORE_CELL, exploreCell, exploreColumns, generateFloor, wayUp } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { openCells, stairsSeen } from "../src/minimap";

describe("minimap ground", () => {
  it("draws every open cell of the floor in exactly one square", () => {
    const room = generateFloor(3);
    const squares = exploreColumns(room) * Math.ceil(room.height / EXPLORE_CELL);
    let drawn = 0;
    for (let square = 0; square < squares; square++) {
      for (const at of openCells(room, square)) {
        expect(exploreCell(room, at.x, at.y)).toBe(square);
        drawn++;
      }
    }
    expect(drawn).toBe(room.walls.filter((wall) => !wall).length);
  });
});

describe("the stairs on the map", () => {
  const room = generateFloor(3);
  const square = ({ x, y }: { x: number; y: number }): number => exploreCell(room, x, y);

  it("show once somebody has been there, and those down also when they are given away", () => {
    expect(stairsSeen(room, new Set(), false)).toEqual([]);
    expect(stairsSeen(room, new Set(), true).map(({ way }) => way)).toEqual([1]);
    const seen = new Set([square(room.exit!), square(wayUp(room)!)]);
    expect(stairsSeen(room, seen, false).map(({ way }) => way)).toEqual([1, -1]);
  });
});
