/**
 * What a booking adds to the reports (docs/specs/reports.md). Bookings that are kept are counted
 * when somebody asks; one that is deleted is counted for good just before, by the same rules, so
 * that nothing is counted twice or drifts. What is kept then are sums by month: no address, no
 * company; of times only how often each hour of the week was asked for.
 */
import {
  DEFAULT_REPORT_SETTINGS,
  LEAD_DAYS,
  SIZE_TARIFFS,
  TRIAL_PLAYERS,
  addTo,
  joinPlayed,
  type Browser,
  type Correction,
  type Failure,
  type FailureKind,
  type Outcome,
  type Played,
  type ReportSettings,
  type StayCounts,
  type TotalKey,
  type Totals,
} from "@couch-crawl/protocol";
import type { Booking } from "./database";
import { historyOf } from "./history";
import {
  DAY,
  MAX_KEPT_FAILURES,
  MAX_REPORT_MONTHS,
  PLAYED_LATE_MS,
  TEST_SESSION_MS,
  VERSION_DAYS,
} from "./limits";
import { isTried } from "./mode";
import { amountDue, priceIn, productsOf } from "./prices";
import { endOf, germanDay, germanHour, momentOn } from "./times";

export interface KeptReports {
  /** When counting began. */
  since?: number;
  /** The first month there still is, if earlier ones were given up. */
  from?: string;
  months: Record<string, Totals>;
  settings?: ReportSettings;
  /** When the timer first watched the game server for sessions that fail (`faults.ts`). */
  watchedSince?: number;
  /** Only ever added to. */
  corrections?: Correction[];
  /**
   * Test sessions (`testSessions.ts`) by code, for crash-free stays alone: nothing else of them is
   * counted. They stay a day longer than the session, for what the game server says last.
   */
  tests?: Record<string, { start: number; parts: Record<string, StayCounts> }>;
  /** Of sessions that are kept no longer, the oldest first. */
  failures?: Failure[];
  /** The last month whose report was mailed, or was not to be. */
  mailed?: { month: string; failed?: true };
  /** Since when only real money counts here (`mode.ts`). */
  live?: number;
  /** What was counted of the test mode's money before that. Nobody reads it. */
  tried?: { months: Record<string, Totals>; corrections: Correction[] };
}

export const noReports = (): KeptReports => ({ months: {} });
export const settingsOf = ({ settings }: Pick<KeptReports, "settings">): ReportSettings =>
  settings ?? DEFAULT_REPORT_SETTINGS;

export const monthOf = (time: number): string => germanDay(time).slice(0, 7);

/** Counts something in the month of `at`. */
export type Count = (at: number, key: TotalKey, by?: number) => void;

export const countInto =
  (months: Record<string, Totals>): Count =>
  (at, key, by = 1) =>
    addTo((months[monthOf(at)] ??= {}), key, by);

/** `from`: months before it were given up, and with them the money that is corrected. */
export function countCorrections(
  { corrections = [], from = "" }: Pick<KeptReports, "corrections" | "from">,
  count: Count,
): void {
  for (const { day, cents } of corrections) {
    if (day.slice(0, 7) < from) continue;
    count(momentOn(day), "corrected.n");
    count(momentOn(day), "corrected.cents", cents);
  }
}

/** Drops the oldest months beyond `most`. */
export function capMonths(reports: KeptReports, most = MAX_REPORT_MONTHS): boolean {
  const months = Object.keys(reports.months).sort();
  const surplus = months.slice(0, Math.max(months.length - most, 0));
  for (const month of surplus) delete reports.months[month];
  if (surplus.length > 0) reports.from = months[surplus.length] ?? monthOf(Date.now());
  return surplus.length > 0;
}

/** Paid, and neither given back nor open again: what was paid for it is ours. */
const stands = (booking: Booking): boolean =>
  booking.kind === "play" && (booking.state === "booked" || !!booking.late) && !isTried(booking);

export const seatsOf = ({ size }: Pick<Booking, "size">): number =>
  size ? SIZE_TARIFFS[size].seats : TRIAL_PLAYERS;

/** How it was played, of all runs of the game server together. */
export const playedOf = ({ played }: Booking): Played | undefined =>
  played && joinPlayed(Object.values(played));

const staysOf = ({ played }: Booking): StayCounts[] =>
  Object.values(played ?? {}).flatMap(({ stays }) => (stays ? [stays] : []));

