/** How many pixels the game is drawn with. No Phaser, so it is tested in Node. */
import { TOUCH } from "./touch";

const COMPUTER = { width: 1280, height: 720 };

/** The shorter side of a tablet is at least this long, in CSS pixels; playphone.css has the same. */
const TABLET = 600;

/**
 * On a phone: less of the room, so that figures and words are larger, and as wide as the phone is
 * held sideways, between 16 by 9 and what a browser with its bars leaves of a long phone. A tablet has
 * space for more of the room, and is less wide.
 */
export function phoneScreen(width: number, height: number): { width: number; height: number } {
  const [long, short] = [Math.max(width, height), Math.max(Math.min(width, height), 1)];
  const [high, least] = short >= TABLET ? [700, 4 / 3] : [540, 16 / 9];
  const across = high * Math.min(Math.max(long / short, least), 2.6);
  return { width: 2 * Math.round(across / 2), height: high };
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
