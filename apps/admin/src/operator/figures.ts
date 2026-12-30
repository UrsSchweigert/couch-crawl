/** What the reports say, as tables: the numbers and words, no DOM. The rules: docs/specs/reports.md */
import {
  BROWSERS,
  CASTING_HALL,
  FAILURES,
  HOSTS,
  HOST_HOURS,
  KICKOFF_MINUTES,
  LAST_HALL,
  LEAD_DAYS,
  PRODUCTS,
  SLOW_LOAD_SECONDS,
  SMALL_BUSINESS,
  correctedOf,
  hostingOf,
  monthsOf,
  periodName,
  requestsOf,
  sessionsOf,
  soldOf,
  totalsOf,
  turnoverOf,
  type CorrectionReason,
  type FailureKind,
  type Host,
  type Product,
  type Report,
  type TotalKey,
  type Totals,
} from "@couch-crawl/protocol";
import { PRODUCT_NAMES, dayName, germanDay } from "../account/words";
import type { Invoice } from "./api";
import type { Cell } from "./csv";

export interface Table {
  /** For the name of its file. */
  id: string;
  title: string;
  head: string[];
  rows: Cell[][];
  /** The sum, if there is one. */
  foot?: Cell[];
}

export const eur = (sum: number): string => {
  // Many amounts with cents added up come out a hair beside the cent.
  const amount = Math.round(sum * 100) / 100;
  const cents = Number.isInteger(amount) ? 0 : 2;
  const digits = { minimumFractionDigits: cents, maximumFractionDigits: cents };
  return `${amount.toLocaleString("en-GB", digits)} EUR`;
};

export const cellText = (cell: Cell): string =>
  cell === undefined
    ? "–"
    : typeof cell === "object"
      ? eur(cell.eur)
      : typeof cell === "number"
        ? cell.toLocaleString("en-GB", { maximumFractionDigits: 1 })
        : cell;

const money = (amount = 0): Cell => ({ eur: amount });

/** "2 of 5 (40%)"; without the share where there is nothing to share. */
export const shareText = (part: number, of: number): string =>
  of === 0 ? "none yet" : `${part} of ${of} (${Math.round((100 * part) / of)}%)`;

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** The years there is something to say of, and this one, the newest first. */
export function yearsOf({ months, month }: Pick<Report, "months" | "month">): string[] {
  const years = new Set([month, ...Object.keys(months)].map((name) => name.slice(0, 4)));
  return [...years].sort().reverse();
}

const shortMonth = (month: string): string => periodName(month).slice(0, 3);

export interface MonthMoney {
  month: string;
  label: string;
  received: number;
  corrected: number;
  done: number;
  ahead: number;
  open: number;
  kept: number;
  sessions: number;
}

/** The twelve months of a year. */
export const moneyByMonth = ({ months }: Pick<Report, "months">, year: string): MonthMoney[] =>
  monthsOf(year).map((month) => {
    const totals = months[month] ?? {};
    return {
      month,
      label: shortMonth(month),
      received: totals["received.eur"] ?? 0,
      corrected: correctedOf(totals),
      done: soldOf(totals, PRODUCTS, ["done"]).eur,
      ahead: soldOf(totals, PRODUCTS, ["ahead"]).eur,
      open: totals["open.eur"] ?? 0,
      kept: totals["kept.eur"] ?? 0,
      sessions: sessionsOf(totals),
    };
  });

export function moneyTable(rows: MonthMoney[], year: string): Table {
  const anyCorrected = rows.some(({ corrected }) => corrected !== 0);
  const line = (label: string, of: Omit<MonthMoney, "month" | "label">): Cell[] => [
    label,
    money(of.received),
    ...(anyCorrected ? [money(of.corrected)] : []),
    of.sessions,
    ...[of.done, of.ahead, of.open, of.kept].map(money),
  ];
  const sums = { received: 0, corrected: 0, done: 0, ahead: 0, open: 0, kept: 0, sessions: 0 };
  for (const row of rows) {
    for (const key of Object.keys(sums) as (keyof typeof sums)[]) sums[key] += row[key];
  }
  return {
    id: `money-${year}`,
    title: `Money by month, ${year}`,
    head: [
      ...["Month", "Received", ...(anyCorrected ? ["Corrections"] : [])],
      ...["Sessions", "Done", "To come", "Not paid yet", "Late cancelled"],
    ],
    rows: rows.map((row) => line(periodName(row.month).split(" ")[0]!, row)),
    foot: line(year, sums),
  };
}