function countStays(start: number, parts: readonly StayCounts[], count: Count): void {
  for (const { version, n, failed, crashes, stalls, kinds } of parts) {
    count(start, "stays.n", n);
    count(start, "stays.failed", failed);
    count(start, "stays.crashes", crashes);
    count(start, "stays.stalls", stalls);
    count(start, `version.${version}.n`, n);
    count(start, `version.${version}.failed`, failed);
    for (const [kind, by] of Object.entries(kinds))
      count(start, `failures.${kind as FailureKind}`, by);
  }
}

/** Test sessions that are over. */
export function countTests({ tests = {} }: KeptReports, now: number, count: Count): void {
  for (const { start, parts } of Object.values(tests)) {
    if (now >= start + TEST_SESSION_MS) countStays(start, Object.values(parts), count);
  }
}

/** Of all sessions, also of those that go on; the latest first. */
export function failuresOf(
  { failures = [], tests = {} }: KeptReports,
  bookings: readonly Booking[],
): Failure[] {
  const parts = [...bookings.flatMap(staysOf), ...Object.values(tests).flatMap((t) => Object.values(t.parts))]; // prettier-ignore
  return latestOf([...failures, ...parts.flatMap(({ latest }) => latest)]).reverse();
}

const latestOf = (failures: Failure[]): Failure[] =>
  failures.sort((a, b) => a.at.localeCompare(b.at)).slice(-MAX_KEPT_FAILURES);

/** Counts for good those of which nothing more can come, and forgets old versions. */
export function retireStays(reports: KeptReports, now: number): void {
  const count = countInto(reports.months);
  for (const [code, { start, parts }] of Object.entries(reports.tests ?? {})) {
    if (now <= start + TEST_SESSION_MS + PLAYED_LATE_MS) continue;
    countStays(start, Object.values(parts), count);
    keepFailures(reports, Object.values(parts));
    delete reports.tests![code];
  }
  const oldest = monthOf(now - VERSION_DAYS * DAY);
  for (const [month, totals] of Object.entries(reports.months)) {
    if (month >= oldest) continue;
    for (const key of Object.keys(totals)) {
      if (key.startsWith("version.")) delete totals[key as TotalKey];
    }
  }
}

function keepFailures(reports: KeptReports, parts: readonly StayCounts[]): void {
  const more = parts.flatMap(({ latest }) => latest);
  if (more.length > 0) reports.failures = latestOf([...(reports.failures ?? []), ...more]);
}

function countPlayed(booking: Booking, count: Count): void {
  countStays(booking.start, staysOf(booking), count);
  const played = playedOf(booking);
  // Only a host was there, or somebody whose game did not start.
  if (!played?.players) return;
  const { start } = booking;
  const { players, minutes, floor, runs, won, fell, browsers } = played;
  const { reconnects, measured, loadSeconds, slowLoads, slowFrames } = played;
  // Bosses, quests and secrets are for the team lead alone, and go with the booking.
  const health = { reconnects, measured, loadSeconds, slowLoads, slowFrames };
  const sums = { n: 1, seats: seatsOf(booking), players, minutes, runs, won, ...health };
  for (const [key, by] of Object.entries(sums)) {
    count(start, `played.${key as keyof typeof sums}`, by);
  }
  if (won > 0) count(start, "played.wonOnce");
  if (runs > 0) count(start, `reached.${floor}`);
  for (const [on, by] of Object.entries(fell)) count(start, `fell.${Number(on)}`, by);
  for (const [name, by] of Object.entries(browsers)) count(start, `browser.${name as Browser}`, by);
}

/** The money that came for it, whatever became of it later: credits are no money that comes. */
export function receivedOf(booking: Booking): { at: number; eur: number } | undefined {
  if (booking.received) return booking.received;
  // From before it was kept: what was due when it was last confirmed is what was then paid.
  const steps = historyOf(booking);
  const paid = steps.findIndex(({ what, test }) => what === "paid" && !test);
  const due = steps
    .slice(0, Math.max(paid, 0))
    .filter(({ what }) => what === "confirmed")
    .at(-1)?.due;
  const at = steps[paid]?.at;
  return at === undefined || due === undefined ? undefined : { at, eur: due };
}

const isEarlierPaid = (earlier: Booking, { email, id, start }: Booking): boolean =>
  earlier.id !== id && earlier.email === email && stands(earlier) && earlier.start < start;

/**
 * `others`: all bookings that are kept. `leaving`: it is being deleted, so one that has begun has
 * taken place.
 */
