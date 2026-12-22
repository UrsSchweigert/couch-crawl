import { HERO_RADIUS, generateFloor, isSolidAt } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import atlas from "../public/assets/atlas/atlas.json";
import surface from "../public/assets/atlas/surface.json";
import { fires, wallFrame } from "../src/decor";
import { isTree, meadowFrame, surfaceDecorations } from "../src/surface";
import { isDrawn } from "../src/wallShape";

const SEEDS = [1, 2, 7, 4000000000];

describe("floor 0", () => {
  it("only uses pictures that are on its page or in the room's", () => {
    const names = new Set(["cast", "stairsDown", "stairsShut", "stairsUp", "stairsArch"]);
    for (const seed of SEEDS) {
      const room = generateFloor(seed, 0);
      for (const thing of surfaceDecorations(room)) names.add(thing.frame);
      for (let r = -20; r < room.rows; r++) {
        for (let c = -20; c < room.columns; c++) {
          names.add(meadowFrame(c, r));
          if (isDrawn(room, c, r)) names.add(wallFrame(room, c, r, new Set()));
        }
      }
    }
    const frames = { ...atlas.frames, ...surface.frames };
    expect([...names].filter((name) => !(name in frames))).toEqual([]);
  });

  it("lies in daylight, the same for everybody", () => {
    expect(fires(generateFloor(3, 0))).toEqual([]);
    expect(surfaceDecorations(generateFloor(3, 0))).toEqual(
      surfaceDecorations(generateFloor(3, 0)),
    );
  });

  it("has nothing standing in a hero's way, and no tree that hides the yard", () => {
    for (const seed of SEEDS) {
      const room = generateFloor(seed, 0);
      const standing = surfaceDecorations(room).filter((d) => !d.flat);
      expect(standing.length).toBeGreaterThan(50);
      for (const { x, y, frame } of standing) {
        const inside = x > 0 && y > 0 && x < room.width && y < room.height;
        if (inside) {
          const near = [-1, 1].some(
            (side) =>
              isSolidAt(room, x + side * HERO_RADIUS, y) ||
              isSolidAt(room, x, y + side * HERO_RADIUS),
          );
          expect(near, frame).toBe(true);
          expect(isTree(frame)).toBe(false);
        }
        const nearer = Math.max(x - room.width, y - room.height);
        if (isTree(frame)) expect(nearer < 0 || nearer > 200).toBe(true);
      }
    }
  });
});
