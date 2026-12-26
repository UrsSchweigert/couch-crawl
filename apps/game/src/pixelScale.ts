/** How many pixels the game is drawn with. No Phaser, so it is tested in Node. */
export const SCREEN_WIDTH = 1280;
export const SCREEN_HEIGHT = 720;
/** More costs frame time and shows little: the pictures have no finer detail. */
const MOST = 2;

/**
 * How wide the game is shown in a room of this size, in CSS pixels. Worked out from the room and not
 * asked of Phaser: its answer depends by a hair on the number of pixels drawn, so the two would chase
 * each other without end.
 */
export function shownWidth(roomWidth: number, roomHeight: number): number {
  return Math.min(roomWidth, (roomHeight * SCREEN_WIDTH) / SCREEN_HEIGHT);
}

/** Pixels to draw per layout unit. Never below 1: a small window shrinks the full picture. */
export function pixelScale(shownWidth: number, devicePixelRatio: number, sharp: boolean): number {
  if (!sharp) return 1;
  return Math.min(Math.max((shownWidth * devicePixelRatio) / SCREEN_WIDTH, 1), MOST);
}
