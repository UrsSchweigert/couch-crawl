/**
 * The operator's reports (docs/specs/reports.md): totals by month, and how they are added up. Counts
 * and sums only, of nobody in particular. The account service counts, the operator panel and the
 * monthly mail show. Months are those of Germany, "2027-01"; amounts are EUR.
 */
import type { Browser } from "./played";
import type { Failure, FailureKind } from "./stays";
import { KICKOFF_MINUTES, PRODUCTS, SIZES, hostProduct, type Host, type Product } from "./tariffs";

/**
 * The limits of § 19 (1) UStG for a small business. NOT VERIFIED: from the agent's memory of the
 * law as in force since 2025-01-01; the repository has no record of them. This is the only place.
 */
export const SMALL_BUSINESS = {
  /** Turnover of the year before; also of the first year of a new business, as far as we know. */
  yearBefore: 25_000,
  /** Turnover of the running year: beyond it the exemption ends at once. */
  thisYear: 100_000,
  source: "§ 19 (1) UStG, as in force since 1 January 2025",
  note: "These limits were not checked against the law's text: check with your tax adviser.",
} as const;

/** What a request came to; every request is in exactly one of them. */
export const OUTCOMES = [
  ...["done", "ahead", "open", "declined", "cancelled", "late", "lapsed", "failed"],
] as const as readonly Outcome[];
export type Outcome =
  | "done"
  | "ahead"
  | "open"
  | "declined"
  | "cancelled"
  | "late"
  | "lapsed"
  /** It took place, or was to, and failed through our fault: everything came back. */
  | "failed";

/** Days from a request to the start it asked for: from so many on, up to the next. */
export const LEAD_DAYS = [0, 3, 7, 14, 30, 60] as const;

type Kind = "trial" | "play";
type When = "done" | "ahead";
type Sum = "n" | "eur" | "unknown";
/** `seats`: booked; `wonOnce`: sessions with a run that was won; else as in `Played`. */
type PlayedSum =
  | "n"
  | "players"
  | "seats"
  | "minutes"
  | "runs"
  | "won"
  | "wonOnce"
  | "reconnects"
  | "measured"
  | "loadSeconds"
  | "slowLoads"
  | "slowFrames";

export type TotalKey =
  // By the month of the request.
  | `requests.${Kind}.${"all" | "confirmed" | "paid" | Outcome}`
  /** Nobody wrote down when it was made: counted in the month of its session. */
  | "requests.undated"
  /** By the index in `LEAD_DAYS`. */
  | `lead.${number}`
  /** The start that was asked for: weekday (0 is Sunday) times 24 plus the hour, in Germany. */
  | `asked.${number}`
  // By the month of the day it arrived as the operator said, or was paid online.
  | `received.${Sum}`
  /** Corrections by the operator, by their day; the money received stays as it was. */
  | `corrected.${"n" | "cents"}`
  // By the month of the session. `unknown`: of these nobody knows what was received.
  | `sold.${When}.${Product}.${Sum}`
  /** Paid sessions, host included; `eur` is of those of which all is known. */
  | `sessions.${Sum}`
  /** Cancelled by the lead: what of it stays ours, all or a part. */
  | `kept.${Sum}`
  | `open.${"n" | "eur"}`
  | `pending.${"n" | "eur"}`
  | `customers.${"new" | "returning"}`
  | `trials.${"done" | "converted"}`
  // Sessions as played, by the month of the session: only those that the game server reported.
  | `played.${PlayedSum}`
  /** Sessions by the deepest floor they reached. */
  | `reached.${number}`
  /** Times the whole party fell, by floor. */
  | `fell.${number}`
  /** Players by browser family. */
  | `browser.${Browser}`
  // Stays in booked and in test sessions (`stays.ts`), by the month of the session.
  | `stays.${"n" | "failed" | "crashes" | "stalls"}`
  /** People hit, by kind. */
  | `failures.${FailureKind}`
  /** By the version of the game server; kept for a year. */
  | `version.${string}.${"n" | "failed"}`
  // By the month in which it happened.
  | `returned.${Sum}`
  | `credits.${"given" | "taken"}`;

export type Totals = { [key in TotalKey]?: number };