export const CORRECTION_NAMES: Record<CorrectionReason, string> = {
  "paid-back": "Money paid back",
  "wrongly-marked": "Payment marked wrongly",
  other: "Another correction",
};

/** One by one, by the day they count on. */
export const correctionTable = (
  { corrections = [] }: Pick<Report, "corrections">,
  period: string,
): Table => {
  const mine = corrections.filter(({ day }) => day.startsWith(`${period}-`));
  return {
    id: `corrections-${period}`,
    title: "Corrections of the money received",
    head: ["Counts on", "Why", "Entered on", "Amount"],
    rows: mine
      .sort((a, b) => a.day.localeCompare(b.day))
      .map(({ day, why, entered, cents }) => [
        ...[dayName(day), CORRECTION_NAMES[why], dayName(germanDay(Date.parse(entered)))],
        money(cents / 100),
      ]),
    foot: ["In all", "", "", money(mine.reduce((sum, { cents }) => sum + cents, 0) / 100)],
  };
};

export function productTable(totals: Totals, period: string): Table {
  const row = (product: Product): Cell[] => {
    const { n, eur: worth, unknown } = soldOf(totals, [product]);
    const average = n > unknown ? money(worth / (n - unknown)) : undefined;
    return [PRODUCT_NAMES[product], n, money(worth), average, ...(anyUnknown ? [unknown] : [])];
  };
  const all = soldOf(totals);
  const anyUnknown = all.unknown > 0;
  return {
    id: `sizes-${period}`,
    title: "Paid sessions by size, and the host",
    head: ["What", "Sold", "Worth", "Average", ...(anyUnknown ? ["Of unknown worth"] : [])],
    rows: PRODUCTS.map(row),
    foot: ["In all", undefined, money(all.eur), undefined, ...(anyUnknown ? [all.unknown] : [])],
  };
}

export function creditTable({ credits }: Pick<Report, "credits">): Table {
  const rows = PRODUCTS.map((product) => ({ name: PRODUCT_NAMES[product], ...credits[product] }));
  const sum = (key: "n" | "eur" | "gifts" | "unknown"): number =>
    rows.reduce((all, row) => all + row[key], 0);
  return {
    id: "credits-unused",
    title: "Unused credits of all accounts, now",
    head: ["Credit for", "Unused", "Paid for them", "Gifts", "Of unknown worth"],
    rows: rows.map(({ name, n, eur: paid, gifts, unknown }) => [
      ...[name, n, money(paid), gifts, unknown],
    ]),
    foot: ["In all", sum("n"), money(sum("eur")), sum("gifts"), sum("unknown")],
  };
}

const STAGES: [string, Parameters<typeof requestsOf>[1]][] = [
  ["Requested", "all"],
  ["Confirmed", "confirmed"],
  ["Paid, with money or credit", "paid"],
  ["Took place", "done"],
  ["Confirmed and to come", "ahead"],
  ["Still open", "open"],
  ["Declined by you", "declined"],
  ["Cancelled free of charge", "cancelled"],
  ["Cancelled too late", "late"],
  ["Lapsed", "lapsed"],
  ["Failed through our fault, given back", "failed"],
];

export function requestTable(totals: Totals, period: string): Table {
  const get = (kind: "trial" | "play", what: (typeof STAGES)[number][1]): number =>
    totals[`requests.${kind}.${what}`] ?? 0;
  return {
    id: `requests-${period}`,
    title: "What became of the requests",
    head: ["", "Trial", "Paid session", "In all"],
    rows: STAGES.map(([name, what]) => [
      name,
      what === "paid" ? undefined : get("trial", what),
      get("play", what),
      requestsOf(totals, what),
    ]),
  };
}

export function requestMonths({ months }: Pick<Report, "months">, year: string) {
  return monthsOf(year).map((month) => ({
    month,
    label: shortMonth(month),
    trial: months[month]?.["requests.trial.all"] ?? 0,
    play: months[month]?.["requests.play.all"] ?? 0,
  }));
}

