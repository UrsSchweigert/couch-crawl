/**
 * Where a run starts, and what else the address says about it, for trying things out. In local play,
 * in the built game too: `?floor=5` starts there, with boons and gear as if the party had walked
 * down, and `&class=cleric` picks the class, which cannot be changed below the surface.
 */
import {
  ALL_QUESTS,
  DEFAULT_REWARD,
  HeroClass,
  cleanReward,
  type HeroClassValue,
} from "@couch-crawl/protocol";
import {
  Difficulty,
  FINAL_FLOOR,
  PUZZLES,
  isFloor,
  questMask,
  type DifficultyValue,
} from "@couch-crawl/sim";
import { SOLO_APP } from "./soloApp";

/** True with `?online` or `?code=` in the address; otherwise the app runs in local mode. */
export function wantsOnline(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.has("online") || params.has("code");
}

const param = (name: string): string | null =>
  import.meta.env.DEV ? new URLSearchParams(window.location.search).get(name) : null;

/** The same, but the built game listens too, as long as one plays alone: never in a session. */
function localParam(name: string): string | null {
  const address = new URLSearchParams(window.location.search);
  const session = address.has("online") || address.has("code");
  return import.meta.env.DEV || !session ? address.get(name) : null;
}

export function startFloor(): number {
  const floor = Number(localParam("floor"));
  // Whoever is there has beaten the King: the address must not give that away.
  if (floor > FINAL_FLOOR && !import.meta.env.DEV) return 0;
  return isFloor(floor) ? floor : 0;
}

/** `&seed=11`: the same floors every time, to compare pictures of them. */
export const startSeed = (): number | undefined => Number(param("seed")) || undefined;

/** `&puzzle=3`: the last boss's puzzle; 0: as the run says. */
export function startPuzzle(): number {
  const puzzle = Number(param("puzzle"));
  return Number.isInteger(puzzle) && puzzle > 0 && puzzle <= PUZZLES ? puzzle : 0;
}

/**
 * The quests of local play, where there is no team lead: all. `?quests=fifty,doors,staff` picks some,
 * `?quests=none` none, in the built game too. Films and measured fights have only those they name.
 */
export function startQuests(): number {
  const address = new URLSearchParams(window.location.search);
  const wanted = address.get("quests");
  if (wanted !== null) return questMask(wanted.split(","));
  return ["watch", "stress", "measure"].some((name) => address.has(name)) ? 0 : ALL_QUESTS;
}

/**
 * `&day=2027-02-06`: the date for holiday surprises. Otherwise the computer's own; online the
 * server's date counts.
 */
export function startDay(): string {
  const now = new Date();
  const two = (n: number): string => String(n).padStart(2, "0");
  return param("day") ?? `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** `&reward=...`: what local play promises, where there is no team lead to set it. */
export const startReward = (): string =>
  cleanReward(param("reward") ?? "") || (SOLO_APP ? "Eternal glory" : DEFAULT_REWARD);

/** `?healers=2`: so many Cleric bots come along in local play, in the built game too. */
export function startHealers(): number {
  const count = Number(new URLSearchParams(window.location.search).get("healers"));
  return Number.isInteger(count) && count > 0 ? count : 0;
}

/**
 * `&hard=1`, which the app's start screen sets. The app calls relaxed "Normal", because that is what
 * everything is measured for, and the simulation's normal "Hard".
 */
export const startDifficulty = (): DifficultyValue =>
  localParam("hard") === "1" ? Difficulty.Normal : Difficulty.Relaxed;

export function startClass(): HeroClassValue {
  const name = localParam("class")?.toLowerCase();
  const found = Object.entries(HeroClass).find(([key]) => key.toLowerCase() === name);
  return found?.[1] ?? HeroClass.Warrior;
}
