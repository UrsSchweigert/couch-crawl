/**
 * The isometric view: how world positions become screen pixels, and back. The simulation
 * stays flat; only drawing and controls know about the projection. No Phaser, so it is
 * tested in Node.
 */
import { FIRST_ROOM, type HeroInput } from "@couch-crawl/sim";

export interface Point {
  x: number;
  y: number;
}

/** Screen pixels per world unit along the screen's horizontal. */
export const VIEW_SCALE = 2;

export function toScreen(x: number, y: number): Point {
  return { x: (x - y) * VIEW_SCALE, y: ((x + y) / 2) * VIEW_SCALE };
}

export function toWorld(x: number, y: number): Point {
  const a = x / VIEW_SCALE;
  const b = y / VIEW_SCALE;
  return { x: b + a / 2, y: b - a / 2 };
}

/**
 * Turns a direction on the screen into the world direction that looks like it, keeping its
 * length. Pressing "up" must move the hero up the screen.
 */
export function screenDirToWorld(x: number, y: number): Point {
  const world = toWorld(x, y);
  const length = Math.hypot(world.x, world.y);
  if (length === 0) return { x: 0, y: 0 };
  const scale = Math.hypot(x, y) / length;
  return { x: world.x * scale, y: world.y * scale };
}

const ROOM = { width: FIRST_ROOM.width, height: FIRST_ROOM.height };

/** The room's corners on screen: top, right, bottom, left. */
export function roomCorners(room: { width: number; height: number } = ROOM): Point[] {
  return [
    toScreen(0, 0),
    toScreen(room.width, 0),
    toScreen(room.width, room.height),
    toScreen(0, room.height),
  ];
}

/** Where a world position lands on a minimap of the given width, from its top left. */
export function minimapPoint(x: number, y: number, width: number): Point {
  const [top, right, , left] = roomCorners() as [Point, Point, Point, Point];
  const point = toScreen(x, y);
  const scale = width / (right.x - left.x);
  return { x: (point.x - left.x) * scale, y: (point.y - top.y) * scale };
}

/** Controls as sampled on screen (stick and aim) turned into world directions. */
export function inputToWorld(input: HeroInput): HeroInput {
  const stick = screenDirToWorld(input.stickX, input.stickY);
  const world: HeroInput = { stickX: stick.x, stickY: stick.y, buttons: input.buttons };
  if (input.aimX !== undefined && input.aimY !== undefined) {
    const aim = screenDirToWorld(input.aimX, input.aimY);
    world.aimX = aim.x;
    world.aimY = aim.y;
  }
  return world;
}
