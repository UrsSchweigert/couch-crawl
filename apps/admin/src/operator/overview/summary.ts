/**
 * The words and sums of the operator's overview: what goes on right now, and each table of the panel
 * in a few lines. No DOM, for the tests. Nothing is made up: what is not known is left out or said.
 */
import {
  SIZE_TARIFFS,
  TRIAL_PLAYERS,
  correctedOf,
  periodName,
  requestsOf,
  sessionsOf,
  totalsOf,
  type Phase,
  type Report,
  type Totals,
} from "@couch-crawl/protocol";
import type { TestSession } from "../../account/api";
import { centsText, dayName, timeOfDay } from "../../account/words";
import type {
  Alert,
  Aside,
  Invoice,
  NowSession,
  OperatorBooking,
  Refund,
  ServerNow,
  StripeView,
} from "../api";
import { asideTitle, triedOf } from "../aside";
import { eur, plural } from "../figures";
import { isOverdue, leftOf } from "../refunds";
import { cents, modeText, monthCells, monthName, warningsOf } from "../stripe";
import { PART_NAMES, lineOf, partOf, shortDay, shortTime } from "../table";

/** Everything the page has loaded. */
export interface Found {
  server?: ServerNow | undefined;
  bookings: OperatorBooking[];
  tests?: TestSession[] | undefined;
  refunds?: Refund[] | undefined;
  alerts?: Alert[] | undefined;
  talks?: { waiting: number } | undefined;
  aside?: Aside | undefined;
  stripe?: StripeView | undefined;
  invoices: Invoice[];
  report: Report;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How old the figures are; in steps, so that nobody watches seconds. */
export function ageText(ms: number): string {
  if (ms < 10_000) return "just now";
  if (ms < MINUTE) return `${Math.floor(ms / 10_000) * 10} seconds ago`;
  if (ms < HOUR) return `${plural(Math.floor(ms / MINUTE), "minute")} ago`;
  return `${plural(Math.floor(ms / HOUR), "hour")} ago`;
}
/** From then on the figures say little about now. They are loaded anew every minute. */
export const OLD_MS = 3 * MINUTE;

/** "in 25 minutes"; rounded down, and in hours up to two days. */
export function untilText(ms: number): string {
  if (ms < MINUTE) return "about to begin";
  if (ms < HOUR) return `in ${plural(Math.floor(ms / MINUTE), "minute")}`;
  if (ms < 2 * DAY) return `in ${plural(Math.floor(ms / HOUR), "hour")}`;
  return `in ${plural(Math.floor(ms / DAY), "day")}`;
}

export interface Said {
  title: string;
  text: string;
  tone: "good" | "quiet" | "bad";
}

const today = (iso: string, now: number): boolean =>
  new Date(iso).toDateString() === new Date(now).toDateString();

export function serverText(server: ServerNow | undefined, now: number): Said {
  switch (server?.state) {
    case undefined:
      return { title: "Not known", text: "The game server could not be asked.", tone: "quiet" };
    case "asleep":
      return {
        title: "Asleep",
        text: "It gives no answer, as usual while nobody needs it, so it is most likely off. It wakes by itself about 25 minutes before a session.",
        tone: "quiet",
      };
    case "starting":
      return {
        title: "Starting",
        text: "It does not answer yet. A session is near, so it should be there in a few minutes.",
        tone: "quiet",
      };
    case "unsure":
      return {
        title: "Does not answer",
        text: "A test session is on, but the server may have gone to sleep: it does so after 30 minutes without players.",
        tone: "quiet",
      };
    case "silent":
      return {
        title: "Does not answer",
        text: "A session is on or about to begin, so it should answer.",
        tone: "bad",
      };
    case "awake": {
      const { since, sessions, others, players } = server;
      // The host of a session is no player, though the server counts everybody.
      const n = sessions
        ? sessions.reduce((sum, one) => sum + one.players, others?.players ?? 0)
        : players;
      const words = [
        `${n === 0 ? "No player is" : n === 1 ? "1 player is" : `${n} players are`} connected.`,
      ];
      if (since) {
        const when = today(since, now)
          ? timeOfDay(since)
          : `${shortDay(since)}, ${timeOfDay(since)}`;
        words.push(`Awake since ${when}.`);
      }
      if (others) {
        words.push(
          `${plural(others.n, "other session")} open that ${others.n === 1 ? "is" : "are"} no booking, with ${plural(others.players, "player")}.`,
        );
      }
      return { title: "Awake", text: words.join(" "), tone: "good" };
    }
  }
}

const PHASES: Record<Phase, string> = {
  lobby: "In the lobby, not started yet",
  running: "Playing",
  paused: "Paused",
  over: "The run is over",
  ended: "Ended by the team lead, or its time is up",
};

export interface Running {
  title: string;
  who: string;
  time: string;
  /** Missing where it is not known. */
  players?: string;
  phase: string;
}

/** "Play, 6 to 7"; for whom. */
const nameOf = (booking: OperatorBooking, now: number): { title: string; who: string } => {
  const { session, company, contact } = lineOf(booking, undefined, now);
  return { title: session, who: company || contact };
};
const seatsOf = ({ size }: OperatorBooking): number =>
  size ? SIZE_TARIFFS[size].seats : TRIAL_PLAYERS;

function inside(server: ServerNow | undefined, id: string, seats: number) {
  if (server?.state !== "awake") {
    return { phase: server ? "The game server does not answer" : "Who is in it is not known" };
  }
  const { sessions } = server;
  if (!sessions) return { phase: "Who is in it is not known" };
  const there: NowSession | undefined = sessions.find((one) => one.id === id);
  if (!there) return { players: `0 of ${seats}`, phase: "Not open on the game server right now" };
  const { players, phase, host } = there;
  return {
    players: `${players} of ${seats}`,
    phase: PHASES[phase] + (host ? ". The host is there" : ""),
  };
}

/** Also not those that have ended since the figures were loaded. */
const ongoingOf = (bookings: readonly OperatorBooking[], now: number): OperatorBooking[] =>
  bookings.filter((b) => partOf(b, now) === "ongoing" && now < Date.parse(b.end));

/** Those that players have joined before their booked time. */
function earlyOf(server: ServerNow | undefined, bookings: readonly OperatorBooking[], now: number) {
  const open = server?.state === "awake" ? (server.sessions ?? []) : [];
  return bookings.filter(
    ({ id, state, start }) =>
      state === "booked" && now < Date.parse(start) && open.some((one) => one.id === id),
  );
}

/** Booked sessions whose time is on or that have been joined, then the operator's own tests. */
export function runningOf({ server, bookings, tests = [] }: Found, now: number): Running[] {
  const until = (end: string): string => `until ${timeOfDay(end)}`;
  return [
    ...[...ongoingOf(bookings, now), ...earlyOf(server, bookings, now)]
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
      .map((booking) => ({
        ...nameOf(booking, now),
        time:
          now < Date.parse(booking.start)
            ? `begins at ${timeOfDay(booking.start)}`
            : until(booking.end),
        ...inside(server, booking.id, seatsOf(booking)),
      })),
    ...tests
      .filter(({ end }) => now < Date.parse(end))
      .map(({ id, end }) => ({
        ...{ title: "Test session", who: "Your own, no booking", time: until(end) },
        ...inside(server, id, SIZE_TARIFFS.full.seats),
      })),
  ];
}

/** The next confirmed session, and how many more are confirmed. */
export function nextOf(bookings: readonly OperatorBooking[], now: number) {
  const [next, ...more] = bookings
    .filter(({ state, start }) => state === "booked" && Date.parse(start) > now)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  if (!next) return undefined;
  return {
    ...nameOf(next, now),
    when: `${shortDay(next.start)}, ${shortTime(next)}`,
    until: untilText(Date.parse(next.start) - now),
    more: more.length,
  };
}

/** One table of the panel in short; the whole card leads there. */
export interface Card {
  id: string;
  title: string;
  /** The one number or word that says most. */
  main: string;
  lines: string[];
  /** Figures with their names, by month or year. */
  groups?: { title: string; facts: [name: string, value: string][] }[];
  /** Something is to be done there. */
  warn?: string;
  href: string;
}

const PANEL = "operator.html";
const NEWEST_MONTHS = 2;
/** The columns of the panel's table (`monthCells`), after the month. */
const MONTH_FACTS = ["Invoiced", "Of it open", "Paid", "Went back", "Stripe's fees", "Left"];

function futureCard(all: OperatorBooking[]): Card {
  const of = (state: OperatorBooking["state"]) => all.filter((b) => b.state === state);
  const [asked, unpaid, sure] = [of("requested"), of("awaiting-payment"), of("booked")];
  const open = unpaid.reduce((sum, { due = 0 }) => sum + due, 0);
  return {
    ...{ id: "future", title: PART_NAMES.future, main: String(all.length) },
    lines: [
      ...(sure.length > 0 ? [`${sure.length} confirmed`] : []),
      ...(unpaid.length > 0 ? [`${unpaid.length} awaiting payment, ${eur(open)} open`] : []),
      ...(all.length === 0 ? ["No request and no booking."] : []),
    ],
    ...(asked.length > 0
      ? { warn: `${asked.length} ${asked.length === 1 ? "waits" : "wait"} for your answer` }
      : {}),
    href: `${PANEL}#future`,
  };
}

const ENDS = [
  ["over", "over"],
  ["cancelled", "cancelled"],
  ["declined", "declined"],
  ["lapsed", "lapsed"],
  ["failed", "failed, our fault"],
] as const;

function archivedCard(all: OperatorBooking[]): Card {
  const parts = ENDS.map(([state, word]) => [all.filter((b) => b.state === state).length, word]);
  const words = parts.filter(([n]) => n !== 0).map(([n, word]) => `${n} ${word}`);
  return {
    ...{ id: "archived", title: PART_NAMES.archived, main: String(all.length) },
    lines: [words.join(", ") || "Nothing yet."],
    href: `${PANEL}#archived`,
  };
}

function stripeCard({ mode, months, bills, fetched }: StripeView): Card {
  const [newest] = months;
  // As the panel counts them.
  const needed = bills.filter((b) => warningsOf(b).length > 0 && b.came !== "credit").length;
  return {
    ...{ id: "stripe", title: "Payments through Stripe" },
    main: newest
      ? `${cents(newest.paid.cents)} paid in ${monthName(newest.month)}`
      : "No invoice yet",
    lines: [
      modeText(mode),
      ...(fetched ? [`Stripe was last asked on ${shortDay(fetched)}, ${timeOfDay(fetched)}.`] : []),
    ],
    groups: months.slice(0, NEWEST_MONTHS).map((sums) => {
      const [title = "", ...values] = monthCells(sums);
      return { title, facts: values.map((value, i) => [MONTH_FACTS[i]!, value]) };
    }),
    ...(needed > 0
      ? { warn: `${needed} ${needed === 1 ? "invoice needs" : "invoices need"} a look` }
      : {}),
    href: `${PANEL}#stripe`,
  };
}

function refundCard(refunds: Refund[], now: number): Card {
  const due = refunds.filter(({ done }) => !done).sort((a, b) => a.by.localeCompare(b.by));
  const late = due.filter((refund) => isOverdue(refund, now)).length;
  const [first] = due;
  const sum = due.reduce((all, refund) => all + leftOf(refund), 0);
  return {
    ...{ id: "refunds", title: "Money to pay back" },
    main: first ? centsText(sum) : "Nothing",
    lines: first ? [`For ${plural(due.length, "session")}, the first by ${dayName(first.by)}`] : [],
    ...(late > 0 ? { warn: `${late} overdue` } : {}),
    // The part is not in the panel while there is nothing.
    href: first ? `${PANEL}#refunds` : PANEL,
  };
}

function asideCards({ bookings, aside }: Found): Card[] {
  const { credits = [], refunds = [] } = aside ?? {};
  const sessions = triedOf(bookings).length;
  const n = credits.reduce((sum, credit) => sum + credit.n, 0);
  const title = asideTitle(sessions, n, refunds.length);
  if (!title) return [];
  const [name = "", what = ""] = title.split(": ");
  return [{ id: "aside", title: name, main: what, lines: [], href: `${PANEL}#aside` }];
}

function reportCard(report: Report): Card {
  const { month, months, credits } = report;
  const year = month.slice(0, 4);
  const moneyOf = (totals: Totals): string =>
    eur((totals["received.eur"] ?? 0) + correctedOf(totals));
  const group = (period: string): NonNullable<Card["groups"]>[number] => {
    const totals = totalsOf(months, period);
    return {
      title: periodName(period),
      facts: [
        ["Requests", String(requestsOf(totals, "all"))],
        ["Paid sessions held", String(sessionsOf(totals, ["done"]))],
        ["Trials held", String(totals["trials.done"] ?? 0)],
        ["Money received", moneyOf(totals)],
      ],
    };
  };
  const unused = Object.values(credits).reduce((sum, { n }) => sum + n, 0);
  return {
    ...{ id: "reports", title: "Reports" },
    main: `${moneyOf(totalsOf(months, month))} received this month`,
    lines: [unused > 0 ? `${plural(unused, "credit")} not used yet` : "No unused credits"],
    groups: [group(month), group(year)],
    href: `${PANEL}#reports`,
  };
}

/** Our own, from before Stripe wrote them, or without it. */
function invoiceCards(invoices: Invoice[]): Card[] {
  if (invoices.length === 0) return [];
  const owed = invoices.filter(({ needsCancellation }) => needsCancellation).length;
  const unsent = invoices.filter(({ sent }) => !sent).length;
  return [
    {
      ...{ id: "invoices", title: "Our own invoices", main: String(invoices.length) },
      lines: ["Without those that Stripe writes."],
      ...(owed + unsent > 0
        ? {
            warn: [
              owed > 0 ? `${owed} to be cancelled` : "",
              unsent > 0 ? `${unsent} not sent` : "",
            ]
              .filter(Boolean)
              .join(", "),
          }
        : {}),
      href: `${PANEL}#settings`,
    },
  ];
}

/** Mails to the public address. */
const talksCard = ({ waiting }: { waiting: number }): Card => ({
  ...{ id: "talks", title: "Mails", main: waiting === 0 ? "All answered" : String(waiting) },
  lines: [],
  ...(waiting > 0 ? { warn: `${waiting === 1 ? "Waits" : "Wait"} for your answer` } : {}),
  href: `${PANEL}#mails`,
});

/** Every table of the panel, in its order there. */
export function cardsOf(found: Found, now: number): Card[] {
  const { bookings, stripe, refunds = [], report, invoices } = found;
  const of = (part: ReturnType<typeof partOf>) => bookings.filter((b) => partOf(b, now) === part);
  const looks = bookings.filter(({ look }) => look).length;
  const running = ongoingOf(bookings, now).length;
  return [
    futureCard(of("future")),
    {
      ...{ id: "ongoing", title: PART_NAMES.ongoing, main: String(running) },
      lines: [running === 0 ? "No session is running." : "Listed above."],
      href: `${PANEL}#ongoing`,
    },
    archivedCard(of("archived")),
    ...(looks > 0
      ? [
          {
            ...{ id: "looks", title: "Did these sessions fail?", main: String(looks), lines: [] },
            ...{ warn: "Your decision is needed", href: `${PANEL}#looks` },
          },
        ]
      : []),
    ...(found.talks ? [talksCard(found.talks)] : []),
    refundCard(refunds, now),
    ...(stripe ? [stripeCard(stripe)] : []),
    ...asideCards(found),
    ...invoiceCards(invoices),
    reportCard(report),
  ];
}
