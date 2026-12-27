/**
 * What became of a booking, step by step, for its team lead and the operator. Kept with the booking
 * and gone with it. Facts only: the pages put them into words.
 */
import type { Booking, Step } from "./database";
import { MAX_HISTORY } from "./limits";
import { isTried } from "./mode";
import { amountDue } from "./prices";
import { isReleased } from "./times";

export interface StepView {
  /** Missing where nobody wrote it down. */
  at?: string;
  what: Step["what"];
  by?: "lead" | "us";
  start?: string;
  due?: number;
  auto?: true;
  unpaid?: true;
  credit?: true;
  late?: number;
  money?: number;
  freeUntil?: string;
  day?: string;
  /** The money or credit in it was of the test mode. */
  test?: true;
}

/**
 * What can be said of a booking from before there was a history (2026-12-24), or that lost its own
 * for want of room. Never a guess: `since` alone is the time of the request, of a move or of the
 * confirmation, and only `noticed` tells some of these apart. It is not set until a booking is
 * moved, confirmed or about to lapse, and the first two set it to false.
 */
function known(booking: Booking): Step[] {
  const { state, start, since, noticed } = booking;
  const untouched = since !== undefined && noticed === undefined;
  const steps: Step[] = [{ what: "requested", ...(untouched ? { at: since, start } : {}) }];
  switch (state) {
    case "requested":
      if (since !== undefined && noticed === false) steps.push({ what: "moved", at: since, start });
      break;
    case "awaiting-payment":
      steps.push({ what: "confirmed", due: amountDue(booking) });
      break;
    case "booked":
      steps.push({ what: "confirmed" });
      break;
    case "lapsed":
      // By the rule, whenever that was noticed.
      steps.push(
        isReleased(booking)
          ? { what: "lapsed", at: booking.payBy!, unpaid: true }
          : { what: "lapsed", at: start },
      );
      break;
    default: {
      const { late, freeHours } = booking;
      steps.push({ what: state, ...(late ? { by: "lead", late: freeHours! } : {}) });
    }
  }
  return steps;
}

export const historyOf = (booking: Booking): Step[] => booking.history ?? known(booking);

/** `after` with one more step than `before` had. The request stays; of the rest, the newest. */
export function noted(before: Booking, after: Booking, step: Step): Booking {
  const [first, ...rest] = [...historyOf(before), step];
  return { ...after, history: [first!, ...rest.slice(1 - MAX_HISTORY)] };
}

type Gone = "declined" | "cancelled" | "lapsed" | "failed";

/** The mail about one that fell through; none for any other. */
export function goneMail(booking: Booking): Gone | "declined_change" | "lapsed_unpaid" | undefined {
  const { state } = booking;
  if (isReleased(booking)) return "lapsed_unpaid";
  if (state === "declined") return declinedMail(booking);
  return state === "cancelled" || state === "lapsed" || state === "failed" ? state : undefined;
}

/**
 * The mail about a declined one. What was confirmed or paid before had a new time asked for: its lead
 * may think that the old time still stands, so that mail says that it does not.
 */
const declinedMail = (booking: Booking): "declined" | "declined_change" => {
  const steps = historyOf(booking);
  // It waited again only because payments became real (`mode.ts`), not for a new time.
  if (isTried(booking) && steps.at(-2)?.what === "confirmed") return "declined";
  return booking.returned || steps.some(({ what }) => what === "confirmed")
    ? "declined_change"
    : "declined";
};

const iso = (time: number): string => new Date(time).toISOString();

export const historyView = (booking: Booking): StepView[] =>
  historyOf(booking).map(({ at, start, freeUntil, ...step }) => ({
    ...step,
    ...(at === undefined ? {} : { at: iso(at) }),
    ...(start === undefined ? {} : { start: iso(start) }),
    ...(freeUntil === undefined ? {} : { freeUntil: iso(freeUntil) }),
  }));
