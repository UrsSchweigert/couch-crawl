/** The words about floor secrets; in German: german/secrets.ts. */
import type { SecretRing } from "@couch-crawl/protocol";
import {
  BOSSES,
  EnemyType,
  FINAL_FLOOR,
  bossOf,
  foundCount,
  secretsOf,
  toughness,
  type Point,
  type SecretKind,
} from "@couch-crawl/sim";
import { SECRET_WORDS_DE } from "./german/secrets";
import { bareName, decimal, fill, inLanguage, namedBoss } from "./language";

export const SECRET_WORDS = {
  kinds: {
    wall: "This wall sounds hollow. Lean on it",
    stones: "Step on the stones: one dot first",
    lamps: "Light all three lamps before the first goes out",
    barrels: "Break the three barrels with a sign in violet slime",
  } satisfies Record<SecretKind, string>,
  /** The hollow wall has fallen in. */
  chest: "The wall has fallen in: go to the chest",
  arrival: "Something is hidden here. It weakens the bosses and brings better gear",
  /** The riddle is solved: at the top, and at the ring itself. */
  gather: "Solved! Now stand in the ring of light together: {in} of {need}",
  ring: "Stand in the ring together: {in} of {need}",
  map: "The ? on the map marks what is hidden here",
  /** On finding one: of the secrets that count for the next boss. */
  found: "Secret found, {found} of {all}: {boss} grows weaker",
  count: "Secrets found: {found} of {all}",
  missingOne: "1 of {all} secrets is still missing: {boss} is {times} times as tough",
  missingMore: "{missing} of {all} secrets are still missing: {boss} is {times} times as tough",
  /** Before a boss who still sleeps, in its panel; with none found yet. */
  beforeBoss:
    "{found} of {all} secrets found here. {boss} is {times} times as tough. Missed ones can still be fetched.",
  /** From the last hall there is no way back to them. */
  beforeKing: "{found} of {all} secrets found. {boss} is {times} times as tough.",
  /** The same with some found. */
  weakerBoss:
    "{found} of {all} secrets found: {boss} is weaker, but still {times} times as tough. Missed ones can still be fetched.",
  weakerKing: "{found} of {all} secrets found: {boss} is weaker, but still {times} times as tough.",
  weakest: "All {all} secrets found: {boss} is as weak as can be",
  /** As the fight begins. */
  weaker: "{found} of {all} secrets found: {boss} is weaker",
} as const;
const words = inLanguage(SECRET_WORDS, SECRET_WORDS_DE);

/** So close to a part of it the line shows. */
const LINE_RANGE = 120;
/** How long the news stay: on arriving, and on finding one. */
export const ARRIVAL_MS = 4000;
export const FOUND_MS = 5000;

export const chestLine = (): string => words().chest;

/** What has been found, and how tough the boss of this place and the last one are for it. */
export function countLine(found: number, level: number, beaten: number): string {
  const count = fill(words().count, { found: foundCount(found), all: FINAL_FLOOR - 1 });
  if (level < 1 || level > FINAL_FLOOR) return count;
  const king = `King x${decimal(toughness(found, 13))}`;
  if (level >= FINAL_FLOOR) return `${count} · ${king}`;
  if (beaten >= bossOf(level)) return `${count} · ${king}`;
  const boss = 9 + bossOf(level);
  return `${count} · ${bareName(BOSSES[boss]!.name)} x${decimal(toughness(found, boss))} · ${king}`;
}

/** What the secrets not found will cost in the last hall; nothing if all are found. */
export function missingLine(found: number): string {
  const all = FINAL_FLOOR - 1;
  const missing = all - foundCount(found);
  if (missing === 0) return "";
  const { missingOne, missingMore } = words();
  return fill(missing === 1 ? missingOne : missingMore, {
    ...{ missing, all, boss: bareName(BOSSES[13]!.name) },
    times: decimal(toughness(found, 13)),
  });
}

/** What the secrets do to a boss, in these words. */
const aboutBoss = (text: string, found: number, boss: number, starts = false): string => {
  const secrets = secretsOf(found, boss);
  return fill(text, {
    ...{ found: secrets.found, all: secrets.of, boss: namedBoss(BOSSES[boss]!.name, starts) },
    times: decimal(toughness(found, boss)),
  });
};

/** What was found for a boss who still sleeps, and what is missing while it can be fetched. */
export function sleepingLine(found: number, boss: number): string {
  const { beforeBoss, beforeKing, weakerBoss, weakerKing, weakest } = words();
  const king = boss === EnemyType.King;
  const secrets = secretsOf(found, boss);
  if (secrets.found === 0) return aboutBoss(king ? beforeKing : beforeBoss, found, boss, true);
  if (secrets.found === secrets.of) return aboutBoss(weakest, found, boss);
  return aboutBoss(king ? weakerKing : weakerBoss, found, boss);
}

/** As the fight begins: that the secrets found were worth it; nothing if there are none. */
export function weakerLine(found: number, boss: number): string {
  const secrets = secretsOf(found, boss);
  if (secrets.found === 0) return "";
  const { weaker, weakest } = words();
  return aboutBoss(secrets.found === secrets.of ? weakest : weaker, found, boss);
}

/** The boss that a secret of this floor counts for next: the one of this place, else the last. */
const nextBoss = (level: number, beaten: number): number =>
  level >= FINAL_FLOOR || beaten >= bossOf(level) ? EnemyType.King : 9 + bossOf(level);

/** What to say at the top of the screen, and until when something else is said. */
export class SecretNews {
  private level: number | undefined;
  private found: number | undefined;
  /** In the language of the moment it is read. */
  private text = (): string => "";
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
    ring: SecretRing | null = null,
  ): string {
    // Another run, also an earlier one taken up again: what it has found is not found now.
    if (run !== this.run) [this.run, this.level, this.found] = [run, undefined, undefined];
    if (this.found !== undefined && foundCount(found) > foundCount(this.found)) {
      const boss = nextBoss(level, beaten);
      this.text = () => aboutBoss(words().found, found, boss);
      this.until = now + FOUND_MS;
    } else if (level !== this.level) {
      [this.text, this.until] = [() => (hidden ? words().arrival : ""), now + ARRIVAL_MS];
      this.hinted = false;
    }
    if (hint && hidden && !this.hinted) {
      this.hinted = true;
      [this.text, this.until] = [() => words().map, now + ARRIVAL_MS];
    }
    [this.level, this.found] = [level, found];
    if (hidden && ring) return fill(words().gather, { in: ring[0], need: ring[1] });
    const news = now < this.until ? this.text() : "";
    // On the surface nothing is known of secrets yet.
    // Below the King they are behind the party, and none is left to be found.
    return news || (level > 0 && level <= FINAL_FLOOR ? countLine(found, level, beaten) : "");
  }
}

/** At the ring itself. */
export const ringLine = ([inside, needed]: SecretRing): string =>
  fill(words().ring, { in: inside, need: needed });

/** The line about the part of a secret that the own hero is near. */
export function secretLine(
  kind: SecretKind,
  parts: readonly Point[],
  own: Point,
): { text: string; at: Point } | undefined {
  const at = parts.find((p) => Math.hypot(p.x - own.x, p.y - own.y) <= LINE_RANGE);
  return at && { text: words().kinds[kind], at };
}
