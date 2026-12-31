/**
 * Whether a session failed through our fault (#129, docs/specs/accounts-booking.md, "A session that
 * failed"). What brings money back by itself is only what this service has seen with its own eyes:
 * the timer asks the game server every five minutes, and only if nothing of that is doubtful. What a
 * page or a player says makes the operator
 * look, never more, since anybody with the link can say it. In doubt nothing happens by itself.
 *
 * Without the store and the mails, so that every case can be tried.
 */
import { FAILED_MINUTES, type Doubt, type Look, type Played } from "@couch-crawl/protocol";
import type { Booking, Tx } from "./database";
import { endOf } from "./times";

const MINUTE = 60_000;
const FAILED_MS = FAILED_MINUTES * MINUTE;
/** The timer comes every 5 minutes. After a longer gap nobody knows what was in between. */
export const GAP_MS = 11 * MINUTE;
/** So long after the end the game server may still say how it went. */
export const SETTLE_MS = 30 * MINUTE;
/**
 * Play had stopped if nothing was played for so long before the game server went away, the time not
 * counted in which it may have been away already: it tells of play every 10 minutes, and we look
 * every 5.
 */
export const IDLE_MS = 20 * MINUTE;
/** Minutes are told as whole ones. */
const SLACK_MS = 2 * MINUTE;

/** What the timer has seen of the game server during the booked time. */
export interface Looks {
  /** The last look, and whether the game server answered. */
  at: number;
  up: boolean;
  /** Ms for which it was away for certain, and may have been. */
  sure: number;
  /** The part of `sure` before which play had stopped. */
  idle?: number;
  maybe: number;
  /** It is away, and play had stopped when it went. */
  stopped?: true;
  /** It did not answer at the last look, but has spoken to us since. */
  heard?: true;
  /**
   * What makes all of it doubtful, for good: there were more than `GAP_MS` between two looks, or the
   * game server was there while it did not answer.
   */
  gap?: true;
  spoke?: true;
}

/** What else is known of the booked time, each written down once. */
export interface Signs {
  /**
   * A page with the link asked us: the game server did not open it there. It may be one that was
   * left open, with nobody before it.
   */
  asked?: true;
  /** The same while the game server was away. */
  missed?: true;
  /** The game server asked for the session: somebody had reached it. */
  opened?: true;
  /** A run was won. */
  won?: true;
  /** The team lead has ended it, and not taken that back. Missing: not known. */
  ended?: boolean;
  /** What the game server told last of play, and `sure` as it was then. */
  report?: {
    id: string;
    minutes: number;
    runs: number;
    at: number;
    sure: number;
    /** Something was played, in this report or one before. */
    begun: boolean;
    /** When minutes or runs last grew, and `maybe` as it was then. */
    grew: number;
    away: number;
  };
}

/** The time from the last look to `until`, or to the end of the booked time. */
function gap(booking: Booking, until: number): number {
  const from = Math.max(booking.looks?.at ?? booking.start, booking.start);
  return Math.max(Math.min(until, endOf(booking)) - from, 0);
}

/** Whether they had played, and then no more for long, by the last look that found the server. */
function hadStopped({ looks, signs }: Booking, then: number): boolean {
  const report = signs?.report;
  // Without a minute they are in the lobby and have yet to begin.
  if (!report?.begun) return false;
  const away = (looks?.maybe ?? 0) - report.away;
  return then - report.grew - away > IDLE_MS;
}

export function afterLook(booking: Booking, up: boolean, now: number): Looks {
  const before = booking.looks;
  const ms = gap(booking, now);
  const late = now - (before?.at ?? booking.start) > GAP_MS;
  const silent = before?.up === false && !up;
  // It has spoken to us and still does not answer: it was there and our question does not get
  // through, or it is gone again. If it answers now, it has just come back.
  const spoke = silent && before.heard === true;
  const stopped = silent ? before.stopped : !up && hadStopped(booking, now - ms);
  const away = silent && !late && !spoke ? ms : 0;
  const { sure = 0, idle = 0, maybe = 0 } = before ?? {};
  return {
    ...{ at: now, up, sure: sure + away },
    ...(idle > 0 || (stopped && away > 0) ? { idle: idle + (stopped ? away : 0) } : {}),
    maybe: maybe + (before?.up && up && !late ? 0 : ms),
    ...(stopped ? { stopped } : {}),
    ...(before?.gap || late ? { gap: true } : {}),
    ...(before?.spoke || spoke ? { spoke: true } : {}),
  };
}

