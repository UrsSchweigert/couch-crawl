/** The words about floor secrets. */
import { FINAL_FLOOR, foundCount, type Point, type SecretKind } from "@couch-crawl/sim";

export const SECRET_LINES: Record<SecretKind, string> = {
  stones: "Step on the stones: one dot first",
  lamps: "Light all three lamps before the first goes out",
  barrels: "Break the three barrels marked with chalk",
};
/** So close to a part of it the line shows. */
const LINE_RANGE = 120;
/** How long the news stay: on arriving, and on finding one. */
export const ARRIVAL_MS = 4000;
export const FOUND_MS = 3000;

export const ARRIVAL_LINE = "Something is hidden on this floor";

export const countLine = (found: number): string =>
  `Secrets found: ${foundCount(found)} of ${FINAL_FLOOR - 1}`;

/** What to say at the top of the screen, and until when something else is said. */
export class SecretNews {
  private level: number | undefined;
  private found: number | undefined;
  private text = "";
  private until = 0;

  line(level: number, found: number, hidden: boolean, now: number): string {
    if (this.found !== undefined && foundCount(found) > foundCount(this.found)) {
      [this.text, this.until] = ["Secret found!", now + FOUND_MS];
    } else if (level !== this.level) {
      [this.text, this.until] = [hidden ? ARRIVAL_LINE : "", now + ARRIVAL_MS];
    }
    [this.level, this.found] = [level, found];
    const news = now < this.until ? this.text : "";
    return news || (found ? countLine(found) : "");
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
