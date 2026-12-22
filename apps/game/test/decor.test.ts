import { DOOR_REACH, HERO_RADIUS, generateFloor, isSolidAt } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import atlas from "../public/assets/atlas/atlas.json";
import { decorations, fires, floorFrame, floorShade, wallFrame } from "../src/decor";
import { isDrawn } from "../src/wallShape";

const SEEDS = [1, 2, 3, 7, 42, 4000000000];

describe("decoration", () => {
  it("is the same for everybody on a floor, and differs between floors", () => {
    const one = decorations(generateFloor(7), fires(generateFloor(7)));
    expect(decorations(generateFloor(7), fires(generateFloor(7)))).toEqual(one);
    expect(decorations(generateFloor(8), fires(generateFloor(8)))).not.toEqual(one);
  });

  it("only uses pictures that are in the atlas", () => {
    const names = new Set<string>();
    for (const seed of SEEDS) {
      const room = generateFloor(seed);
      const doorCells = new Set(room.doors.flatMap((d) => d.cells));
      const lights = fires(room);
      for (const light of lights) names.add(light.kind + (light.axis ?? ""));
      for (const thing of decorations(room, lights)) names.add(thing.frame);
      for (let r = 0; r < room.rows; r++) {
        for (let c = 0; c < room.columns; c++) {
          names.add(floorFrame(c, r));
          if (isDrawn(room, c, r)) names.add(wallFrame(room, c, r, doorCells));
        }
      }
    }
    expect([...names].filter((name) => !(name in atlas.frames))).toEqual([]);
  });

  it("stands where no hero can walk through it, and never in a doorway", () => {
    for (const seed of SEEDS) {
      const room = generateFloor(seed);
      const standing = decorations(room, fires(room)).filter((d) => !d.flat);
      expect(standing.length).toBeGreaterThan(10);
      for (const { x, y, cell } of standing) {
        if (cell !== undefined) {
          expect(room.walls[cell]).toBe(true);
          continue;
        }
        // Closer to a wall than a hero's middle can get.
        const near = [-1, 1].some(
          (side) =>
            isSolidAt(room, x + side * HERO_RADIUS, y) ||
            isSolidAt(room, x, y + side * HERO_RADIUS),
        );
        expect(near).toBe(true);
        const doorway = Math.min(...room.doors.map((d) => Math.hypot(d.x - x, d.y - y)));
        expect(doorway).toBeGreaterThan(DOOR_REACH / 2);
      }
    }
  });

  it("lights every floor, with torches on walls and fires apart from each other", () => {
    for (const seed of SEEDS) {
      const room = generateFloor(seed);
      const lights = fires(room);
      expect(lights.some((l) => l.kind === "brazier")).toBe(true);
      expect(lights.some((l) => l.kind === "torch")).toBe(true);
      const gaps = lights.flatMap((a, i) =>
        lights.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
      );
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(room.tile * 7.5);
    }
  });

  it("changes the floor's brightness gently from tile to tile", () => {
    const room = generateFloor(5);
    for (let r = 0; r < 20; r++) {
      for (let c = 0; c < 20; c++) {
        const here = floorShade(room, c, r);
        expect(here).toBeGreaterThanOrEqual(0.72);
        expect(here).toBeLessThanOrEqual(1);
        expect(Math.abs(here - floorShade(room, c + 1, r))).toBeLessThan(0.16);
      }
    }
  });
});
