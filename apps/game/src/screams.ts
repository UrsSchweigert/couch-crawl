/**
 * When a secret is found, every boss it weakens screams: that of its place, if it has not fallen,
 * and the last one (docs/specs/secrets.md). All players see the same secrets found, so all of them
 * hear it, wherever they are. No Phaser, so it is tested in Node.
 */
import { EnemyType, FINAL_FLOOR, bossOf } from "@couch-crawl/sim";

/** After the crack of the wall or the last lamp's flame; then one after the other. */
export const FIRST_SCREAM_MS = 500;
/** The longest of the clips takes 2.2 seconds. */
export const NEXT_SCREAM_MS = 2400;

/** Which bosses, by `EnemyType`, the secrets of these floors (a bit each) weaken. */
export function weakened(floors: number, beaten: number): number[] {
  const bosses: number[] = [];
  for (let level = 1; level < FINAL_FLOOR; level++) {
    const boss = bossOf(level);
    if (!(floors & (1 << (level - 1))) || beaten >= boss) continue;
    if (!bosses.includes(9 + boss)) bosses.push(9 + boss);
  }
  return floors ? [...bosses, EnemyType.King] : [];
}

export class Screams {
  private run: number | undefined;
  private found = 0;
  private due: { at: number; boss: number }[] = [];

  /**
   * Once per drawn frame, `now` in milliseconds: who screams now, if anybody. What had been found
   * when one joins, or takes an earlier run up again, is not news.
   */
  next(run: number, found: number, beaten: number, now: number): number | undefined {
    if (run !== this.run) [this.run, this.found, this.due] = [run, found, []];
    let at = Math.max(now + FIRST_SCREAM_MS, (this.due.at(-1)?.at ?? -Infinity) + NEXT_SCREAM_MS);
    for (const boss of weakened(found & ~this.found, beaten)) {
      this.due.push({ at, boss });
      at += NEXT_SCREAM_MS;
    }
    this.found = found;
    if (!this.due[0] || this.due[0].at > now) return undefined;
    const { boss } = this.due.shift()!;
    // A tab that was hidden comes back to several that are due: they still do not overlap.
    for (const next of this.due) next.at = Math.max(next.at, now + NEXT_SCREAM_MS);
    return boss;
  }
}