export const leadNames = LEAD_DAYS.map((from, index) => {
  const next = LEAD_DAYS[index + 1];
  if (next === undefined) return `${from} or more`;
  return from === 0 ? `Under ${next}` : `${from} to ${next - 1}`;
});
export const leadCounts = (totals: Totals): number[] =>
  LEAD_DAYS.map((_, index) => totals[`lead.${index}`] ?? 0);

export const leadTable = (totals: Totals, period: string): Table => ({
  id: `days-ahead-${period}`,
  title: "Days from the request to the session",
  head: ["Days", "Requests"],
  rows: leadCounts(totals).map((n, index) => [leadNames[index], n]),
});

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Starts asked for: a row for each weekday from Monday, a column for each hour that is needed. */
export function askedTable(totals: Totals, period: string): Table {
  const at = (day: number, hour: number): number => totals[`asked.${day * 24 + hour}`] ?? 0;
  const days = [1, 2, 3, 4, 5, 6, 0];
  const used = Array.from({ length: 24 }, (_, hour) => hour).filter((hour) =>
    days.some((day) => at(day, hour) > 0),
  );
  const hours =
    used.length === 0
      ? []
      : Array.from({ length: used.at(-1)! - used[0]! + 1 }, (_, index) => used[0]! + index);
  return {
    id: `asked-${period}`,
    title: "Weekdays and hours asked for",
    head: ["", ...hours.map((hour) => `${hour}:00`), "In all"],
    rows: days.map((day) => {
      const row = hours.map((hour) => at(day, hour));
      return [WEEK[day], ...row, row.reduce((sum, n) => sum + n, 0)];
    }),
  };
}

const ago = (since: string | undefined, now: string): string => {
  if (since === undefined) return "not recorded";
  const hours = (Date.parse(now) - Date.parse(since)) / 3_600_000;
  if (hours < 1) return "under an hour";
  return hours < 48 ? plural(Math.floor(hours), "hour") : plural(Math.floor(hours / 24), "day");
};

/** `when`: writes a start in words. */
export const waitingTable = (
  { waiting, now }: Pick<Report, "waiting" | "now">,
  when: (iso: string) => string,
): Table => ({
  id: "waiting",
  title: "Waiting now",
  head: ["Session", "Kind", "Waits for", "Since"],
  rows: waiting.map((one) => [
    when(one.start),
    one.kind === "trial" ? "Trial" : "Paid session",
    one.for === "answer" ? "your answer" : "the money",
    ago(one.since, now),
  ]),
});

export function hostingTable(totals: Totals, period: string, prepareMinutes: number): Table {
  const of = (host: Host) => hostingOf(totals, host, prepareMinutes);
  const all = HOSTS.map(of);
  const sum = (key: "done" | "hoursDone" | "ahead" | "hoursAhead" | "eur"): number =>
    all.reduce((sum, one) => sum + one[key], 0);
  const names: Record<Host, string> = {
    kickoff: `Kick-off (${KICKOFF_MINUTES} minutes assumed)`,
    session: `Whole session (${HOST_HOURS.session} hours)`,
  };
  return {
    id: `hosting-${period}`,
    title: "Sessions you host",
    head: ["", "Done", "Hours done", "To come", "Hours to come", "Host's fee", "Fee for an hour"],
    rows: HOSTS.map((host, index) => {
      const { done, ahead, hoursDone, hoursAhead, eur: fee, perHour } = all[index]!;
      const hour = perHour === undefined ? undefined : money(Math.round(perHour * 100) / 100);
      return [names[host], done, hoursDone, ahead, hoursAhead, money(fee), hour];
    }),
    foot: [
      ...["In all", sum("done"), sum("hoursDone"), sum("ahead"), sum("hoursAhead")],
      ...[money(sum("eur")), undefined],
    ],
  };
}

/** Minutes as "2:05 h". */
export const hoursText = (minutes: number): string =>
  `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, "0")} h`;

const inPeriod = (month: string, period: string): boolean =>
  month === period || month.startsWith(`${period}-`);

