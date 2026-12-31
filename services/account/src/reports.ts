/**
 * The operator's reports (docs/specs/reports.md): the totals of the panel, their settings, and a
 * mail with those of the month that has just ended.
 */
import {
  HOSTS,
  KICKOFF_MINUTES,
  PRODUCTS,
  SMALL_BUSINESS,
  averageOf,
  correctedOf,
  decodeCorrection,
  decodePlayed,
  forKeeping,
  decodeReportSettings,
  hostingOf,
  periodName,
  periodBefore,
  requestsOf,
  sessionsOf,
  soldOf,
  totalsOf,
  turnoverOf,
  type PlayedSession,
  type Product,
  type Report,
  type StayCounts,
  type Totals,
  type UnusedCredits,
} from "@couch-crawl/protocol";
import { afterReport, hearing } from "./faults";
import type { Account, Booking, Database, Tx } from "./database";
import type { MailSender } from "./mail";
import { historyOf } from "./history";
import {
  MAX_CORRECTIONS,
  MAX_LISTED_SESSIONS,
  MAX_PLAYED_PARTS,
  PLAYED_LATE_MS,
  TEST_SESSION_MS,
} from "./limits";
import { Refusal } from "./refusal";
import { endOf, germanDay, isDate, opensAt } from "./times";
import {
  countBooking,
  countCorrections,
  countInto,
  countTests,
  failuresOf,
  monthOf,
  playedOf,
  seatsOf,
  settingsOf,
} from "./totals";

const iso = (time: number): string => new Date(time).toISOString();

function unusedCredits(accounts: Account[]): Record<Product, UnusedCredits> {
  const of = (product: Product): UnusedCredits => {
    const sum = { n: 0, eur: 0, gifts: 0, unknown: 0 };
    for (const { credits, worth } of accounts) {
      const n = credits[product] ?? 0;
      const listed = worth?.[product] ?? [];
      // As in `prices.ts`: a list longer than the count is from a program that did not know of it.
      const known = listed.length > n ? [] : listed;
      sum.n += n;
      sum.unknown += n - known.length;
      sum.gifts += known.filter((price) => price === 0).length;
      sum.eur = Math.round(known.reduce((all, price) => all + price * 100, sum.eur * 100)) / 100;
    }
    return sum;
  };
  return Object.fromEntries(PRODUCTS.map((p) => [p, of(p)])) as Record<Product, UnusedCredits>;
}

function playedSessions(bookings: Booking[], now: number): PlayedSession[] {
  return bookings
    .filter((b) => b.state === "booked" && playedOf(b)?.players && endOf(b) <= now)
    .sort((a, b) => b.start - a.start)
    .slice(0, MAX_LISTED_SESSIONS)
    .map((booking) => {
      const { players, minutes, floor, runs, won } = playedOf(booking)!;
      const { kind, start } = booking;
      const about = { start: iso(start), month: monthOf(start), kind, seats: seatsOf(booking) };
      return { ...about, players, minutes, floor, runs, won };
    });
}

export interface ReportOptions {
  database: Database;
  mail: MailSender;
  operators: string[];
  now: () => number;
  /** The address of the panel, for the mail. */
  panel: string;
}

export class Reports {
  constructor(private readonly options: ReportOptions) {}

  read(): Promise<Report> {
    return this.options.database.atomically((tx) => this.report(tx));
  }

  private report(tx: Tx): Report {
    const now = this.options.now();
    const reports = tx.reports();
    const { months, since, from, mailed, corrections = [] } = reports;
    const bookings = tx.bookings();
    const count = countInto(months);
    for (const booking of bookings) countBooking(booking, bookings, now, count);
    countTests(reports, now, count);
    countCorrections({ corrections, ...(from === undefined ? {} : { from }) }, count);
    const waiting = bookings
      .filter((b) => b.state === "requested" || b.state === "awaiting-payment")
      .sort((a, b) => a.start - b.start)
      .map((booking) => {
        // Since the last step that made it wait: the request, a new time or the confirmation.
        const last = historyOf(booking)
          .filter(({ what, by }) => what !== "moved" || by !== "us")
          .at(-1);
        const at = last?.at;
        return {
          kind: booking.kind,
          for: booking.state === "requested" ? ("answer" as const) : ("payment" as const),
          start: iso(booking.start),
          ...(at === undefined ? {} : { since: iso(at) }),
        };
      });
    return {
      now: iso(now),
      month: monthOf(now),
      ...(since === undefined ? {} : { since: iso(since) }),
      ...(from === undefined ? {} : { from }),
      months,
      waiting,
      sessions: playedSessions(bookings, now),
      failures: failuresOf(reports, bookings),
      credits: unusedCredits(tx.accounts()),
      corrections,
      settings: settingsOf(reports),
      ...(reports.live === undefined ? {} : { live: iso(reports.live) }),
      ...(mailed ? { mailed } : {}),
    };
  }