export function countBooking(
  booking: Booking,
  others: readonly Booking[],
  now: number,
  count: Count,
  leaving = false,
): void {
  const { kind, state, start, email, late, returned, refund } = booking;
  const over = state === "booked" && now >= (leaving ? start : endOf(booking));
  const steps = historyOf(booking);
  const confirmed = steps.filter(({ what }) => what === "confirmed");
  const received = receivedOf(booking);

  const first = steps[0];
  const asked = first?.at;
  const request = (what: "all" | "confirmed" | "paid" | Outcome): void =>
    count(asked ?? start, `requests.${kind}.${what}`);
  request("all");
  if (asked === undefined) count(start, "requests.undated");
  else {
    const days = ((first?.start ?? start) - asked) / DAY;
    count(asked, `lead.${LEAD_DAYS.filter((from) => days >= from).length - 1}`);
  }
  const wanted = first?.start ?? start;
  count(asked ?? start, `asked.${germanHour(wanted)}`);
  if (state === "awaiting-payment" || state === "booked" || late || confirmed.length > 0) {
    request("confirmed");
  }
  const covered = confirmed.some(({ at, due }) => at !== undefined && due === undefined);
  if (kind === "play" && (stands(booking) || received || (covered && !isTried(booking))))
    request("paid");
  if (state === "booked") request(over ? "done" : "ahead");
  else if (state === "requested" || state === "awaiting-payment") request("open");
  else request(late ? "late" : state);

  if (received) {
    count(received.at, "received.n");
    count(received.at, "received.eur", received.eur);
  } else if (stands(booking) && confirmed.some(({ at }) => at === undefined)) {
    // Money or credit, and when: nobody wrote it down.
    count(start, "received.unknown");
  }
  if (returned) {
    count(returned.at, "returned.n", returned.n);
    count(returned.at, "returned.eur", returned.eur);
    count(returned.at, "returned.unknown", returned.unknown ?? 0);
  }

  // Also how one went that failed: else the failures would be missing just there.
  if (over || state === "failed") countPlayed(booking, count);

  if (kind === "trial") {
    if (!over) return;
    count(start, "trials.done");
    const later = others.some((b) => b.email === email && stands(b) && b.start > start);
    if (later) count(start, "trials.converted");
    return;
  }
  if (state === "awaiting-payment") {
    count(start, "open.n");
    count(start, "open.eur", amountDue(booking));
  }
  if (state === "requested") {
    count(start, "pending.n");
    count(start, "pending.eur", amountDue(booking));
  }
  if (refund && refund.kept > 0) {
    count(start, "kept.n");
    count(start, "kept.eur", refund.kept / 100);
  }
  if (!stands(booking)) return;
  const back = booking.returning || others.some((b) => isEarlierPaid(b, booking));
  count(start, back ? "customers.returning" : "customers.new");
  const products = productsOf(booking);
  const prices = products.map((product) => priceIn(booking, product));
  const known = prices.every((price) => price !== null);
  const sum = prices.reduce<number>((all, price) => all + (price ?? 0), 0);
  if (late) {
    count(start, "kept.n");
    count(start, "kept.eur", sum);
    if (!known) count(start, "kept.unknown");
    return;
  }
  count(start, "sessions.n");
  if (known) count(start, "sessions.eur", sum);
  else count(start, "sessions.unknown");
  const when = over ? "done" : "ahead";
  products.forEach((product, index) => {
    count(start, `sold.${when}.${product}.n`);
    count(start, `sold.${when}.${product}.eur`, prices[index] ?? 0);
    if (prices[index] === null) count(start, `sold.${when}.${product}.unknown`);
  });
}

/**
 * Counts a booking for good and forgets it. The next session of the same lead keeps the mark that
 * it was not the first. That a report goes wrong never stands in the way of anything.
 */
export function retire(
  bookings: Map<string, Booking>,
  reports: KeptReports,
  id: string,
  now: number,
): void {
  const booking = bookings.get(id);
  if (!booking) return;
  const counted: [number, TotalKey, number][] = [];
  try {
    const all = [...bookings.values()];
    countBooking(booking, all, now, (at, key, by = 1) => void counted.push([at, key, by]), true);
    for (const later of all) if (isEarlierPaid(booking, later)) later.returning = true;
    const count = countInto(reports.months);
    for (const [at, key, by] of counted) count(at, key, by);
    if (booking.state === "booked" || booking.state === "failed")
      keepFailures(reports, staysOf(booking));
    capMonths(reports);
  } catch (error) {
    console.error(
      `account: a session was not counted (${error instanceof Error ? error.name : "?"})`,
    );
  }
  bookings.delete(id);
}
