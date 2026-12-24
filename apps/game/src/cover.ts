/** What covers the game while a floor's pictures are on their way. No DOM. */

/** A floor that is there within this time is not covered at all. */
const PATIENCE_MS = 300;
/** The server goes on: after this the game shows through, with a note that it is still loading. */
const COVER_MS = 8000;

/**
 * `took`: milliseconds since the floor was entered. `stone`: whether its floor and walls are there.
 * Without them there is nothing to be seen and much to run into, so the cover stays.
 */
export function coverFor(took: number, stone: boolean): "none" | "full" | "note" {
  if (took < PATIENCE_MS) return "none";
  return took < COVER_MS || !stone ? "full" : "note";
}
