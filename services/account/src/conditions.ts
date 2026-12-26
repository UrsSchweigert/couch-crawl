/**
 * What comes back when a team lead cancels a paid session, and until when they may move it. A
 * booking keeps the conditions it was requested at:
 *
 * - since 2026-12-26 (#115): money or credit in steps, `moneyBack` and `freeHours`;
 * - since 2026-12-24 (#100): a credit until `freeHours` before the start, no `moneyBack`;
 * - before that, and for a trial: a credit until the start, neither of them.
 */
import { CREDIT_HOURS, type CancelTimes, type Choice } from "@couch-crawl/protocol";
import type { Booking } from "./database";
import { HOUR } from "./limits";
import { Refusal } from "./refusal";
import { endOfDay, germanDayAfter } from "./times";

type Terms = Pick<Booking, "start" | "freeHours" | "promised" | "moneyBack" | "confirmed">;

/** Whether the page that asks has shown today's conditions. */
export const conditionsShown = (shown: unknown): boolean => shown === CREDIT_HOURS;

/** So many hours before the start, or a later moment that we promised when we moved it. */
const until = ({ start, promised }: Terms, hours: number): number =>
  Math.min(start, Math.max(start - hours * HOUR, promised ?? -Infinity));

/**
 * The last moment at which cancelling brings back what was paid, at least as credit. Undefined if
 * there is no such rule: any time before the start.
 */
export const freeUntil = (booking: Terms): number | undefined =>
  booking.freeHours === undefined ? undefined : until(booking, booking.freeHours);

/** Confirmed and paid, and too late: the lead gets nothing back. */
export const isLate = (booking: Booking, now: number): boolean =>
  booking.state === "booked" && now > (freeUntil(booking) ?? Infinity);

/** The lead may no longer move it: else moving it first would get round the conditions. */
export const isFixed = (booking: Booking, now: number): boolean =>
  booking.moneyBack
    ? booking.state === "booked" && now > until(booking, booking.moneyBack.hours)
    : isLate(booking, now);

/** The end of the days in which all of it comes back. The last one counts as a whole. */
const daysEnd = ({ confirmed, moneyBack }: Terms, now: number): number =>
  endOfDay(germanDayAfter(confirmed ?? now, moneyBack!.days));

/** Until when which step holds; undefined where money never comes back. */
export function timesOf(booking: Terms, now: number): CancelTimes | undefined {
  const { moneyBack, freeHours, promised, confirmed, start } = booking;
  if (!moneyBack || freeHours === undefined) return undefined;
  const money = until(booking, moneyBack.hours);
  const days = daysEnd(booking, now);
  const full = Math.min(money, Math.max(days, Math.min(promised ?? -Infinity, start)));
  // Of one that we have not confirmed that is only known if the days last longer than the money.
  const known = confirmed !== undefined || full === money;
  return { ...(known ? { full } : {}), money, credit: until(booking, freeHours) };
}

/** What cancelling brings back now, the best first. */
export type Step = "full" | "part" | "credit" | "none";

/**
 * Until when all of it comes back while we have not confirmed a new time, or not all is paid: at
 * its start it lapses, and then all of it comes back anyway.
 */
export const waitingUntil = (booking: Booking, now: number): number =>
  Math.min(booking.start, Math.max(daysEnd(booking, now), booking.promised ?? -Infinity));

/**
 * Of what was paid for `booking`. While we have not confirmed its new time only the days count: it
 * is not up to the lead then how near the start comes.
 */
export function stepOf(booking: Booking, now: number): Step {
  const times = timesOf(booking, now);
  if (!times) return isLate(booking, now) ? "none" : "credit";
  if (booking.state === "booked") {
    if (now > times.credit) return "none";
    if (now > times.money) return "credit";
    return now <= (times.full ?? times.money) ? "full" : "part";
  }
  return now <= waitingUntil(booking, now) ? "full" : "part";
}

/**
 * Until when cancelling is free once we have moved it to `start`, to be kept as `promised`. Our
 * move never takes back what an earlier one promised. It may lie after the start: the next one may
 * be later. With `moneyBack` everybody has as many hours as it says, also who could get nothing any
 * more. Before that only who could still cancel had them; undefined if there is nothing to promise.
 */
export function promiseBy(booking: Booking, start: number, now: number): number | undefined {
  const { freeHours, promised, moneyBack } = booking;
  if (freeHours === undefined) return undefined;
  if (moneyBack) return Math.max(now + moneyBack.hours * HOUR, promised ?? -Infinity);
  const usual = start - freeHours * HOUR;
  if (isLate(booking, now)) return usual >= now ? usual : undefined;
  return Math.max(usual, now + freeHours * HOUR, promised ?? -Infinity);
}

/**
 * Nothing is lost that the page did not say. `shown`: what it said would come back (`Choice`); a
 * page from before the conditions says nothing.
 */
export function checkTold(shown: unknown): void {
  if (shown === "none") return;
  const said = (["money", "part", "back"] as unknown[]).includes(shown);
  throw new Refusal(409, said ? "late" : "old-page");
}

/**
 * What the lead gets for what was paid, by what the page said and they chose. Never less than that:
 * refused if it is too late for it. Without a word about money it is a credit.
 */
export function chosen(booking: Booking, shown: unknown, now: number): Step {
  const step = stepOf(booking, now);
  if (step === "none") checkTold(shown);
  const choice = shown as Choice;
  if (step === "none" || !booking.moneyBack) return step;
  if (choice !== "money" && choice !== "part") return "credit";
  if (step === "credit" || (step === "part" && choice === "money")) throw new Refusal(409, "late");
  return step;
}