  /**
   * From the game server: how a session has been played so far. `id` names the counts, which are
   * told again as they grow, also after a restart of that server if it still has them.
   */
  async played(code: string, value: unknown): Promise<void> {
    const { id } = (value ?? {}) as { id?: unknown };
    const played = decodePlayed(value);
    if (typeof id !== "string" || !/^[0-9a-f]{8,32}$/.test(id) || !played) {
      throw new Refusal(400, "bad-request");
    }
    const now = this.options.now();
    await this.options.database.atomically((tx) => {
      const booking = tx
        .bookings()
        .find((b) => b.code === code && (b.state === "booked" || b.state === "failed"));
      if (!booking && this.testPlayed(tx, code, id, forKeeping(played).stays)) return;
      if (!booking || now < opensAt(booking) || now > endOf(booking) + PLAYED_LATE_MS) {
        throw new Refusal(404, "no-booking");
      }
      const { won, ended } = played;
      // Apart from the parts, which can be too many or be given up for want of room.
      const signs = {
        ...booking.signs,
        ...(won > 0 ? { won: true as const } : {}),
        ...(ended === undefined ? {} : { ended }),
      };
      const told = afterReport(hearing({ ...booking, signs }, now), id, played, now);
      const parts = { ...booking.played, [id]: forKeeping(played) };
      if (Object.keys(parts).length > MAX_PLAYED_PARTS) {
        // One in which nobody left the lobby says the least; it may be the new one.
        const idle = Object.keys(parts).find((p) => parts[p]!.runs === 0 && parts[p]!.floor === 0);
        if (idle === undefined || idle === id) {
          tx.putBooking(told);
          return;
        }
        delete parts[idle];
      }
      tx.putBooking({ ...told, played: parts });
    });
  }

  /** Of a test session only the stays are kept. False: there is or was none with this code. */
  private testPlayed(tx: Tx, code: string, id: string, stays: StayCounts | undefined): boolean {
    const reports = tx.reports();
    const test = reports.tests?.[code];
    const now = this.options.now();
    if (!test || now > test.start + TEST_SESSION_MS + PLAYED_LATE_MS) return false;
    const full = !(id in test.parts) && Object.keys(test.parts).length >= MAX_PLAYED_PARTS;
    if (stays && !full) {
      test.parts[id] = stays;
      tx.putReports(reports);
    }
    return true;
  }

  async putSettings(value: unknown): Promise<void> {
    const settings = decodeReportSettings(value);
    if (!settings) throw new Refusal(400, "bad-request");
    await this.options.database.atomically((tx) => {
      const reports = tx.reports();
      // Switched on: the first mail is about the month that is running now.
      const begins = settings.mail && !settingsOf(reports).mail;
      const mailed = { month: periodBefore(monthOf(this.options.now())) };
      tx.putReports({ ...reports, settings, ...(begins ? { mailed } : {}) });
    });
  }

  /** Money paid back, or marked wrongly: added to the others, and nothing else is changed. */
  async correct(value: unknown): Promise<void> {
    const correction = decodeCorrection(value);
    if (!correction) throw new Refusal(400, "bad-request");
    const now = this.options.now();
    const today = germanDay(now);
    const { day } = correction;
    // This year and the last one, as with other turnover.
    if (!isDate(day) || day > today || day < `${Number(today.slice(0, 4)) - 1}-01-01`) {
      throw new Refusal(400, "bad-day");
    }
    await this.options.database.atomically((tx) => {
      const reports = tx.reports();
      const { corrections = [] } = reports;
      // Its answer was lost, and the page has sent it again.
      if (corrections.some(({ id }) => id === correction.id)) return;
      if (corrections.length >= MAX_CORRECTIONS) throw new Refusal(409, "too-many-corrections");
      const added = { ...correction, entered: iso(now) };
      tx.putReports({ ...reports, corrections: [...corrections, added] });
    });
  }

  /** The timer: once a month is over, its report goes out, if that is switched on. Tried once. */
  async mailDue(): Promise<void> {
    const due = await this.options.database.atomically((tx) => {
      const reports = tx.reports();
      const month = periodBefore(monthOf(this.options.now()));
      if (!settingsOf(reports).mail || (reports.mailed?.month ?? "") >= month) return undefined;
      const report = this.report(tx);
      // Written down first: a mail too few is better than one every five minutes.
      tx.putReports({ ...reports, mailed: { month } });
      return { month, report };
    });
    if (!due) return;
    const { month, report } = due;
    const mail = {
      subject: `Wickwardens: report for ${periodName(month)}`,
      text: reportText(report, month, this.options.panel),
    };
    let failed = false;
    for (const operator of this.options.operators) {
      try {
        await this.options.mail.send(operator, mail);
      } catch {
        failed = true;
      }
    }
    if (!failed) return;
    console.error("account: a monthly report could not be mailed");
    await this.options.database.atomically((tx) =>
      tx.putReports({ ...tx.reports(), mailed: { month, failed: true } }),
    );
  }
}

