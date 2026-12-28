/**
 * Where the play area goes in the browser window, and what fits around it. No DOM, so it is tested
 * in Node. The room is rendered for 1280 by 720: shown smaller on a dense screen it is sharper.
 */
export const SIZES = ["auto", "small", "large", "fill"] as const;
export type Size = (typeof SIZES)[number];

/**
 * Around the play area: the party above it and the chat beside it ("both"), the party alone ("top"),
 * or nothing: then the panels lie over the game.
 */
export type Around = "both" | "top" | "none";

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Width of the chat's column, to the right. */
  column: number;
  around: Around;
  /** A low window: slimmer cards above, and the bars beside the skills below. */
  low: boolean;
}

/** CSS pixels. */
export const SPACE = 8;
/**
 * What goes above and below the play area, with the space around it: the party's two rows, and the
 * bars and skills. game.css has the same heights.
 */
export const ROOMY = { above: 100, below: 152 };
export const SLIM = { above: 74, below: 74 };
/** Windows less high than this, as on most laptops, get the slim rows. */
const LOW = 760;
/** The least the chat's column needs, and the most it takes. */
const COLUMN = 280;
const WIDEST_COLUMN = 380;
const SMALL = 800;
/**
 * Below this width the words in the game get hard to read; panels rather go over it. In a low
 * window it may be a step smaller, so that a browser with a row of bookmarks still has the frame.
 */
const READABLE = 800;
const READABLE_LOW = 768;
/**
 * "Auto" does not shrink below this to show one rendered pixel for each of the screen, and the
 * party alone is above only a game at least this wide.
 */
const SHARP_LEAST = 960;
const RENDERED = 1280;

export const isSize = (value: unknown): value is Size => SIZES.includes(value as Size);

/** The width wished for: "auto" is one rendered pixel for each of the screen, if readable. */
function wished(size: Size, devicePixelRatio: number): number {
  if (size === "small") return SMALL;
  if (size === "auto") return Math.max(SHARP_LEAST, RENDERED / devicePixelRatio);
  return Infinity;
}

export function frameIn(
  windowWidth: number,
  windowHeight: number,
  devicePixelRatio: number,
  size: Size,
): Frame {
  const wish = wished(size, devicePixelRatio);
  const low = windowHeight < LOW;
  const { above, below } = low ? SLIM : ROOMY;
  if (size !== "fill") {
    // With the party alone the buttons go below, for which the slim row has no room.
    for (const around of low ? (["both"] as const) : (["both", "top"] as const)) {
      // What the chat takes beside the play area, with the space between them.
      const chat = around === "both" ? COLUMN + SPACE : 0;
      const tallest = windowHeight - above - SPACE - below;
      const most = Math.min(windowWidth - 2 * SPACE - chat, (tallest * 16) / 9, wish);
      // Steps of 16 by 9 keep both sides whole.
      const width = Math.floor(most / 16) * 16;
      // With the party alone the buttons stay below, beside the skills, which needs a wide game.
      const least = Math.min(wish, low ? READABLE_LOW : READABLE);
      if (width < (around === "top" ? SHARP_LEAST : least)) continue;
      const height = (width / 16) * 9;
      const column =
        around === "both" ? Math.min(windowWidth - width - 3 * SPACE, WIDEST_COLUMN) : COLUMN;
      const together = width + (around === "both" ? column + SPACE : 0);
      return {
        x: Math.floor((windowWidth - together) / 2),
        y: above + Math.max(Math.floor((windowHeight - above - height - below) / 2), 0),
        width,
        height,
        column,
        around,
        low,
      };
    }
  }
  return fillWith(windowWidth, windowHeight, 16 / 9);
}

/** The whole window, or as much of it as this shape (width by height) allows; the panels lie on it. */
export function fillWith(windowWidth: number, windowHeight: number, shape: number): Frame {
  const width = Math.floor(Math.min(windowWidth, windowHeight * shape));
  const height = Math.floor(width / shape);
  return {
    x: Math.floor((windowWidth - width) / 2),
    y: Math.floor((windowHeight - height) / 2),
    width,
    height,
    column: COLUMN,
    around: "none",
    low: false,
  };
}
