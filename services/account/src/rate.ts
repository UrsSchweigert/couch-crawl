import type { Tx } from "./database";
import { DAY, type Rule } from "./limits";

/** Counts one for every key, or none and says no if one of them is full. */
export function countWithin(tx: Tx, now: number, limits: [string, Rule[]][]): boolean {
  const counted = limits.map(([key, rules]) => {
    const times = (tx.counter(key)?.times ?? []).filter((time) => now - time < DAY);
    const full = rules.some(({ ms, max }) => times.filter((t) => now - t < ms).length >= max);
    return { key, times, full };
  });
  if (counted.some(({ full }) => full)) return false;
  for (const { key, times } of counted) {
    tx.putCounter(key, { times: [...times, now], expires: now + DAY });
  }
  return true;
}