export function addTo(totals: Totals, key: TotalKey, by: number): void {
  if (!by) return;
  const sum = (totals[key] ?? 0) + by;
  // Amounts can have cents, and many added up must not drift.
  totals[key] = key.endsWith("eur") ? Math.round(sum * 100) / 100 : sum;
}

/** `period`: a year "2027", or a month "2027-01". */
export function totalsOf(months: Record<string, Totals>, period: string): Totals {
  const all: Totals = {};
  for (const [month, totals] of Object.entries(months)) {
    if (month !== period && !month.startsWith(`${period}-`)) continue;
    for (const [key, value] of Object.entries(totals)) addTo(all, key as TotalKey, value ?? 0);
  }
  return all;
}

export interface Sold {
  n: number;
  eur: number;
  /** Of these nobody knows what was received; they are not in `eur`. */
  unknown: number;
}

/** What was sold of some products; without `when` those done and those to come. */
export function soldOf(
  totals: Totals,
  products: readonly Product[] = PRODUCTS,
  when: readonly When[] = ["done", "ahead"],
): Sold {
  const sold = { n: 0, eur: 0, unknown: 0 };
  for (const product of products) {
    for (const time of when) {
      for (const sum of ["n", "eur", "unknown"] as const) {
        sold[sum] += totals[`sold.${time}.${product}.${sum}`] ?? 0;
      }
    }
  }
  return sold;
}

/** Paid sessions: each has one size. */
export const sessionsOf = (totals: Totals, when?: readonly When[]): number =>
  soldOf(totals, SIZES, when).n;

/** EUR for a session, host included, of those whose price is known; undefined without one. */
export function averageOf(totals: Totals): number | undefined {
  const known = (totals["sessions.n"] ?? 0) - (totals["sessions.unknown"] ?? 0);
  return known > 0 ? (totals["sessions.eur"] ?? 0) / known : undefined;
}

export const requestsOf = (totals: Totals, what: "all" | "confirmed" | "paid" | Outcome): number =>
  (totals[`requests.trial.${what}`] ?? 0) + (totals[`requests.play.${what}`] ?? 0);

/** What one kind of hosting brought: the host's fee only, not the price of the session. */
export interface Hosting {
  done: number;
  ahead: number;
  hoursDone: number;
  hoursAhead: number;
  eur: number;
  unknown: number;
  /** EUR for an hour with the time to prepare; undefined where no fee is known. */
  perHour: number | undefined;
}

/** How long the host is there. */
export const HOST_HOURS: Record<Host, number> = { kickoff: KICKOFF_MINUTES / 60, session: 4 };

export function hostingOf(totals: Totals, host: Host, prepareMinutes: number): Hosting {
  const hours = HOST_HOURS[host];
  const product = [hostProduct(host)];
  const done = soldOf(totals, product, ["done"]).n;
  const ahead = soldOf(totals, product, ["ahead"]).n;
  const { n, eur, unknown } = soldOf(totals, product);
  const time = (n - unknown) * (hours + prepareMinutes / 60);
  return {
    ...{ done, ahead, eur, unknown },
    hoursDone: done * hours,
    hoursAhead: ahead * hours,
    perHour: time > 0 ? eur / time : undefined,
  };
}

/** Unused credits of all accounts. */
export interface UnusedCredits {
  n: number;
  /** EUR received for those that were paid for. */
  eur: number;
  gifts: number;
  /** Nobody knows what was paid for these. */
  unknown: number;
}

export interface ReportSettings {
  /** Assumed for each hosted session, for the earnings an hour. */
  prepareMinutes: number;
  /** Mail the report of each month to the operators once it is over. */
  mail: boolean;
  /** EUR of turnover that this service knows nothing of, by year, for § 19. */
  otherTurnover: Record<string, number>;
}

export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  prepareMinutes: 30,
  mail: false,
  otherTurnover: {},
};

const MAX_AMOUNT = 10_000_000;

/** Undefined unless everything in it is right. */
export function decodeReportSettings(value: unknown): ReportSettings | undefined {
  const { prepareMinutes, mail, otherTurnover } = (value ?? {}) as Record<string, unknown>;
  const within = (given: unknown, max: number): given is number =>
    Number.isInteger(given) && (given as number) >= 0 && (given as number) <= max;
  if (!within(prepareMinutes, 600) || typeof mail !== "boolean") return undefined;
  if (typeof otherTurnover !== "object" || otherTurnover === null) return undefined;
  const years = Object.entries(otherTurnover);
  if (years.length > 20) return undefined;
  if (!years.every(([year, eur]) => /^20\d\d$/.test(year) && within(eur, MAX_AMOUNT))) {
    return undefined;
  }
  return { prepareMinutes, mail, otherTurnover: Object.fromEntries(years) };
}