/** Sessions one by one, as long as they are kept. */
export const playedTable = (
  { sessions = [] }: Pick<Report, "sessions">,
  period: string,
  when: (iso: string) => string,
): Table => ({
  id: `played-${period}`,
  title: "The latest sessions as played",
  head: [
    "Session",
    "Kind",
    "Players",
    "Booked",
    "Minutes",
    "Deepest floor",
    "Runs from the start",
    "Won",
  ],
  rows: sessions
    .filter(({ month }) => inPeriod(month, period))
    .map((one) => [
      ...[when(one.start), one.kind === "trial" ? "Trial" : "Paid session"],
      ...[one.players, one.seats, one.minutes, one.runs > 0 ? one.floor : undefined],
      ...[one.runs, one.won],
    ]),
});

export const FLOORS = [...Array.from({ length: LAST_HALL + 1 }, (_, floor) => floor), CASTING_HALL];
const floorName = (floor: number): string =>
  floor === 0 ? "Surface" : floor === CASTING_HALL ? "Casting Hall" : `Floor ${floor}`;

/** How deep sessions came, and where parties fell. */
export const floorTable = (totals: Totals, period: string): Table => ({
  id: `floors-${period}`,
  title: "Floors",
  head: ["", "Deepest floor of sessions", "Party fell"],
  rows: FLOORS.map((floor) => [
    ...[floorName(floor), totals[`reached.${floor}`] ?? 0, totals[`fell.${floor}`] ?? 0],
  ]),
});

const BROWSER_NAMES = {
  ...{ chrome: "Chrome", edge: "Edge", firefox: "Firefox", safari: "Safari" },
  other: "Another, or not known",
};
export function healthTable(totals: Totals, period: string): Table {
  const get = (key: TotalKey): number => totals[key] ?? 0;
  const measured = get("played.measured");
  return {
    id: `technical-${period}`,
    title: "Technical health",
    head: ["", "Players"],
    rows: [
      ["Computers that said how they do", measured],
      [`Loaded in ${SLOW_LOAD_SECONDS} seconds or more`, get("played.slowLoads")],
      ["With a poor frame rate", get("played.slowFrames")],
      ...BROWSERS.map((name) => [`Browser: ${BROWSER_NAMES[name]}`, get(`browser.${name}`)]),
    ],
  };
}

/** Percent, never rounded up: 98.96 is not 99. Undefined where there was no stay. */
export const crashFree = (n = 0, failed = 0): number | undefined =>
  n === 0 ? undefined : Math.floor((1000 * (n - failed)) / n) / 10;

const FAILURE_NAMES: Record<FailureKind, string> = {
  start: "The game could not start",
  error: "An error stopped the game",
  graphics: "The picture was lost for good",
  out: "Cut off for over a minute, our side",
  crash: "Our server or the session fell over",
  restart: "Our server was restarted",
  stall: "Our server stood still (fails no stay)",
};

const stayHead = (first: string): string[] => [first, "Stays", "With a failure", "Crash-free, %"];
const stayRow = (name: string, n = 0, failed = 0): Cell[] => [
  name,
  n,
  failed,
  crashFree(n, failed),
];

export function stayMonths({ months }: Pick<Report, "months">, year: string): Table {
  const of = totalsOf(months, year);
  return {
    id: `stays-${year}`,
    title: `Crash-free by month, ${year}`,
    head: stayHead("Month"),
    rows: monthsOf(year).map((month) => {
      const { "stays.n": n, "stays.failed": failed } = months[month] ?? {};
      return stayRow(periodName(month).split(" ")[0]!, n, failed);
    }),
    foot: stayRow(year, of["stays.n"], of["stays.failed"]),
  };
}

/** The latest version first. */
export function stayVersions(totals: Totals, period: string): Table {
  const versions = Object.keys(totals).flatMap((key) => /^version\.(.+)\.n$/.exec(key)?.[1] ?? []);
  const later = (a: string, b: string): number =>
    b.localeCompare(a, "en", { numeric: true, sensitivity: "base" });
  return {
    id: `versions-${period}`,
    title: "Crash-free by version",
    head: stayHead("Version"),
    rows: versions
      .sort(later)
      .map((name) => stayRow(name, totals[`version.${name}.n`], totals[`version.${name}.failed`])),
  };
}

export const failureKinds = (totals: Totals, period: string): Table => ({
  id: `failure-kinds-${period}`,
  title: "Failures by kind",
  head: ["What happened", "People hit"],
  rows: FAILURES.map((kind) => [FAILURE_NAMES[kind], totals[`failures.${kind}`] ?? 0]),
});

