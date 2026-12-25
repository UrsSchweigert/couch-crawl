/** The words about floor secrets. */
import {
  BOSSES,
  FINAL_FLOOR,
  bossOf,
  foundCount,
  toughness,
  type Point,
  type SecretKind,
} from "@couch-crawl/sim";

export const SECRET_LINES: Record<SecretKind, string> = {
  wall: "This wall sounds hollow. Lean on it",
  stones: "Step on the stones: one dot first",
  lamps: "Light all three lamps before the first goes out",
  barrels: "Break the three barrels with a sign in violet slime",
};
/** So close to a part of it the line shows. */
const LINE_RANGE = 120;
/** How long the news stay: on arriving, and on finding one. */
export const ARRIVAL_MS = 4000;
export const FOUND_MS = 3000;

export const CHEST_LINE = "The wall has fallen in: go to the chest";

export const ARRIVAL_LINE = "Something is hidden on this floor";
export const MAP_LINE = "The ? on the map marks what is hidden here";
export const FOUND_LINE = "Secret found! The bosses grow weaker.";

/** What has been found, and how tough the boss of this place and the last one are for it. */
export function countLine(found: number, level: number, beaten: number): string {
  const count = `Secrets found: ${foundCount(found)} of ${FINAL_FLOOR - 1}`;
  if (level < 1) return count;
  const king = `King x${toughness(found, 13)}`;
  if (level >= FINAL_FLOOR) return `${count} · ${king}`;
  if (beaten >= bossOf(level)) return `${count} · ${king}`;
  const boss = 9 + bossOf(level);
  return `${count} · ${BOSSES[boss]!.name} x${toughness(found, boss)} · ${king}`;
}

/** What the secrets not found will cost in the last hall; nothing if all are found. */
export function missingLine(found: number): string {
  const all = FINAL_FLOOR - 1;
  const missing = all - foundCount(found);
  if (missing === 0) return "";
  const secrets = missing === 1 ? `1 of ${all} secrets is` : `${missing} of ${all} secrets are`;
  return `${secrets} still missing: ${BOSSES[13]!.name} is ${toughness(found, 13)} times as tough`;
}

/** What to say at the top of the screen, and until when something else is said. */
export class SecretNews {
  private level: number | undefined;
  private found: number | undefined;
  private text = "";
  private until = 0;
  private hinted = false;
  private run: number | undefined;

  line(
    level: number,
    found: number,
    beaten: number,
    hidden: boolean,
    now: number,
    hint: boolean,
    run = 0,
  ): string {
    // Another run, also an earlier one taken up again: what it has found is not found now.
    if (run !== this.run) [this.run, this.level, this.found] = [run, undefined, undefined];
    if (this.found !== undefined && foundCount(found) > foundCount(this.found)) {
      [this.text, this.until] = [FOUND_LINE, now + FOUND_MS];
    } else if (level !== this.level) {
      [this.text, this.until] = [hidden ? ARRIVAL_LINE : "", now + ARRIVAL_MS];
      this.hinted = false;
    }
    if (hint && hidden && !this.hinted) {
      this.hinted = true;
      [this.text, this.until] = [MAP_LINE, now + ARRIVAL_MS];
    }
    [this.level, this.found] = [level, found];
    const news = now < this.until ? this.text : "";
    // On the surface nothing is known of secrets yet.
    return news || (level > 0 ? countLine(found, level, beaten) : "");
  }
}

/** The line about the part of a secret that the own hero is near. */
export function secretLine(
  kind: SecretKind,
  parts: readonly Point[],
  own: Point,
): { text: string; at: Point } | undefined {
  const at = parts.find((p) => Math.hypot(p.x - own.x, p.y - own.y) <= LINE_RANGE);
  return at && { text: SECRET_LINES[kind], at };
}
