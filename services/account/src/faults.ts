/**
 * Whether a session failed through our fault (#129, docs/specs/accounts-booking.md, "A session that
 * failed"). What brings money back by itself is only what this service has seen with its own eyes:
 * the timer asks the game server every five minutes. What a page or a player says makes the operator
 * look, never more, since anybody with the link can say it. In doubt nothing happens by itself.
 *
 * Without the store and the mails, so that every case can be tried.
 */
import { FAILED_MINUTES, type Doubt, type Look } from "@couch-crawl/protocol";
import type { Booking } from "./database";
import { DAY } from "./limits";
import { endOf } from "./times";

const MINUTE = 60_000;
const FAILED_MS = FAILED_MINUTES * MINUTE;
/** The timer comes every 5 minutes. After a longer gap nobody knows what was in between. */
export const GAP_MS = 11 * MINUTE;
/** So long after the end the game server may still say how it went. */
export const SETTLE_MS = 30 * MINUTE;

/** What the timer has seen of the game server during the booked time. */
export interface Looks {
  /** The last look, and whether the game server answered. */
  at: number;
  up: boolean;
  /** Ms for which it was away for certain, and may have been. */
  sure: number;
  maybe: number;
  /** It did not answer at the last look, but has asked us something since. */
  heard?: true;
}

/** What else is known of the booked time, each written down once. */
export interface Signs {
  /** Somebody opened the link and the page asked us: the game server did not open it for them. */
  asked?: true;
  /** The same while the game server was away. */
  missed?: true;
  /** The game server asked for the session: somebody had reached it. */
  opened?: true;
  /** A run was won. */
  won?: true;
  /** The team lead has ended it, and not taken that back. */
  ended?: boolean;
}

/** The time from the last look to `until`, or to the end of the booked time. */
function gap(booking: Booking, until: number): number {
  const from = Math.max(booking.looks?.at ?? booking.start, booking.start);
  return Math.max(Math.min(until, endOf(booking)) - from, 0);
}

export function afterLook(booking: Booking, up: boolean, now: number): Looks {
  const before = booking.looks;
  const ms = gap(booking, now);
  const { sure = 0, maybe = 0 } = before ?? {};
  const seen = before !== undefined && now - before.at <= GAP_MS;
  if (seen && before.up && up) return { at: now, up, sure, maybe };
  const away = seen && !before.up && !up && !before.heard;
  return { at: now, up, sure: sure + (away ? ms : 0), maybe: maybe + ms };
}

/** What `afterLook` cannot know: whether something came back for it already. */
export interface Given {
  /** Money went back for it, or its payment is disputed. */
  money: boolean;
  /** The operator gave the lead something since it began, whatever it was for. */
  other: boolean;
}

export type Verdict = "fine" | "failed" | Look;

/** Whether it is time to judge a booked session. One from before there were looks is left alone. */
export const isToJudge = (booking: Booking, now: number): boolean => {
  const { state, judged, looks } = booking;
  const over = now - endOf(booking);
  return state === "booked" && !judged && over >= SETTLE_MS && (!!looks || over < DAY);
};

/** Of a session whose time is over. */
export function verdictOf(booking: Booking, given: Given): Verdict {
  const { looks, signs = {}, played = {} } = booking;
  // The team got all of it.
  if (signs.won) return "fine";
  const sure = looks?.sure ?? 0;
  // Since the last look; nothing if that was fine, as the time before the first one is not.
  const rest = gap(booking, Infinity);
  const known = looks?.up === true && rest <= GAP_MS;
  const maybe = (looks?.maybe ?? 0) + (known ? 0 : rest);

  const doubts: Doubt[] = [];
  if (sure >= FAILED_MS) {
    if (!signs.missed) doubts.push("unseen");
    if (signs.ended) doubts.push("ended");
    if (given.other) doubts.push("given");
    if (given.money) doubts.push("money-back");
    if (doubts.length === 0) return "failed";
  } else if (maybe >= FAILED_MS) doubts.push(looks ? "maybe" : "unwatched");

  const parts = Object.values(played);
  if (signs.asked && !signs.opened && parts.length === 0) doubts.push("not-opened");
  const sum = (of: "n" | "failed"): number =>
    parts.reduce((all, { stays }) => all + (stays?.[of] ?? 0), 0);
  const [failed, n] = [sum("failed"), sum("n")];
  if (failed > 0 && failed * 2 >= n) doubts.push("game-failed");
  if (doubts.length === 0) return "fine";

  const [least, most] = [Math.floor(sure / MINUTE), Math.floor(maybe / MINUTE)];
  return {
    doubts,
    ...(looks && most > 0 ? { away: [least, most] as [number, number] } : {}),
    ...(failed > 0 ? { hit: [failed, n] as [number, number] } : {}),
  };
}
