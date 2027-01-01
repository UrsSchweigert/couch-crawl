import {
  EXPLORE_CELL,
  blocksSight,
  exploreColumns,
  generateFloor,
  isSolidAt,
  type Room,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { fires } from "../src/decor";
import { openCells } from "../src/minimap";
import { meltCells, slagLights, slagPieces } from "../src/slag";

const FLOORS = [11, 12].flatMap((level) => [7, 15, 99].map((seed) => generateFloor(seed, level)));
const cellOf = (room: Room, x: number, y: number): number =>
  Math.floor(y / room.tile) * room.columns + Math.floor(x / room.tile);

describe("the slag of the Old Foundry", () => {
  it("is drawn on every cell that stops feet and not eyes, and under the plates", () => {
    for (const room of FLOORS) {
      const drawn = slagPieces(room).filter(({ layer }) => layer === "melt");
      const cells = drawn.map(({ x, y }) => cellOf(room, x, y));
      expect(new Set(cells).size).toBe(cells.length);
      expect(new Set(cells)).toEqual(meltCells(room));
      expect(cells.length).toBeGreaterThan(20);
      const open = drawn.filter(({ x, y }) => !isSolidAt(room, x, y));
      // Two cells of each plate, and nothing else, can be walked on.
      expect(open).toHaveLength(2 * room.bridges!.length);
      expect(drawn.filter(({ x, y }) => blocksSight(room, x, y))).toEqual([]);
    }
  });

  it("has a kerb at each edge and a post at each corner, none twice", () => {
    for (const room of FLOORS) {
      const pieces = slagPieces(room).filter(({ layer }) => layer === "kerb" || layer === "post");
      const places = pieces.map(({ x, y }) => `${x} ${y}`);
      expect(new Set(places).size).toBe(places.length);
      // Every ring of kerbs turns at least four times.
      expect(pieces.filter(({ layer }) => layer === "post").length).toBeGreaterThanOrEqual(4);
    }
  });

  it("lights the floor itself: there are no torches, and no wall is dark for want of one", () => {
    for (const room of FLOORS) {
      expect(fires(room).filter(({ kind }) => kind === "torch")).toEqual([]);
      const lights = slagLights(room, []);
      expect(lights.length).toBeGreaterThan(3);
      const melt = meltCells(room);
      for (const { x, y } of lights) expect(melt.has(cellOf(room, x, y))).toBe(true);
    }
  });

  it("is on the map, in a colour of its own", () => {
    for (const room of FLOORS) {
      const squares = Array.from(
        { length: exploreColumns(room) * Math.ceil(room.height / EXPLORE_CELL) },
        (_, i) => i,
      );
      const molten = squares.flatMap((square) => openCells(room, square, true));
      expect(molten).toHaveLength([...room.slag!].filter(Boolean).length);
    }
  });

  it("is on no floor above", () => {
    for (const level of [1, 4, 7, 9, 10]) expect(meltCells(generateFloor(7, level)).size).toBe(0);
  });
});
