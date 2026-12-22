/**
 * Where the play area goes in the browser window, and what fits around it. No DOM, so it is tested
 * in Node. The room is rendered for 1280 by 720: shown smaller on a dense screen it is sharper.
 */
export const SIZES = ["auto", "small", "large", "fill"] as const;
export type Size = (typeof SIZES)[number];

/** Beside the play area: party and chat, the party alone, or nothing: panels lie over the game. */
export type Around = "both" | "left" | "none";

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Width of the columns beside it. */
  column: number;
  around: Around;
}

/** CSS pixels. */
export const SPACE = 8;
/** The least a column needs, without the space on both of its sides. */
const COLUMN = 216;
const WIDEST_COLUMN = 340;
/** The bars and skills under the play area, with the space around them. */
const BELOW = 140;
const SMALL = 800;
/** Below this width the words in the game get hard to read; panels rather go over it. */
const READABLE = 960;
const RENDERED = 1280;

export const isSize = (value: unknown): value is Size => SIZES.includes(value as Size);

/** The width wished for: "auto" is one rendered pixel for each of the screen, if readable. */
function wished(size: Size, devicePixelRatio: number): number {
  if (size === "small") return SMALL;
  if (size === "auto") return Math.max(READABLE, RENDERED / devicePixelRatio);
  return Infinity;
}

export function frameIn(
  windowWidth: number,
  windowHeight: number,
  devicePixelRatio: number,
  size: Size,
): Frame {
  const wish = wished(size, devicePixelRatio);
  if (size !== "fill") {
    const side = COLUMN + 2 * SPACE;
    for (const around of ["both", "left"] as const) {
      const sides = around === "both" ? 2 : 1;
      // Without a column on the right there is still a little space.
      const beside = sides * side + (sides === 1 ? SPACE : 0);
      const most = Math.min(windowWidth - beside, ((windowHeight - SPACE - BELOW) * 16) / 9, wish);
      // Steps of 16 by 9 keep both sides whole.
      const width = Math.floor(most / 16) * 16;
      if (width < Math.min(wish, READABLE)) continue;
      const height = (width / 16) * 9;
      const spare = Math.floor((windowWidth - width - beside) / 2);
      return {
        x: spare + side,
        y: Math.max(Math.floor((windowHeight - height - BELOW) / 2), SPACE),
        width,
        height,
        column: around === "both" ? Math.min(COLUMN + spare, WIDEST_COLUMN) : COLUMN,
        around,
      };
    }
  }
  const width = Math.floor(Math.min(windowWidth, (windowHeight * 16) / 9));
  const height = Math.floor((width * 9) / 16);
  return {
    x: Math.floor((windowWidth - width) / 2),
    y: Math.floor((windowHeight - height) / 2),
    width,
    height,
    column: COLUMN,
    around: "none",
  };
}
