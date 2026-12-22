import { describe, expect, it } from "vitest";
import { generateFloor } from "@couch-crawl/sim";

const ROOM = generateFloor(1);
import {
  roomCorners,
  inputToWorld,
  minimapPoint,
  nearest,
  screenDirToWorld,
  toScreen,
  toWorld,
} from "../src/view";

describe("isometric view", () => {
  it("round-trips between world and screen", () => {
    const screen = toScreen(120, 45);
    const world = toWorld(screen.x, screen.y);
    expect(world.x).toBeCloseTo(120);
    expect(world.y).toBeCloseTo(45);
  });

  it("moves up the screen when up is pressed, at the same stick length", () => {
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [-0.6, 0.8],
    ] as const) {
      const dir = screenDirToWorld(dx, dy);
      expect(Math.hypot(dir.x, dir.y)).toBeCloseTo(1);
      const seen = toScreen(dir.x, dir.y);
      expect(Math.atan2(seen.y, seen.x)).toBeCloseTo(Math.atan2(dy, dx));
    }
    expect(screenDirToWorld(0, 0)).toEqual({ x: 0, y: 0 });
  });

  it("converts both the stick and the mouse aim, and adds no aim", () => {
    const keys = inputToWorld({ stickX: 0, stickY: -1, buttons: 5 });
    expect(keys.stickX).toBeCloseTo(-Math.SQRT1_2);
    expect(keys.stickY).toBeCloseTo(-Math.SQRT1_2);
    expect(keys.buttons).toBe(5);
    expect(keys.aimX).toBeUndefined();
    const mouse = inputToWorld({ stickX: 0, stickY: 0, buttons: 0, aimX: 100, aimY: 0 });
    const seen = toScreen(mouse.aimX!, mouse.aimY!);
    expect(seen.x).toBeGreaterThan(0);
    expect(seen.y).toBeCloseTo(0);
  });

  it("picks the nearest few places, for the lights that elites carry", () => {
    const places = [900, 100, 500, 300].map((x) => ({ x, y: 0 }));
    expect(nearest(places, { x: 0, y: 0 }, 3).map((p) => p.x)).toEqual([100, 300, 500]);
    expect(nearest(places, undefined, 1)).toEqual([places[0]]);
    expect(nearest([], { x: 0, y: 0 }, 3)).toEqual([]);
  });

  it("keeps the whole room inside the minimap", () => {
    const width = 180;
    const points = [
      [0, 0],
      [ROOM.width, 0],
      [ROOM.width, ROOM.height],
      [0, ROOM.height],
    ].map(([x, y]) => minimapPoint(x!, y!, width, ROOM));
    expect(Math.min(...points.map((p) => p.x))).toBeCloseTo(0);
    expect(Math.max(...points.map((p) => p.x))).toBeCloseTo(width);
    expect(Math.min(...points.map((p) => p.y))).toBeCloseTo(0);
    expect(Math.max(...points.map((p) => p.y))).toBeCloseTo(width / 2);
    expect(roomCorners(ROOM)).toHaveLength(4);
  });
});
