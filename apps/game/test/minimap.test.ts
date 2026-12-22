import { EXPLORE_CELL, exploreCell, exploreColumns, generateFloor } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { openCells } from "../src/minimap";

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
