import type { Tx } from "./database";
import { DAY, type Rule } from "./limits";

const within = (tx: Tx, now: number, key: string): number[] =>
  (tx.counter(key)?.times ?? []).filter((time) => now - time < DAY);

const reached = (times: number[], now: number, rules: Rule[]): boolean =>
  rules.some(({ ms, max }) => times.filter((time) => now - time < ms).length >= max);

/** Whether nothing more may be counted for `key` now. */
export const isFull = (tx: Tx, now: number, key: string, rules: Rule[]): boolean =>
  reached(within(tx, now, key), now, rules);

/** Counts one for every key, or none and says no if one of them is full. */
export function countWithin(tx: Tx, now: number, limits: [string, Rule[]][]): boolean {
  const counted = limits.map(([key, rules]) => {
    const times = within(tx, now, key);
    return { key, times, full: reached(times, now, rules) };
  });
  if (counted.some(({ full }) => full)) return false;
  for (const { key, times } of counted) {
    tx.putCounter(key, { times: [...times, now], expires: now + DAY });
  }
  return true;
}
