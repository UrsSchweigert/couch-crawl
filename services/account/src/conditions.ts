/**
 * When a team lead may still cancel a paid session for a credit, and move it: until so many hours
 * before its start (owner, 2026-12-24, #100). A booking keeps the conditions it was requested at;
 * a trial and what was requested before there were any have none.
 */
import { FREE_CANCEL_HOURS } from "@couch-crawl/protocol";
import type { Booking } from "./database";
import { HOUR } from "./limits";
import { Refusal } from "./refusal";

type Terms = Pick<Booking, "start" | "freeHours" | "waived">;

/** Whether the page that asks has shown today's conditions. */
export const conditionsShown = (shown: unknown): boolean => shown === FREE_CANCEL_HOURS;

/** The last moment at which cancelling brings back what was paid; undefined: any time will do. */
export const freeUntil = ({ start, freeHours, waived }: Terms): number | undefined =>
  freeHours === undefined || waived ? undefined : start - freeHours * HOUR;

const isPast = (terms: Terms, now: number): boolean => now > (freeUntil(terms) ?? Infinity);

/** Confirmed and paid, and too late: the lead can neither move it nor get anything back. */
export const isLate = (booking: Booking, now: number): boolean =>
  booking.state === "booked" && isPast(booking, now);

/**
 * Whether our own move to `start` leaves cancelling free until then: it would else take away a
 * choice that the lead still had.
 */
export const waivedBy = (booking: Booking, start: number, now: number): boolean =>
  booking.freeHours !== undefined &&
  !isPast(booking, now) &&
  isPast({ start, freeHours: booking.freeHours }, now);

/**
 * Nothing is lost that the page did not say. `shown`: "none" if it said that nothing comes back,
 * "back" if it said otherwise; a page from before the conditions says neither.
 */
export function checkTold(shown: unknown): void {
  if (shown !== "none") throw new Refusal(409, shown === "back" ? "late" : "old-page");
}
