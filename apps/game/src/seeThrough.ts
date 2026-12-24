/** Which walls and doors stand between the viewer and the own hero. No Phaser. */
import type { Point } from "@couch-crawl/sim";

/** Half the width of the hero's figure, measured like `aside` below. */
const FIGURE = 13;
/** Half the width of one wall piece. */
export const WALL_HALF = 14;
/** Half the width of a door leaf two cells wide. */
export const DOOR_HALF = 22;
/** Closer than this the piece stands beside the hero's feet, not in front of them. */
const NEAREST = 14;
/** A wall's sprite is about this high; further down the screen it no longer reaches the hero. */
const FURTHEST = 95;

/**
 * Whether the sprite of an upright piece covers the hero's. World units: `nearer` is the
 * distance down the screen in pixels, `aside` is half the distance across it. `tall`: how far up
 * the screen it reaches, if it is not a wall.
 */
export function hidesHero(piece: Point, half: number, hero: Point, tall = FURTHEST): boolean {
  const nearer = piece.x + piece.y - hero.x - hero.y;
  const aside = Math.abs(piece.x - piece.y - (hero.x - hero.y));
  return nearer > NEAREST && nearer < tall && aside < FIGURE + half;
}
