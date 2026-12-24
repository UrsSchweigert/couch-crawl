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
  decodeReportSettings,
  hostingOf,
  periodName,
  periodBefore,
  requestsOf,
  sessionsOf,
  soldOf,
  totalsOf,
  turnoverOf,
  type Product,
  type Report,
  type UnusedCredits,
} from "@couch-crawl/protocol";
import type { Account, Database, Tx } from "./database";
import type { MailSender } from "./mail";
import { historyOf } from "./history";
import { Refusal } from "./refusal";
import { countBooking, countInto, monthOf, settingsOf } from "./totals";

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
      sum.eur += known.reduce((all, price) => all + price, 0);
    }
    return sum;
  };
  return Object.fromEntries(PRODUCTS.map((p) => [p, of(p)])) as Record<Product, UnusedCredits>;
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
    const { months, since, from, mailed, ...rest } = tx.reports();
    const bookings = tx.bookings();
    const count = countInto(months);
    for (const booking of bookings) countBooking(booking, bookings, now, count);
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
      credits: unusedCredits(tx.accounts()),
      settings: settingsOf(rest),
      ...(mailed ? { mailed } : {}),
    };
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

/** The month in words. Sums only: nobody's name or address. */
export function reportText(report: Report, month: string, panel: string): string {
  const totals = totalsOf(report.months, month);
  const year = month.slice(0, 4);
  const get = (key: keyof typeof totals): number => totals[key] ?? 0;
  const average = averageOf(totals);
  const sold = soldOf(totals);
  const unknown = get("received.unknown") + sold.unknown + get("kept.unknown");
  const lines = [
    `Report for ${periodName(month)}`,
    "",
    "MONEY",
    `Money received in the month: ${eur(get("received.eur"))} (payments: ${get("received.n")})`,
    `Paid sessions of the month: ${sessionsOf(totals)}, worth ${eur(sold.eur)}, host included`,
    ...(average === undefined ? [] : [`On average a session: ${eur(average)}`]),
    `Not paid yet: ${eur(get("open.eur"))} (${get("open.n")})`,
    `Kept after late cancellations: ${eur(get("kept.eur"))} (${get("kept.n")})`,
    `Given back as credits: ${get("returned.n")}, worth ${eur(get("returned.eur"))}`,
    ...(unknown > 0
      ? ["Some amounts from before 24 December 2026 are not known: see the panel."]
      : []),
    "",
    `Money received in ${year} so far: ${eur(totalsOf(report.months, year)["received.eur"] ?? 0)}`,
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
      `lapsed ${requestsOf(totals, "lapsed")}, still open ${requestsOf(totals, "open")}`,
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
    `Everything else, with charts: ${panel}#reports`,
    "You get this mail because it is switched on there.",
  ];
  return lines.join("\n");
}
