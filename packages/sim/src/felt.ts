/**
 * What a hero's own blows and heals have done, each told once. The simulation itself goes by none of
 * it: it is for the numbers a player sees over the fight, their own and nobody else's.
 */
import type { NumberRow } from "@couch-crawl/protocol";
import type { Enemy } from "./enemies";
import type { Hero, World } from "./world";

export interface Felt {
  /** Whose blow or heal it was: a slot. */
  by: number;
  heal: boolean;
  /** Whom it was for: the id of a fiend, or for a heal the slot of a hero. */
  of: number;
  x: number;
  y: number;
  amount: number;
}

/**
 * A blow that has taken something: all of it counts, also what the fiend had no health left for, or
 * the last blow would look like the weakest.
 */
export function feltBlow(world: World, by: number, { id, x, y }: Enemy, amount: number): void {
  if (amount > 0) world.felt?.push({ by, heal: false, of: id, x, y, amount });
}

/** A heal: only what there was to heal. */
export function feltHeal(world: World, by: number, { slot, x, y }: Hero, amount: number): void {
  if (amount > 0) world.felt?.push({ by, heal: true, of: slot, x, y, amount });
}

/** What there is since the last time, and from now on it is kept for the next. */
export function takeFelt(world: World): Felt[] {
  const { felt } = world;
  if (felt) world.felt = [];
  return felt ?? [];
}

/** Those of one hero, as they are sent to their player: several on the same one are one number. */
export function feltBy(felt: readonly Felt[], slot: number): NumberRow[] {
  const rows = new Map<string, NumberRow>();
  for (const { by, heal, of, x, y, amount } of felt) {
    if (by !== slot) continue;
    const key = `${heal} ${of}`;
    const sum = (rows.get(key)?.[4] ?? 0) + amount;
    rows.set(key, [heal ? 1 : 0, of, Math.round(x), Math.round(y), sum]);
  }
  return [...rows.values()];
}
