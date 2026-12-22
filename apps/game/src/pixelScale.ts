/** How many pixels the game is drawn with. No Phaser, so it is tested in Node. */
export const SCREEN_WIDTH = 1280;
export const SCREEN_HEIGHT = 720;
/** More costs frame time and shows little: the pictures have no finer detail. */
const MOST = 2;

/** Pixels to draw per layout unit. Never below 1: a small window shrinks the full picture. */
export function pixelScale(shownWidth: number, devicePixelRatio: number, sharp: boolean): number {
  if (!sharp) return 1;
  return Math.min(Math.max((shownWidth * devicePixelRatio) / SCREEN_WIDTH, 1), MOST);
}