/** One by one, the latest first. */
export const failureTable = (
  { failures = [] }: Pick<Report, "failures">,
  period: string,
  when: (iso: string) => string,
): Table => ({
  id: `failures-${period}`,
  title: "The latest failures",
  head: ["Hour", "What happened", "Version", "Browser", "People hit"],
  rows: failures
    .filter(({ at }) => germanDay(Date.parse(at)).startsWith(`${period}-`))
    .map(({ at, kind, version, browser, n }) => [
      ...[when(at), FAILURE_NAMES[kind], version, browser && BROWSER_NAMES[browser], n],
    ]),
});

/** Issued in the period, by the date on the invoice. A cancellation invoice takes its sum back. */
export function invoiceTable(invoices: readonly Invoice[], period: string): Table {
  const issued = invoices.filter(({ issued: day }) => day.startsWith(`${period}-`));
  return {
    id: `invoices-${period}`,
    title: "Invoices issued",
    head: [
      ...["Number", "Issued", "Session on", "Company", "Total"],
      ...["Cancels", "Cancelled by"],
    ],
    rows: issued.map((one) => [
      ...[one.number, one.issued, one.service ?? "", one.company, money(one.total / 100)],
      ...[one.cancels ?? "", one.cancelledBy ?? ""],
    ]),
    foot: [
      ...["In all", "", "", ""],
      money(issued.reduce((sum, { total }) => sum + total, 0) / 100),
      ...["", ""],
    ],
  };
}

export interface Limit {
  title: string;
  value: number;
  limit: number;
  says: string;
}

/** § 19: last year against its limit, and this year against both. */
export function limitsOf(report: Pick<Report, "months" | "settings" | "month" | "from">): Limit[] {
  const year = report.month.slice(0, 4);
  const before = String(Number(year) - 1);
  const [last, running] = [turnoverOf(report, before), turnoverOf(report, year)];
  const { yearBefore, thisYear } = SMALL_BUSINESS;
  const missing = (of: string): string => {
    const unknown = totalsOf(report.months, of)["received.unknown"] ?? 0;
    const cut = report.from?.startsWith(of) ? " The year's first months were given up." : "";
    return unknown > 0
      ? ` At least this much: ${plural(unknown, "payment")} of unknown amount are not in it.${cut}`
      : cut;
  };
  return [
    {
      ...{ title: `${before}, last year`, value: last, limit: yearBefore },
      says: `Decides about ${year}: above it there is no exemption this year.${missing(before)}`,
    },
    {
      ...{ title: `${year}, for next year`, value: running, limit: yearBefore },
      says:
        `Decides about ${Number(year) + 1}. In the first year of a business it may be ` +
        `the limit of that year itself.${missing(year)}`,
    },
    {
      ...{ title: `${year}, this year`, value: running, limit: thisYear },
      says:
        "Above it the exemption ends at once, in the middle of the year. Money counts on the " +
        `day it arrived, as you entered it.${missing(year)}`,
    },
  ];
}

/** What the figures leave out, in words; only what applies. */
export function gapsOf(report: Report, period: string, day: (iso: string) => string): string[] {
  const totals = totalsOf(report.months, period);
  const get = (key: TotalKey): number => totals[key] ?? 0;
  const gaps: string[] = [];
  if (report.since) {
    gaps.push(
      `Counting began on ${day(report.since)}. Sessions deleted before that, and credits you gave ` +
        "or took back before that, are in no figure.",
    );
  }
  if (report.from) {
    gaps.push(`Figures from before ${periodName(report.from)} were given up for want of room.`);
  }
  const paid = get("received.unknown");
  if (paid > 0) {
    gaps.push(
      `Of ${plural(paid, "paid session")} nobody wrote down when it was paid and how much: ` +
        "not in the money received.",
    );
  }
  const worth = get("sessions.unknown") + get("kept.unknown");
  if (worth > 0) {
    gaps.push(
      `Of ${plural(worth, "session")} it is not known what was received (from before 24 December ` +
        "2026): counted, but not in the amounts.",
    );
  }
  const undated = get("requests.undated");
  if (undated > 0) {
    gaps.push(
      `Of ${plural(undated, "request")} the date is not known: counted in the month of the session.`,
    );
  }
  return gaps;
}
