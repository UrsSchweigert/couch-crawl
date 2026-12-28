/** How many pixels the game is drawn with. No Phaser, so it is tested in Node. */
import { TOUCH } from "./touch";

const COMPUTER = { width: 1280, height: 720 };

/**
 * On a phone: less of the room, so that figures and words are larger, and as wide as the phone is
 * held sideways, between 16 by 9 and what a browser with its bars leaves of a long phone.
 */
export function phoneScreen(width: number, height: number): { width: number; height: number } {
  const shape = Math.max(width, height) / Math.max(Math.min(width, height), 1);
  const across = 540 * Math.min(Math.max(shape, 16 / 9), 2.6);
  return { width: 2 * Math.round(across / 2), height: 540 };
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = TOUCH
  ? phoneScreen(window.innerWidth, window.innerHeight)
  : COMPUTER;
export { SCREEN_HEIGHT, SCREEN_WIDTH };
/** The most a phone draws: its pictures have half the detail, and memory and battery are short. */
export const PHONE_MOST = 1.25;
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