const eur = (amount: number): string =>
  `${amount.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR`;

/** Only where there are any. */
const corrected = (totals: Totals, when: string): string[] =>
  totals["corrected.n"]
    ? [`Corrections of it ${when}: ${eur(correctedOf(totals))} (${totals["corrected.n"]})`]
    : [];

/** The month in words. Sums only: nobody's name or address. */
export function reportText(report: Report, month: string, panel: string): string {
  const totals = totalsOf(report.months, month);
  const year = month.slice(0, 4);
  const ofYear = totalsOf(report.months, year);
  const get = (key: keyof typeof totals): number => totals[key] ?? 0;
  const average = averageOf(totals);
  const sold = soldOf(totals);
  const unknown = get("received.unknown") + sold.unknown + get("kept.unknown");
  const lines = [
    `Report for ${periodName(month)}`,
    "",
    "MONEY",
    `Money received in the month: ${eur(get("received.eur"))} (payments: ${get("received.n")})`,
    ...corrected(totals, "in the month"),
    `Paid sessions of the month: ${sessionsOf(totals)}, worth ${eur(sold.eur)}, host included`,
    ...(average === undefined ? [] : [`On average a session: ${eur(average)}`]),
    `Not paid yet: ${eur(get("open.eur"))} (${get("open.n")})`,
    `Kept after cancellations: ${eur(get("kept.eur"))} (${get("kept.n")})`,
    `Given back as credits: ${get("returned.n")}, worth ${eur(get("returned.eur"))}`,
    ...(unknown > 0
      ? ["Some amounts from before 24 December 2026 are not known: see the panel."]
      : []),
    "",
    ...(report.live ? [`Only real payments, since ${germanDay(Date.parse(report.live))}.`] : []),
    `Money received in ${year} so far: ${eur(ofYear["received.eur"] ?? 0)}`,
    ...corrected(ofYear, `in ${year} so far`),
    ...((ofYear["received.unknown"] ?? 0) > 0
      ? ["At least this much: some payments of this year have no known amount."]
      : []),
    `With turnover you entered yourself: ${eur(turnoverOf(report, year))}. Limits of ` +
      `${SMALL_BUSINESS.source}: ${eur(SMALL_BUSINESS.yearBefore)} for the year before, ` +
      `${eur(SMALL_BUSINESS.thisYear)} for the running year.`,
    SMALL_BUSINESS.note,
    "",
    "REQUESTS MADE IN THE MONTH",
    `${requestsOf(totals, "all")} in all: ${get("requests.trial.all")} for a trial, ` +
      `${get("requests.play.all")} for a paid session`,
    `Confirmed ${requestsOf(totals, "confirmed")}, paid ${requestsOf(totals, "paid")}, ` +
      `took place ${requestsOf(totals, "done")}, declined ${requestsOf(totals, "declined")}, ` +
      `cancelled ${requestsOf(totals, "cancelled") + requestsOf(totals, "late")}, ` +
      `lapsed ${requestsOf(totals, "lapsed")}, failed through our fault ` +
      `${requestsOf(totals, "failed")}, still open ${requestsOf(totals, "open")}`,
    `Trials that took place: ${get("trials.done")}, followed by a paid session: ` +
      `${get("trials.converted")}`,
    "",
    "HOSTING",
    ...HOSTS.map((host) => {
      const hosting = hostingOf(totals, host, report.settings.prepareMinutes);
      const name =
        host === "kickoff" ? `Kick-off (${KICKOFF_MINUTES} minutes assumed)` : "Whole session";
      return `${name}: ${hosting.done + hosting.ahead}, fees ${eur(hosting.eur)}`;
    }),
    "",
    "SESSIONS AS PLAYED",
    ...(get("played.n") > 0
      ? [
          `Reported: ${get("played.n")}, with ${get("played.players")} players on ` +
            `${get("played.seats")} seats and ${get("played.minutes")} minutes played`,
          `Won at least once: ${get("played.wonOnce")}`,
        ]
      : ["None was reported."]),
    "",
    "Payments and corrections entered later for this month are only in the panel.",
    `Everything else, with charts: ${panel}#reports`,
    "You get this mail because it is switched on there.",
  ];
  return lines.join("\n");
}
