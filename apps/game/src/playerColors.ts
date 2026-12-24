/**
 * Which colour every player has. The server says so in the roster; local play decides here. All
 * drawing asks `colorOf`, so a new choice shows everywhere at once.
 */
import { HOST_SLOT, MAX_PLAYERS, PLAYER_COLORS } from "@couch-crawl/protocol";

/** Of the host's ghost, whom no player can look like. */
const HOST_COLOR = 0xcfe6f5;

const COLOR_NAMES = [
  "orange",
  "sky blue",
  "green",
  "yellow",
  "blue",
  "rust",
  "mauve",
  "white",
  "grey",
  "violet",
  "red",
  "lime",
  "turquoise",
  "pink",
  "brown",
  "lavender",
] as const;

export const colorName = (color: number): string => COLOR_NAMES[color] ?? "";

const chosen = Array.from({ length: MAX_PLAYERS }, (_, slot) => slot);

export function setColors(players: Iterable<{ slot: number; color: number }>): void {
  for (const { slot, color } of players) if (slot !== HOST_SLOT) chosen[slot] = color;
}

/** Local play: the bots keep their colours, but for the one the player took. */
export function setOwnColor(color: number): void {
  for (let slot = 0; slot < MAX_PLAYERS; slot++) chosen[slot] = slot === color ? 0 : slot;
  chosen[0] = color;
}

export const colorIndex = (slot: number): number => chosen[slot] ?? 0;
export const colorOf = (slot: number): number =>
  slot === HOST_SLOT ? HOST_COLOR : (PLAYER_COLORS[colorIndex(slot)] ?? 0xffffff);
export const cssColor = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;