/** Why the operator corrects the money received. */
export const CORRECTION_REASONS = ["paid-back", "wrongly-marked", "other"] as const;
export type CorrectionReason = (typeof CORRECTION_REASONS)[number];

/** A record of its own beside the money received: never changed, only followed by another one. */
export interface Correction {
  /** Made up by the page: sent again after a lost answer, it is not added again. */
  id: string;
  /** The day it counts on, in Germany, "2027-01-04". */
  day: string;
  /** Cents; negative for less money. */
  cents: number;
  why: CorrectionReason;
  /** When it was entered. */
  entered: string;
}

/** What the operator enters; undefined unless all of it is right. Which days may be is not checked. */
export function decodeCorrection(value: unknown): Omit<Correction, "entered"> | undefined {
  const { id, day, cents, why } = (value ?? {}) as Record<string, unknown>;
  if (typeof id !== "string" || !/^[0-9a-f]{32}$/.test(id)) return undefined;
  const reason = CORRECTION_REASONS.find((known) => known === why);
  if (typeof day !== "string" || typeof cents !== "number" || !reason) return undefined;
  if (!Number.isInteger(cents) || cents === 0 || Math.abs(cents) > MAX_AMOUNT * 100) {
    return undefined;
  }
  // Paying back never makes it more.
  if (reason === "paid-back" && cents > 0) return undefined;
  return { id, day, cents, why: reason };
}

export interface WaitingRequest {
  kind: Kind;
  /** For an answer, or for the money. */
  for: "answer" | "payment";
  start: string;
  /** Since when; missing if nobody wrote it down. */
  since?: string;
}

/** One session as played, as long as its booking is kept: for all of its players together. */
export interface PlayedSession {
  start: string;
  /** Of the start, in Germany. */
  month: string;
  kind: Kind;
  seats: number;
  players: number;
  minutes: number;
  floor: number;
  runs: number;
  won: number;
}

/** What the account service answers. */
export interface Report {
  now: string;
  /** The month and with it the year that it is in Germany. */
  month: string;
  /** Counting began: what had been deleted by then is in no total. Missing: not yet. */
  since?: string;
  /** Totals of earlier months were given up for want of room. */
  from?: string;
  months: Record<string, Totals>;
  waiting: WaitingRequest[];
  /** The latest first. Missing: the service is from before there were any. */
  sessions?: PlayedSession[];
  /** The latest failures of the game, the latest first. Missing: the service does not know of any. */
  failures?: Failure[];
  credits: Record<Product, UnusedCredits>;
  /** In the order they were entered. Missing: the service is from before there were any. */
  corrections?: Correction[];
  settings: ReportSettings;
  /** Only real money is counted, since then: payments were in a test mode before. */
  live?: string;
  /** The last month that was mailed, and whether that failed. */
  mailed?: { month: string; failed?: true };
}

/** EUR by which the operator has corrected the money received. */
export const correctedOf = (totals: Totals): number => (totals["corrected.cents"] ?? 0) / 100;

/** The turnover of a year against § 19: money received, corrected, and what the operator has added. */
export function turnoverOf(report: Pick<Report, "months" | "settings">, year: string): number {
  const totals = totalsOf(report.months, year);
  const received = (totals["received.eur"] ?? 0) + correctedOf(totals);
  return received + (report.settings.otherTurnover[year] ?? 0);
}

const NAMES = [
  ...["January", "February", "March", "April", "May", "June"],
  ...["July", "August", "September", "October", "November", "December"],
];
/** "January 2027", or the year alone. */
export function periodName(period: string): string {
  const [year, month] = period.split("-");
  return month ? `${NAMES[Number(month) - 1]} ${year}` : year!;
}

/** The month or year before. */
export function periodBefore(period: string): string {
  const [year, month] = period.split("-").map(Number) as [number, number | undefined];
  if (month === undefined) return String(year - 1);
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
}

export const monthsOf = (year: string): string[] =>
  NAMES.map((_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