/**
 * Whether the game server is to be asked once more after the end: it did not answer the last time,
 * and only an answer now tells one that has come back from one that never was away.
 */
export const isLastLook = (booking: Booking, now: number): boolean => {
  const { looks, state } = booking;
  const end = endOf(booking);
  const open = looks !== undefined && !looks.up && looks.at < end;
  return state === "booked" && now >= end && open && now - looks.at <= GAP_MS;
};

/**
 * The game server has spoken to us about a booking, whatever it wanted. After the end that says
 * nothing: it may be back since.
 */
export const hearing = (booking: Booking, now: number): Booking =>
  booking.looks && !booking.looks.up && !booking.looks.heard && now < endOf(booking)
    ? { ...booking, looks: { ...booking.looks, heard: true } }
    : booking;

/** The same by the code. Every call of the game server that names one comes by here or `hearing`. */
export function hear(tx: Tx, code: string, now: number): void {
  const booking = tx.bookings().find((b) => b.code === code && b.state === "booked");
  const heard = booking && hearing(booking, now);
  if (heard && heard !== booking) tx.putBooking(heard);
}

/**
 * The game server has told how long was played: `id` as in `Reports.played`. If that is more than
 * there was room for beside the time it was away, it was there although it did not answer.
 */
export function afterReport(
  booking: Booking,
  id: string,
  { minutes, runs }: Pick<Played, "minutes" | "runs">,
  now: number,
): Booking {
  const { looks, signs = {}, start } = booking;
  // What is told while the first join early counts as told at the start.
  const at = Math.max(now, start);
  const { sure = 0, maybe = 0 } = looks ?? {};
  const before = signs.report;
  // Counts of another name begin at nothing: the game server has lost those from before.
  const last = before?.id === id ? before : { minutes: 0, runs: 0, at: start, sure: 0 };
  const grown = minutes - last.minutes;
  const room = Math.min(at, endOf(booking)) - last.at - (sure - last.sure);
  const spoke = sure > last.sure && grown * MINUTE > room + SLACK_MS;
  const goes = !before || grown > 0 || runs > last.runs;
  const report = {
    ...{ id, minutes, runs, at, sure, begun: before?.begun === true || minutes > 0 },
    ...(goes ? { grew: at, away: maybe } : { grew: before.grew, away: before.away }),
  };
  const told = { ...booking, signs: { ...signs, report } };
  return looks && spoke ? { ...told, looks: { ...looks, spoke } } : told;
}

/** What `afterLook` cannot know: whether something came back for it already. */
export interface Given {
  /** Money went back for it, or its payment is disputed. */
  money: boolean;
  /** The operator gave the lead something since it began, whatever it was for. */
  other: boolean;
}

export type Verdict = "fine" | "failed" | Look;

/**
 * Whether it is time to judge a booked session, however late we are. `since`: when we first watched
 * at all; what was over by then is left alone.
 */
export const isToJudge = (booking: Booking, now: number, since: number): boolean => {
  const end = endOf(booking);
  return booking.state === "booked" && !booking.judged && now >= end + SETTLE_MS && end > since;
};

/** Of a session whose time is over. */
export function verdictOf(booking: Booking, given: Given): Verdict {
  const { looks, signs = {}, played = {} } = booking;
  // The team got all of it.
  if (signs.won) return "fine";
  const { sure = 0, idle = 0 } = looks ?? {};
  // Since the last look; nothing if that was fine, as the time before the first one is not.
  const rest = gap(booking, Infinity);
  const late = rest > GAP_MS;
  const maybe = (looks?.maybe ?? 0) + (looks?.up && !late ? 0 : rest);

  const doubts: Doubt[] = [];
  if (sure >= FAILED_MS) {
    if (!signs.missed) doubts.push("unseen");
    else if (sure - idle < FAILED_MS) doubts.push("stopped");
    if (signs.ended) doubts.push("ended");
    // From an old game server: it does not tell.
    else if (signs.ended === undefined && (signs.report || Object.keys(played).length > 0))
      doubts.push("unknown-end");
    if (given.other) doubts.push("given");
    if (given.money) doubts.push("money-back");
  } else if (maybe >= FAILED_MS) doubts.push(looks ? "maybe" : "unwatched");
  if (looks && maybe >= FAILED_MS) {
    if (looks.gap || late) doubts.push("gap");
    // Also if it spoke after the last look, and we did not get to look again.
    if (looks.spoke || looks.heard) doubts.push("spoke");
  }
  if (sure >= FAILED_MS && doubts.length === 0) return "failed";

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
