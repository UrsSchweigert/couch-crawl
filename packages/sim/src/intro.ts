/**
 * Boss introductions: when most of the party stands before a boss for the first time in a run, the
 * world waits while everybody is shown a short film. The design is in docs/specs/run.md.
 */
import { comeRound } from "./ailments";
import { noDodge } from "./clear";
import { TICK_RATE } from "./constants";
import { EnemyType } from "./enemies";
import type { World } from "./world";

/** The film, and a moment on its last picture. */
export const INTRO_TICKS = 6.5 * TICK_RATE;

/** One bit for every boss, 1 to 4: all of them, and those whose film the owner has seen. */
export const ALL_INTROS = 0b1111;
export const FILMED = 0b1111;

/** Whether a boss, as `EnemyType`, is one of `intros`. */
export const isIntroduced = (boss: number, intros: number): boolean =>
  (intros & (1 << (boss - EnemyType.Clapper))) !== 0;

/** Shows the introduction of a boss, 1 to 4, unless this run has had it. */
export function startIntro(world: World, boss: number): void {
  const bit = 1 << (boss - 1);
  if (!(world.intros & bit & ~world.introsSeen)) return;
  world.introsSeen |= bit;
  world.introTicks = INTRO_TICKS;
  for (const hero of world.heroes) {
    if (!hero) continue;
    // As in a pause: the clients drop their dodges too.
    Object.assign(hero, noDodge());
    comeRound(hero);
  }
}

/** Ends it for everybody. False if none is shown. */
export function skipIntro(world: World): boolean {
  if (world.introTicks === 0) return false;
  world.introTicks = 0;
  return true;
}
