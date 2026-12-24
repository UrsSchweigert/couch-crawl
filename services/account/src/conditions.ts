/**
 * When a team lead may still cancel a paid session for a credit, and move it: until so many hours
 * before its start (owner, 2026-12-24, #100). A booking keeps the conditions it was requested at;
 * a trial and what was requested before there were any have none.
 */
import { FREE_CANCEL_HOURS } from "@couch-crawl/protocol";
import type { Booking } from "./database";
import { HOUR } from "./limits";
import { Refusal } from "./refusal";

type Terms = Pick<Booking, "start" | "freeHours" | "promised">;

/** Whether the page that asks has shown today's conditions. */
export const conditionsShown = (shown: unknown): boolean => shown === FREE_CANCEL_HOURS;

/**
 * The last moment at which cancelling brings back what was paid: the usual one, or a later one that
 * we promised when we moved it. Undefined if there is no such rule: any time before the start.
 */
export const freeUntil = ({ start, freeHours, promised }: Terms): number | undefined =>
  freeHours === undefined
    ? undefined
    : Math.min(start, Math.max(start - freeHours * HOUR, promised ?? -Infinity));

/** Confirmed and paid, and too late: the lead can neither move it nor get anything back. */
export const isLate = (booking: Booking, now: number): boolean =>
  booking.state === "booked" && now > (freeUntil(booking) ?? Infinity);

/**
 * Until when cancelling is free once we have moved it to `start`, to be kept as `promised`. Our
 * move leaves whoever could still cancel as many hours to do so as the rule has, and never takes
 * back what an earlier one promised. It may lie after the start: the next one may be later.
 * Undefined if there is nothing to promise: no such rule, or it is binding and stays so.
 */
export function promiseBy(booking: Booking, start: number, now: number): number | undefined {
  const { freeHours, promised } = booking;
  if (freeHours === undefined) return undefined;
  const usual = start - freeHours * HOUR;
  if (isLate(booking, now)) return usual >= now ? usual : undefined;
  return Math.max(usual, now + freeHours * HOUR, promised ?? -Infinity);
}

/**
 * Nothing is lost that the page did not say. `shown`: "none" if it said that nothing comes back,
 * "back" if it said otherwise; a page from before the conditions says neither.
 */
export function checkTold(shown: unknown): void {
  if (shown !== "none") throw new Refusal(409, shown === "back" ? "late" : "old-page");
}
