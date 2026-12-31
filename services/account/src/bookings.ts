import { createHmac } from "node:crypto";
import {
  CREDIT_HOURS,
  EARLY_MINUTES,
  FAILED_MINUTES,
  LAPSE_NOTE,
  MONEY_BACK,
  cancelSteps,
  decodeBilling,
  isHost,
  isProduct,
  isSize,
  resultOf,
  waitingSteps,
  waitingWords,
  type Billing,
  type CancelTimes,
  type Credits,
  type Host,
  type Look,
  type Pictures,
  type Product,
  type Size,
  type TeamResult,
} from "@couch-crawl/protocol";
/**
 * Accounts, credits and bookings. Who is asking has been settled before: `email` is the signed-in
 * team lead, and the `operator` methods are only called for an operator.
 */
import type {
  Account,
  Bill,
  Booking,
  Database,
  Kind,
  Opening,
  Step,
  TestSession,
  Tx,
} from "./database";
import {
  checkTold,
  chosen,
  conditionsShown,
  freeUntil,
  isFixed,
  isLate,
  promiseBy,
  stepOf,
  timesOf,
  waitingUntil,
  type Step as Back,
} from "./conditions";
import {
  GAP_MS,
  afterLook,
  hear,
  hearing,
  isLastLook,
  isToJudge,
  verdictOf,
  type Signs,
} from "./faults";
import { discountFor } from "./discounts";
import { goneMail, historyOf, historyView, noted, type StepView } from "./history";
import {
  DAY,
  AUTOMATIC_FREE_AHEAD,
  AUTOMATIC_INVOICES_PER_ACCOUNT,
  AUTOMATIC_TRIALS_IN_ALL,
  AUTOMATIC_TRIALS_PER_ACCOUNT,
  HOUR,
  LIST_MS,
  MAX_CREDITS,
  MAX_OPEN_REQUESTS,
  MAX_UNPAID,
  MIN_PAY_MS,
  REQUESTS_IN_ALL,
  REQUESTS_PER_ACCOUNT,
  START_STEP_MS,
  type Rule,
  TEST_SESSION_MS,
  UNPAID_MS,
  WAKE_MS,
} from "./limits";
import type { CustomerMails } from "./mails";
import { isTried, type TriedBy } from "./mode";
import { guidesWith, type Guides } from "./guides";
import { MailRefused, isZone, toMail, whatText, whenText, type MailSender } from "./mail";
import { picturesView, type BookingPictures, type PicturesView } from "./pictures";
import {
  amountDue,
  centsDue,
  centsOf,
  countCredits,
  discountOf,
  discountText,
  dueOf,
  eurText,
  giveCredit,
  isFree,
  priceIn,
  pricesNow,
  pricesOf,
  productsOf,
  removeCredit,
  shownNow,
  spendCredit,
  takeCredit,
} from "./prices";
import { countWithin, isFull } from "./rate";
import { dueDay, isMoneyBack, markSent, oweMoney, refundViews, type RefundView } from "./refunds";
import { Refusal } from "./refusal";
import type { Came, Payments } from "./stripe/payments";
import type { Secrets } from "./secrets";
import type { Store } from "./store";
import { insisting, render, type TemplateId } from "./templates";
import {
  endOf,
  germanDay,
  hasRoom,
  hostFree,
  hostMs,
  inReach,
  isDate,
  isDueEarly,
  isLive,
  isOpen,
  isReleased,
  lapsesAt,
  lengthMs,
  momentOn,
  noticeAt,
  onGrid,
  opensAt,
  payUntil,
} from "./times";
import { playedOf } from "./totals";

export interface BookingsOptions {
  database: Database;
  /** For the keys of the sessions' controls, and so that no counter holds an address. */
  key: string;
  /** For the operators. */
  mail: MailSender;
  /** For the team leads. */
  mails: CustomerMails;
  /** The how-to guides that go with some of those mails. */
  guides?: Guides;
  secrets: Secrets;
  /** Without one, nothing is paid here: the operator marks bookings as paid. */
  store?: Store | undefined;
  /** Paying through Stripe; then nobody marks a booking as paid by hand. */
  payments?: Payments | undefined;
  /** They get a mail about every request. */
  operators: string[];
  /** Whether requests without a host are confirmed automatically until the operator says otherwise. */
  autoConfirm?: boolean | undefined;
  now: () => number;
  /** The game's address; the session's code is added. */
  site: string;
  accountPage?: string | undefined;
  /** Starts the game server if it is off; without it the server is taken to be running. */
  wake?: (() => Promise<void>) | undefined;
  /** Whether pictures of the sessions can be kept, and are deleted here when they are too old. */
  pictures?: BookingPictures | undefined;
}

export interface BookingView {
  id: string;
  kind: Kind;
  size?: Size;
  host?: Host;
  start: string;
  end: string;
  state: Booking["state"] | "over";
  /** EUR still to pay, while it is requested (before any credit is used) or awaits payment. */
  due?: number;
  /**
   * The operator's discount, on what no credit has paid: EUR without it and with it. `due` has it taken
   * off already.
   */
  discount?: { percent: number; normal: number; price: number };
  /** Some or all of it is paid, by money or credit, while it is still to come. */
  paid?: true;
  /** What of it a credit can still pay, while it is requested. */
  unpaid?: Product[];
  billing?: Billing;
  /** While it is still to come, if cancelling is not free until the start whatever its time is. */
  freeHours?: number;
  /** The last moment at which cancelling is free; missing where there is no such rule. */
  freeUntil?: string;
  /** If the lead cancels it now nothing comes back, or that is how it was cancelled. */
  late?: true;
  /** Until when what comes back, where it can be money (`conditions.ts`). */
  cancelTimes?: CancelTimes<string>;
  /**
   * What cancelling it now brings back of what is paid: `percent` of `cents` as money, or all as
   * credit. Without `cents`: only as credit. `credit`: a part was paid by credit. `until`: the end
   * of the step "full" while it waits for us or for money, when `cancelTimes` do not count yet.
   * Missing where money never comes back, or nothing is paid.
   */
  back?: { step: Back; cents?: number; percent?: number; credit?: true; until?: string };
  /** It fell through and money goes back: until the day `by`, or it went back at `sent`. */
  refund?: { cents: number; percent: number; by: string; sent?: string };
  /** It came back as credit, and the lead can have so many cents instead of it. */
  exchange?: number;
  /** Only while it works or will work. */
  link?: string;
  /** Only for its team lead and only while it is open: opens their controls on the game server. */
  adminKey?: string;
  /** With `adminKey`: it is open for joining, and its booked time has not begun. */
  early?: true;
  /** Only where pictures can be kept. */
  pictures?: PicturesView;
  /** Oldest first. */
  history: StepView[];
  /** Only once its time is over: how far the team got; null if nobody played or counted. */
  result?: TeamResult | null;
  /** Stripe's page to pay on, while it awaits payment. */
  payPage?: string;
  /** It has to be paid by then, or lapsed because it was not; missing where its start is the limit. */
  payBy?: string;
  /**
   * It awaits a payment that is not made through Stripe. For the operator: it is marked as paid by
   * hand. For the lead only where Stripe is switched on.
   */
  byHand?: true;
  /** It was paid before payments were live, in the test mode: that does not count (`mode.ts`). */
  test?: true;
}

export interface OperatorBookingView extends BookingView {
  email: string;
  /** Beside `link`, for a booking with a host: whoever opens it is the host, not a player. */
  hostLink?: string;
  /** How many are kept (`mails.ts`). */
  mails: { sent: number; received: number };
  /**
   * Something was wrong with it, and the operator says whether it comes back. `spent`: money went
   * back for it already, so it cannot. `given`: when the operator last gave the lead something since
   * its start; whoever gives it back has to have seen that.
   */
  look?: Look & { spent?: true; given?: number };
  /**
   * How it was paid in the test mode, if nothing real is in it. Empty: it was not, but it was
   * confirmed then and has to be confirmed again.
   */
  tried?: TriedBy[];
}

export interface AccountView {
  email: string;
  credits: Credits;
  /**
   * Always true. A page opened before #86 that does not find it takes the trial for used and asks
   * for a paid session instead. To be removed once no such page can be open any more.
   */
  trialAvailable: true;
  /** Whether a confirmed request can be paid on the page. */
  payOnline: boolean;
  /** What a request for a paid session gets taken off now, and the last day of that in Germany. */
  discount?: { percent: number; until?: string };
  /** Payments and invoices are Stripe's (#90); missing while they are not. */
  stripe?: true;
  bookings: BookingView[];
}

/** Why a link does not open: `link-waiting` is one whose new time is not confirmed yet. */
export type DeadLink = "not-found" | "link-waiting" | "link-cancelled" | "link-over";

const iso = (time: number): string => new Date(time).toISOString();

const timesView = ({ full, money, credit }: CancelTimes): CancelTimes<string> => ({
  ...(full === undefined ? {} : { full: iso(full) }),
  ...{ money: iso(money), credit: iso(credit) },
});

/** Not yet confirmed and paid: these lapse (`lapsesAt`) and count against the limit. */
const isRequest = ({ state }: Booking): boolean =>
  state === "requested" || state === "awaiting-payment";

/** What of it was paid with money that can go back. */
const paidWithMoney = ({ moneyBack, held, byCredit = [] }: Booking): Product[] =>
  moneyBack ? held.filter((product) => !byCredit.includes(product)) : [];

/** A share of the whole sum, to the nearest cent, half a cent up. */
const centsFor = (booking: Booking, products: Product[], percent = 100): number =>
  Math.round((centsOf(booking, products) * percent) / 100);

const moneyText = (cents: number): string => eurText(cents / 100);

/** What is to be paid, in a mail. */
const dueText = (booking: Booking): string => {
  const discount = discountText(booking, dueOf(booking));
  return `${moneyText(centsDue(booking))}${discount ? ` (${discount})` : ""}`;
};

const FLAT_RATE =
  "What we keep is a flat-rate compensation. You may show that our loss was lower, or that we had " +
  "none: we then keep only the lower amount, or nothing.";

/** Longer than a call may take (30 s on AWS): a mail that is still owed then was cut off. */
const CUT_OFF_MS = 60_000;
/** So often a mail that is owed is tried if the mail service refuses it, 5 minutes apart. */
const MAIL_TRIES = 5;

/** In the mail about one that failed: only what is certain. */
function awayNote({ looks }: Booking): string {
  const minutes = Math.floor((looks?.sure ?? 0) / 60_000);
  // It was there in that time, so the players may well have reached it.
  const doubtful = looks?.spoke || looks?.heard;
  return minutes >= FAILED_MINUTES && !doubtful
    ? `Our game server could not be reached for at least ${minutes} minutes of your booked time.`
    : "";
}

/** Why one is left to the operator though requests are confirmed automatically. */
type Waits = "free" | "trial" | "again" | "trials" | "unpaid" | "invoices" | "deadline" | "payment";

/** What is known of a request before it is written down. */
type Asked = Pick<
  Booking,
  | "id"
  | "email"
  | "kind"
  | "size"
  | "host"
  | "held"
  | "billing"
  | "payLimit"
  | "prices"
  | "discount"
>;

/** The counter for `AUTOMATIC_TRIALS_IN_ALL`. */
const TRIALS = "automatic trials";

const WAITS: Record<Waits, string> = {
  trial: "It was not confirmed automatically: this team lead has another trial that is still open.",
  again:
    "It was not confirmed automatically: another trial of this team lead was, within the last 24 hours.",
  trials:
    `It was not confirmed automatically: ${AUTOMATIC_TRIALS_IN_ALL[0]!.max} trials were, within the ` +
    "last 24 hours, and each one starts the game server.",
  free:
    "It was not confirmed automatically: with a discount of 100% it costs nothing, and this team " +
    `lead already has ${AUTOMATIC_FREE_AHEAD} or more such sessions confirmed and still to come.`,
  unpaid:
    `It was not confirmed automatically: ${MAX_UNPAID} or more sessions of this team lead were, and ` +
    `ended unpaid within the last ${UNPAID_MS / DAY} days.`,
  invoices:
    "It was not confirmed automatically: this team lead has had " +
    `${AUTOMATIC_INVOICES_PER_ACCOUNT[0]!.max} automatic invoices within the last 24 hours.`,
  deadline:
    "It was not confirmed automatically: it is a new time for an unpaid session whose time to pay is " +
    "over, or nearly. If you confirm it, it can be paid until its start.",
  payment:
    "It was not confirmed automatically: no invoice could go out by itself just now. In the " +
    "panel, look at the invoice details and at Stripe.",
};
/** For `payment` where there is no Stripe to look at. */
const WAITS_WITHOUT_STRIPE =
  "It was not confirmed automatically. Payments do not go through Stripe yet, so this waits for you.";

/** In the mail with the payment details. */
const payOn = (page: string): string =>
  `Pay by card on this page of Stripe, our payment provider:\n${page}\n` +
  "Your invoice is there too, as a PDF.";

export class Bookings {
  constructor(private readonly options: BookingsOptions) {
    options.payments?.serve({
      run: (work) => this.run(work),
      came: (tx, bill, at) => this.came(tx, bill, at),
      payable: async (booking, page) =>
        void (await this.tell("payment", booking, { how_to_pay: payOn(page) })),
      told: async (booking, came) => {
        if (came === "paid" && booking.state === "booked") await this.tell("released", booking);
        // It had fallen through before: the same mail once more, now with what came back as credit.
        const mail = came === "credit" ? goneMail(booking) : undefined;
        if (mail) await this.tell(mail, { ...booking, held: productsOf(booking) });
      },
    });
  }

  /** Every look at the bookings first lets those lapse whose time has come. */
  private async run<T>(work: (tx: Tx, settle: () => void) => T, timer = false): Promise<T> {
    let lapsed: Booking[] = [];
    let bills: string[] = [];
    const result = await this.options.database.atomically((tx) => {
      const now = this.options.now();
      // Anew at every try: what was not written did not happen.
      lapsed = [];
      bills = [];
      const settle = (): void => {
        bills.push(...(this.options.payments?.settle(tx, timer) ?? []));
      };
      const lapse = (): void => {
        for (const booking of tx.bookings()) {
          if (!isRequest(booking) || now < lapsesAt(booking)) continue;
          if (now < booking.start) {
            const way = this.options.payments?.release(tx, booking, bills, timer);
            if (way === "asking") continue;
            if (!way) {
              // Without a page to pay on nobody could pay: the time for that begins anew.
              const payBy = payUntil(now, booking.start);
              tx.putBooking({ ...booking, payBy, noticed: false });
              continue;
            }
          }
          lapsed.push(this.oweMail(tx, this.drop(tx, booking, "lapsed"), booking.held));
        }
      };
      lapse();
      const done = work(tx, settle);
      // `work` may have written down that Stripe was not paid.
      lapse();
      settle();
      return done;
    });
    for (const booking of lapsed) {
      await this.tellOwed(booking);
      if (isReleased(booking)) await this.notify(booking, "operator_lapsed");
    }
    // The timer has more to do than to wait for Stripe: it comes to these at its end.
    if (!timer) await this.options.payments?.workOn(bills);
    return result;
  }

  /**
   * Lets what is due lapse, tells of what soon will and forgets what is old (the timer on AWS).
   * Says what there is, the test sessions apart.
   */
  async sweep(): Promise<{ bookings: Booking[]; tests: TestSession[] }> {
    let lapsing: Booking[] = [];
    const pages = new Map<string, string>();
    const found = await this.run((tx) => {
      const now = this.options.now();
      const limit = (b: Booking): number =>
        b.state === "awaiting-payment" ? (b.payBy ?? b.start) : b.start;
      const isNear = (b: Booking): boolean => now >= noticeAt({ ...b, start: limit(b) });
      lapsing = tx.bookings().filter((b) => {
        if (!isRequest(b) || b.noticed || !isNear(b)) return false;
        if (!isDueEarly(b) || b.state === "requested") return true;
        const page = this.options.payments?.pageFor(tx, b);
        if (page) pages.set(b.id, page);
        // While there is no page to pay on it does not lapse either (`run`).
        return !!page;
      });
      for (const booking of lapsing) {
        // With what is known so far: `noticed` is part of how that is told.
        tx.putBooking({ ...booking, noticed: true, history: historyOf(booking) });
      }
      tx.prune(now);
      return { bookings: tx.bookings(), tests: tx.tests() };
    }, true);
    try {
      await this.options.pictures?.purge();
    } catch {
      // The timer comes again.
      console.error("account: old pictures could not be deleted");
    }
    for (const booking of lapsing) {
      const due = booking.state === "awaiting-payment" ? dueText(booking) : "";
      const asWhat = paidWithMoney(booking).length > 0 ? ", as credit or as money" : " as credit";
      // Only where there is something: most who get this have paid nothing yet.
      const back = booking.held.length > 0 ? ` What was paid before comes back${asWhat}.` : "";
      if (due && isDueEarly(booking)) {
        const page = pages.get(booking.id);
        await this.tell("lapsing_unpaid", booking, {
          back_note: back.trim(),
          how_to_pay: payOn(page!),
        });
        await this.notify(booking, "operator_lapsing", {
          missing:
            `It was confirmed automatically and is not paid yet: ${due}. The team lead has been ` +
            "reminded. You do not need to do anything; if you move it, the time to pay begins anew.",
        });
        continue;
      }
      await this.tell("lapsing", booking, {
        missing: due
          ? `It is not paid yet: ${due}.${back}`
          : `We have not confirmed it yet.${back}`,
        next_step: due
          ? "Please pay now. If you have paid already, or do not have the payment details, tell us " +
            "now, so that the link for your players comes in time."
          : "You do not need to do anything now: it is up to us to answer, and we have just been " +
            "reminded of it.",
      });
      await this.notify(booking, "operator_lapsing", {
        missing: due
          ? `It is not paid yet: ${due}. Mark it as paid in the panel once the money is there, or ` +
            "move it to a later time."
          : "You have not confirmed it yet. Confirm it, decline it or move it in the panel.",
      });
    }
    return found;
  }

  /**
   * The timer has asked the game server: `up` says whether it answered; undefined if nobody asked.
   * Then those whose time is over are judged, each once (`faults.ts`), and mails that were cut off go
   * out.
   */
  async watchServer(up: boolean | undefined): Promise<void> {
    let owed: Booking[] = [];
    await this.run((tx) => {
      const now = this.options.now();
      const reports = tx.reports();
      const since = (reports.watchedSince ??= now);
      if (since === now) tx.putReports(reports);
      owed = tx.bookings().filter(({ toTell }) => toTell && now - toTell.at >= CUT_OFF_MS);
      for (const booking of tx.bookings()) {
        const on = booking.state === "booked" && now < endOf(booking);
        if (up !== undefined && (on || isLastLook(booking, now))) {
          // From just before the start on, so that the first minutes are known too.
          if (now >= booking.start - GAP_MS) {
            tx.putBooking({ ...booking, looks: afterLook(booking, up, now) });
          }
        } else if (isToJudge(booking, now, since)) {
          const given = {
            money: isMoneyBack(tx, booking.id),
            other: this.lastGiven(tx, booking) !== undefined,
          };
          const verdict = verdictOf(booking, given);
          const look = typeof verdict === "object" ? { look: verdict } : {};
          const judged = { ...booking, judged: { at: now, ...look } };
          // Without the account there is nobody to give it back to.
          if (verdict !== "failed" || !tx.account(booking.email)) tx.putBooking(judged);
          else owed.push(this.oweMail(tx, this.drop(tx, judged, "failed"), booking.held));
        }
      }
    });
    for (const booking of owed) await this.tellOwed(booking);
  }

  /** When the operator last gave the lead anything since the start: it may have been for this one. */
  private lastGiven(tx: Tx, { email, start }: Booking): number | undefined {
    const { corrections = [] } = tx.reports();
    const back = corrections.filter(({ why }) => why === "paid-back");
    const times = back.map(({ entered }) => Date.parse(entered));
    const last = Math.max(tx.account(email)?.granted ?? -Infinity, ...times);
    return last >= start ? last : undefined;
  }

  /** As it is now: something may have been given since it was judged. */
  private lookOf(tx: Tx, booking: Booking): OperatorBookingView["look"] {
    const look = booking.state === "booked" ? booking.judged?.look : undefined;
    if (!look) return undefined;
    const given = this.lastGiven(tx, booking);
    const more = given !== undefined && !look.doubts.includes("given");
    return {
      ...look,
      ...(more ? { doubts: [...look.doubts, "given" as const] } : {}),
      ...(given === undefined ? {} : { given }),
      ...(isMoneyBack(tx, booking.id) ? { spent: true as const } : {}),
    };
  }

  /**
   * The operator has looked at one that was not clear: it all comes back, or nothing does. `seen`: the
   * `given` that the panel showed.
   */
  async settleLook(id: unknown, back: unknown, seen?: unknown): Promise<BookingView> {
    if (typeof id !== "string" || typeof back !== "boolean") throw new Refusal(400, "bad-request");
    const booking = await this.run((tx) => {
      const found = tx.bookings().find((b) => b.id === id);
      if (!found) throw new Refusal(404, "no-booking");
      // Said twice, or by two at once: only the first counts.
      if (found.state !== "booked" || !found.judged?.look) throw new Refusal(409, "changed");
      if (back && isMoneyBack(tx, id)) throw new Refusal(409, "money-back");
      const given = this.lastGiven(tx, found);
      if (back && given !== undefined && given !== seen) throw new Refusal(409, "given");
      const settled = { ...found, judged: { at: found.judged.at } };
      if (back) return this.oweMail(tx, this.drop(tx, settled, "failed", "us"), found.held);
      tx.putBooking(settled);
      return settled;
    });
    if (back) await this.tellOwed(booking);
    return this.view(booking);
  }

  /** Writes down that the lead has to hear of it, together with what has become of it. */
  private oweMail(tx: Tx, booking: Booking, held: Product[]): Booking {
    const failed = booking.kind === "trial" ? "failed_trial" : "failed";
    const lapsed = isReleased(booking) ? "lapsed_unpaid" : "lapsed";
    const id = booking.state === "lapsed" ? lapsed : failed;
    const owing: Booking = { ...booking, toTell: { id, at: this.options.now(), held } };
    tx.putBooking(owing);
    return owing;
  }

  private async tellOwed({ toTell, ...booking }: Booking): Promise<void> {
    if (!toTell) return;
    const gone = await this.tell(toTell.id, { ...booking, held: toTell.held });
    await this.options.database.atomically((tx) => {
      const found = tx.bookings().find(({ id }) => id === booking.id);
      if (!found?.toTell) return;
      const told = { ...found };
      const { tries = 1 } = found.toTell;
      if (gone || tries >= MAIL_TRIES) delete told.toTell;
      else told.toTell = { ...found.toTell, tries: tries + 1 };
      tx.putBooking(told);
    });
  }

  /** The game server has called about this session. */
  heard(code: string): Promise<void> {
    return this.options.database.atomically((tx) => hear(tx, code, this.options.now()));
  }

  /** Writes down what is seen of a session in its booked time, each thing once. */
  private see(tx: Tx, booking: Booking, more: Signs): void {
    const { signs = {}, state, start } = booking;
    const now = this.options.now();
    if (state !== "booked" || now < start || now >= endOf(booking)) return;
    const news = (Object.keys(more) as (keyof Signs)[]).some((key) => signs[key] !== more[key]);
    if (news) tx.putBooking({ ...booking, signs: { ...signs, ...more } });
  }

  /**
   * Whether a session is running or starts within so many ms. Until its start also one that is not
   * confirmed or paid: that can still happen. And the test sessions.
   */
  isNear(ms: number): Promise<boolean> {
    const now = this.options.now();
    const on = (start: number, end: number): boolean => now >= start - ms && now < end;
    return this.options.database.atomically(
      (tx) =>
        tx
          .bookings()
          .some((b) => isLive(b) && on(b.start, b.state === "booked" ? endOf(b) : b.start)) ||
        tx.tests().some(({ start }) => on(start, start + TEST_SESSION_MS)),
    );
  }

  /**
   * It falls through. `back`: what comes back of what was paid. Where we are the reason it is all of
   * it, as credit at once, and the lead may have the money instead (`exchange`).
   */
  private drop(
    tx: Tx,
    booking: Booking,
    state: "declined" | "cancelled" | "lapsed" | "failed",
    by?: Step["by"],
    back: Back = "credit",
  ): Booking {
    const { start, held, moneyBack } = booking;
    const now = this.options.now();
    // It lapses at its start, whenever somebody looks.
    const unpaid = state === "lapsed" && lapsesAt(booking) < start;
    const at = state === "lapsed" ? (unpaid ? booking.payBy! : start) : now;
    const late = back === "none";
    const paid = paidWithMoney(booking);
    const asMoney = back === "full" || back === "part" ? paid : [];
    const credits = late ? [] : held.filter((product) => !asMoney.includes(product));
    const prices = credits.map((product) => priceIn(booking, product));
    const unknown = prices.filter((price) => price === null).length;
    const eur = centsOf(booking, credits) / 100;
    const returned = { at, n: credits.length, eur, ...(unknown > 0 ? { unknown } : {}) };
    const percent = back === "part" ? moneyBack!.percent : 100;
    const cents = centsFor(booking, asMoney, percent);
    const kept = centsFor(booking, asMoney) - cents;
    const choice = by === "lead" ? [] : paid;
    const dropped = noted(
      booking,
      {
        ...{ ...booking, state },
        ...(late ? { late } : { held: [] }),
        ...(credits.length > 0 ? { returned } : {}),
        ...(cents > 0 ? { refund: { at, cents, kept } } : {}),
        ...(choice.length > 0 ? { choice } : {}),
      },
      {
        at,
        what: state,
        ...(by ? { by } : {}),
        ...(unpaid ? { unpaid } : {}),
        start,
        ...(late ? { late: booking.freeHours! } : {}),
        ...(credits.length > 0 ? { credit: true } : {}),
        ...(cents > 0 ? { money: percent } : {}),
      },
    );
    tx.putBooking(dropped);
    // One that lapses while it waits for us lapses by our silence.
    const unpaidByLead = state === "lapsed" ? booking.state === "awaiting-payment" : by === "lead";
    if (unpaidByLead) this.noteUnpaid(tx, booking);
    // The invoice stands, and so does what was paid.
    if (late) return dropped;
    this.oweCancellation(tx, booking.id);
    if (cents > 0) oweMoney(tx, booking, { cents, percent }, now);
    // Without a limit: paid is paid.
    let account = this.accountOf(tx, booking.email);
    for (const product of credits) {
      account = giveCredit(account, product, priceIn(booking, product));
    }
    if (credits.length > 0) tx.putAccount(account);
    return dropped;
  }

  /** Says nothing about the address to anybody who does not have the key. */
  private requestsOf(email: string): string {
    return createHmac("sha256", this.options.key).update(`requests\n${email}`).digest("hex");
  }

  private keyOf(what: "invoices" | "trials" | "unpaid", email: string): string {
    return createHmac("sha256", this.options.key).update(`${what}\n${email}`).digest("hex");
  }

  /** Those that count for `MAX_UNPAID`: no more than are needed. */
  private unpaidOf(tx: Tx, email: string): number[] {
    const now = this.options.now();
    const kept = tx.counter(this.keyOf("unpaid", email));
    if (!kept || kept.expires <= now) return [];
    return kept.times.filter((at) => now - at < UNPAID_MS).slice(-MAX_UNPAID);
  }

  /** `booking` ends by the lead's doing, or because it was not paid. */
  private noteUnpaid(tx: Tx, booking: Booking): void {
    const { email, payBy, payLimit } = booking;
    const auto = (payBy ?? payLimit) !== undefined;
    if (!auto || !isRequest(booking) || dueOf(booking).length === 0) return;
    const now = this.options.now();
    tx.putCounter(this.keyOf("unpaid", email), {
      times: [...this.unpaidOf(tx, email), now].slice(-MAX_UNPAID),
      expires: now + UNPAID_MS,
    });
  }

  /** The key of the session's controls: the same however often it is asked for. */
  private adminKey({ id }: Booking): string {
    const hmac = createHmac("sha256", this.options.key);
    return hmac.update(`admin\n${id}`).digest("hex").slice(0, 32);
  }

  /** The key of the host's own link; undefined for a booking without a host. */
  private hostKey({ id, host }: Booking): string | undefined {
    if (!host) return undefined;
    const hmac = createHmac("sha256", this.options.key);
    return hmac.update(`host\n${id}`).digest("hex").slice(0, 32);
  }

  /** What opens the controls, while there is a session on the game server or there can be one. */
  private controlsOf(booking: Booking): Pick<BookingView, "adminKey" | "early"> {
    const now = this.options.now();
    if (booking.state !== "booked" || now < opensAt(booking) || now >= endOf(booking)) return {};
    return { adminKey: this.adminKey(booking), ...(now < booking.start ? { early: true } : {}) };
  }

  private link(booking: Booking): string {
    return `${this.options.site}?code=${booking.code}`;
  }

  private view(booking: Booking): BookingView {
    const { id, kind, size, host, start, state, billing } = booking;
    const now = this.options.now();
    const over = state === "booked" && now >= endOf(booking);
    const until = freeUntil(booking);
    const coming = isLive(booking) && now < start;
    const times = coming ? timesOf(booking, now) : undefined;
    const discount = discountOf(booking);
    const pictures = this.options.pictures && picturesView(booking, this.options.now());
    return {
      id,
      kind,
      ...(size ? { size } : {}),
      ...(host ? { host } : {}),
      ...(billing ? { billing } : {}),
      ...(coming && booking.held.length > 0 ? { paid: true } : {}),
      ...(coming && booking.freeHours !== undefined ? { freeHours: booking.freeHours } : {}),
      ...(coming && until !== undefined ? { freeUntil: iso(until) } : {}),
      ...(booking.late || (coming && isLate(booking, now)) ? { late: true } : {}),
      ...(times ? { cancelTimes: timesView(times) } : {}),
      ...(times && booking.held.length > 0 ? { back: this.backView(booking, now) } : {}),
      start: iso(start),
      end: iso(endOf(booking)),
      state: over ? "over" : state,
      ...(state === "awaiting-payment" || (state === "requested" && size)
        ? { due: amountDue(booking) }
        : {}),
      ...(discount ? { discount } : {}),
      ...(state === "requested" && size ? { unpaid: dueOf(booking) } : {}),
      ...((state === "awaiting-payment" && isDueEarly(booking)) || isReleased(booking)
        ? { payBy: iso(booking.payBy!) }
        : {}),
      ...(state === "booked" && !over ? { link: this.link(booking) } : {}),
      ...(isTried(booking) && booking.tried!.by.length > 0 ? { test: true as const } : {}),
      ...(pictures ? { pictures } : {}),
      history: historyView(booking),
      ...(over ? { result: resultOf(playedOf(booking)) ?? null } : {}),
    };
  }

  private backView(booking: Booking, now: number): NonNullable<BookingView["back"]> {
    const step = stepOf(booking, now);
    const percent = step === "full" ? 100 : step === "part" ? booking.moneyBack!.percent : 0;
    const cents = centsFor(booking, paidWithMoney(booking), percent);
    const credit = !!booking.byCredit?.length;
    const waits = booking.state !== "booked" && step === "full";
    return {
      step,
      ...(waits ? { until: iso(waitingUntil(booking, now)) } : {}),
      ...(cents > 0 ? { cents, percent } : {}),
      ...(credit ? { credit: true as const } : {}),
    };
  }

  /** What became of the money of one that fell through. */
  private moneyOf(tx: Tx, booking: Booking): Pick<BookingView, "refund" | "exchange"> {
    const refund = tx.refunds().find((r) => r.booking === booking.id);
    const { choice = [], email } = booking;
    const possible = choice.length > 0 && this.withoutCredits(tx.account(email), booking);
    return {
      ...(refund
        ? {
            refund: {
              ...{ cents: refund.cents, percent: refund.percent, by: dueDay(refund.since) },
              ...(refund.done === undefined ? {} : { sent: iso(refund.done) }),
            },
          }
        : {}),
      ...(possible ? { exchange: centsFor(booking, choice) } : {}),
    };
  }

  /** What was paid for each credit for `product` that the lead can still have as money instead. */
  private offered(tx: Tx, email: string, product: Product): number[] {
    return tx
      .bookings()
      .filter((b) => b.email === email && b.choice?.includes(product))
      .map((b) => priceIn(b, product) ?? 0);
  }

  /**
   * After credits of `account` were used or taken back: no more of them can still be had as money
   * than there are left. Else a credit that comes later, for something else, would stand in for one
   * that was spent. A credit that nobody offered money for goes first, then the oldest offer.
   */
  private closeOffers(tx: Tx, account: Account): void {
    const offers = tx
      .bookings()
      .filter((b) => b.email === account.email && b.choice?.length)
      .sort((a, b) => (b.returned?.at ?? 0) - (a.returned?.at ?? 0));
    const offered = new Map<string, number>();
    for (const booking of offers) {
      const choice = booking.choice!.filter((product) => {
        const price = priceIn(booking, product) ?? 0;
        const key = `${product} ${price}`;
        const n = (offered.get(key) ?? 0) + 1;
        if (n > countCredits(account, product, price)) return false;
        offered.set(key, n);
        return true;
      });
      if (choice.length < booking.choice!.length) tx.putBooking({ ...booking, choice });
    }
  }

  /** The account without the credits that `choice` came back as; undefined if one is used up. */
  private withoutCredits(account: Account | undefined, booking: Booking): Account | undefined {
    let left = account;
    for (const product of booking.choice ?? []) {
      left = left && removeCredit(left, product, priceIn(booking, product) ?? 0);
    }
    return left;
  }

  /**
   * One mail in the operator's words, to an operator or else to the team lead. What was done
   * stands, also when it cannot be sent.
   */
  private async send(
    operator: string | undefined,
    id: TemplateId,
    booking: Booking,
    more: Record<string, string> = {},
  ): Promise<boolean> {
    const to = operator ?? booking.email;
    const { payments } = this.options;
    const { stripe, templates, replyTo, zone } = await this.options.database.atomically((tx) => ({
      stripe: !!payments?.billed(tx, booking.id),
      templates: tx.templates(),
      replyTo: tx.settings()?.replyTo,
      // The reader's own time; an operator whose zone is not known gets the lead's.
      zone: tx.account(to)?.zone ?? tx.account(booking.email)?.zone,
    }));
    const values = {
      ...this.values(booking, stripe),
      cancel_note: this.cancelNote(booking, zone),
      time: whenText(booking.start, zone),
      ...this.deadlineNotes(booking, zone),
      ...more,
    };
    // Words the operator wrote before there was this rule do not leave it out.
    let paying = templates;
    if (payments) paying = insisting(paying, id, "credit_note");
    // Without a bill at Stripe those words may well say themselves how to pay.
    if (stripe) paying = insisting(paying, id, "how_to_pay");
    // Those from before there were deadlines speak of the start.
    if (isDueEarly(booking)) paying = insisting(insisting(paying, id, "pay_by"), id, "lapse_time");
    if (more.waits) paying = insisting(paying, id, "waits");
    const failed = booking.state === "failed";
    const over = booking.late || booking.refund || booking.choice || failed;
    const noted = insisting(paying, id, over ? "credit_note" : "cancel_note");
    // Words from before these were texts of their own would no longer say what to do, or bring the
    // lead's own link.
    const words = insisting(insisting(noted, id, "next_step"), id, "lead_note");
    const mail = toMail(render(words, id, values), replyTo ? { replyTo } : {});
    try {
      if (operator === undefined) {
        await this.options.mails.send(booking, mail, guidesWith(id, this.options.guides ?? {}));
      } else await this.options.mail.send(operator, mail);
    } catch (error) {
      // Not the error: it may repeat the address.
      console.error("account: a booking mail could not be sent");
      return !(error instanceof MailRefused);
    }
    return true;
  }

  /** Until when it has to be paid, and what then. */
  private deadlineNotes(booking: Booking, zone?: string): Record<string, string> {
    const { payBy, start, state } = booking;
    const early = isDueEarly(booking);
    const deadline = whenText(payBy ?? start, zone);
    return {
      deadline,
      pay_by: early
        ? `Please pay by ${deadline}. If it is not paid by then, the session lapses and its time ` +
          "is free for others again."
        : "Please pay before the start time. If it is not paid by the start time, the request lapses.",
      lapse_time: early ? `It lapses on ${deadline}.` : "It lapses at its start.",
      pay_note:
        state === "awaiting-payment"
          ? `To pay: ${dueText(booking)}, by ${deadline}. The link goes out once it is ` +
            "paid. If it is not paid by then, the session lapses."
          : "Nothing is to be paid. The link has gone out.",
    };
  }

  /** Until when cancelling is free, or that it no longer is; nothing where there is no such rule. */
  private cancelNote(booking: Booking, zone?: string): string {
    const { freeHours: hours, state, start } = booking;
    if (hours === undefined) return "";
    if (booking.moneyBack) return this.stepsNote(booking, zone);
    const until = freeUntil(booking)!;
    if (until === start) {
      return (
        `Cancelling is free until the start, ${whenText(until, zone)}, because we moved it: what ` +
        "was paid then comes back as credit."
      );
    }
    const paid = state === "booked";
    if (this.options.now() <= until) {
      const usual = until === start - hours * HOUR;
      const why = usual ? `${hours} hours before the start` : "because we moved it";
      return (
        `Cancelling is free until ${whenText(until, zone)}, ${why}: ` +
        "what was paid then comes back as credit. After that a session that is confirmed and paid " +
        "is binding: nothing comes back if you cancel, and you cannot change its time."
      );
    }
    return paid
      ? `It starts in less than ${hours} hours, so it is binding: nothing comes back if you ` +
          "cancel, and you cannot change its time."
      : `It starts in less than ${hours} hours: once it is confirmed and paid it is binding. ` +
          "Nothing comes back then if you cancel, and you cannot change its time. " +
          "Until then you can withdraw it free of charge.";
  }

  /** The steps that are still ahead of this booking (#115). */
  private stepsNote(booking: Booking, zone?: string): string {
    const now = this.options.now();
    const { state, start, moneyBack, held } = booking;
    const times = timesOf(booking, now)!;
    const { days, percent, hours } = moneyBack!;
    const when = (time: number): string => whenText(time, zone);
    const byCredit = dueOf(booking).length === 0 && paidWithMoney(booking).length === 0;
    const steps = cancelSteps(times, now, when, { byCredit, percent, days });
    const [only] = steps;
    const list =
      steps.length === 1
        ? `What you get back if you cancel: ${only}.`
        : `What you get back if you cancel:\n${steps.map((step) => `- ${step}`).join("\n")}`;
    const partly = !byCredit && booking.byCredit?.length;
    const waits = state !== "booked" && held.length > 0;
    const notes = [
      waits
        ? this.waitingNote(booking, steps, now, when)
        : state !== "booked"
          ? `Until you have paid you can withdraw it at no cost at any time before the start. Then:\n${list}`
          : list,
      partly ? "What was paid by credit comes back as credit." : "",
      !waits && (booking.promised ?? 0) >= now
        ? "We moved it: if the new time does not suit you, you can cancel for everything back " +
          `until ${when(Math.min(booking.promised!, start))}.`
        : "",
      // As the page has it: what is not paid can be moved until its start.
      state === "booked" && !isFixed(booking, now)
        ? `You can ask for another time until ${when(times.money)}, ${hours} hours before the start.`
        : "",
    ];
    return notes.filter(Boolean).join("\n");
  }

  /** Something is paid, and a new time waits for us or the rest for money. `steps`: those after that. */
  private waitingNote(
    booking: Booking,
    steps: string[],
    now: number,
    when: (time: number) => string,
  ): string {
    const { state, start, moneyBack } = booking;
    const { until, once } = waitingWords(state === "requested");
    const full = waitingUntil(booking, now);
    const waiting = waitingSteps({ full: now <= full ? full : undefined, start }, when, {
      byCredit: paidWithMoney(booking).length === 0,
      percent: moneyBack!.percent,
    });
    const lines = (all: string[]): string[] => all.map((step) => `- ${step}`);
    return [`${until}:`, ...lines(waiting), LAPSE_NOTE, once, ...lines(steps)].join("\n");
  }

  /** What became of the money, in the mail about one that fell through. */
  private creditNote(booking: Booking): string {
    const { late, freeHours, held, refund, returned, choice, moneyBack } = booking;
    if (late) {
      const when = `You cancelled it less than ${freeHours} hours before the start, so `;
      return moneyBack
        ? `${when}nothing comes back: the full ${discountOf(booking) ? "reduced " : ""}price is due ` +
            `as a cancellation fee, and an invoice for it stays valid. ${FLAT_RATE}`
        : `${when}what was paid does not come back as credit. An invoice for it stays valid.`;
    }
    if (refund) {
      const part = refund.kept > 0 ? `, ${moneyBack!.percent}% of what you paid with money` : "";
      return [
        `You get back ${moneyText(refund.cents)}${part}, the way you paid, within 14 days.`,
        refund.kept > 0 ? `We keep ${moneyText(refund.kept)}. ${FLAT_RATE}` : "",
        returned ? "What was paid by credit is back in your account as credit." : "",
      ]
        .filter(Boolean)
        .join(" ");
    }
    if (held.length === 0) return "";
    const credit = "What was paid is back in your account as credit.";
    return choice?.length
      ? `${credit} You can have ${moneyText(centsFor(booking, choice))} as money instead: say so ` +
          "on your account page, at this booking, as long as the credit is not used."
      : credit;
  }

  /**
   * The team lead's own link, and when what this mail cannot bring yet comes. That link is the
   * address of the session's controls: it holds no key and asks for the sign-in. The account page
   * has the players' link once a session is booked, and the way to the controls while it runs. The
   * mails about what fell through have no place for this.
   */
  private leadNote(booking: Booking): string {
    const { id, state } = booking;
    const { accountPage } = this.options;
    if (!accountPage || !isLive(booking)) return "";
    const there =
      `Your account page then shows the link for your players too, and from ${EARLY_MINUTES} minutes ` +
      'before the start the button "Open the session" there leads to the controls.';
    if (state === "requested") {
      const when =
        dueOf(booking).length === 0
          ? "We mail you both links when we confirm the session: one for your players, and your " +
            "own to run it."
          : "We mail you your own link, to run the session, when we confirm it, and the link for " +
            "your players once it is paid.";
      return `${when} ${there}`;
    }
    const own =
      "Your link, to run the session (sign in first; do not send it to your players):\n" +
      `${accountPage}?session=${encodeURIComponent(id)}\nThe controls open ${EARLY_MINUTES} minutes before the start`;
    return state === "booked"
      ? `${own}.`
      : `${own}, once the session is paid.\nWe mail you the link for your players once it is ` +
          `paid. ${there}`;
  }

  /** `stripe`: it is paid there. */
  private values(booking: Booking, stripe: boolean): Record<string, string> {
    const { accountPage, store } = this.options;
    const link = this.link(booking);
    const booked = booking.state === "booked";
    return {
      what: whatText(booking),
      account_page: accountPage ?? "",
      link,
      amount: dueText(booking),
      price_note: isFree(booking)
        ? `Nothing is to be paid: ${discountText(booking)}.`
        : booking.size
          ? `Price: ${dueText(booking)}, to be paid once we have confirmed it. ` +
            "Credits on your account are used first."
          : "",
      how_to_pay: store
        ? "Pay on your account page."
        : stripe
          ? "The page to pay on and your invoice are on your account page."
          : "We send you the payment details separately.",
      credit_note: this.creditNote(booking),
      waits: "",
      back_note: "",
      // The same mail goes once more if the money came all the same.
      invoice_note: booking.received ? "" : "You do not need to pay the invoice any more.",
      away_note: awayNote(booking),
      lead_note: this.leadNote(booking),
      // Until it is booked, `lead_note` says when that link comes.
      link_note: booked ? `The link for your players stays the same: ${link}` : "",
    };
  }

  private async tell(
    id: TemplateId,
    booking: Booking,
    more?: Record<string, string>,
  ): Promise<boolean> {
    const [sent] = await Promise.all([
      this.send(undefined, id, booking, more),
      this.wakeFor(booking),
    ]);
    return sent;
  }

  /**
   * One that is confirmed, paid or moved so late that it can be joined soon does not wait for the
   * timer, which comes every 5 minutes.
   */
  private async wakeFor(booking: Booking): Promise<void> {
    const now = this.options.now();
    if (booking.state !== "booked" || now < booking.start - WAKE_MS || now >= endOf(booking))
      return;
    try {
      await this.options.wake?.();
    } catch {
      // The timer tries again.
      console.error("account: the game server could not be started for a session");
    }
  }

  /** A request waits for the operator. */
  private async notify(
    booking: Booking,
    id: TemplateId = "operator_request",
    more: Record<string, string> = {},
  ): Promise<void> {
    const panel = this.options.accountPage?.replace(/account\.html$/, "operator.html") ?? "";
    const percent = discountOf(booking)?.percent;
    const what = `${whatText(booking)}${percent ? `, ${percent}% discount` : ""}`;
    for (const operator of this.options.operators) {
      await this.send(operator, id, booking, { email: booking.email, panel, what, ...more });
    }
  }

  private accountOf(tx: Tx, email: string) {
    const account = tx.account(email);
    if (!account) throw new Refusal(404, "no-account");
    return account;
  }

  /** `zone`: the time zone of the page that asks; kept for the mails if it is a new one. */
  account(email: string, zone?: unknown): Promise<AccountView> {
    return this.run((tx) => {
      const account = this.accountOf(tx, email);
      if (isZone(zone) && zone !== account.zone) tx.putAccount({ ...account, zone });
      return this.accountView(tx, email);
    });
  }

  private accountView(tx: Tx, email: string): AccountView {
    const discount = discountFor(tx, email, this.options.now());
    const { percent, until } = discount ?? {};
    return {
      email,
      credits: this.accountOf(tx, email).credits,
      trialAvailable: true,
      payOnline: !!this.options.store,
      ...(percent ? { discount: { percent, ...(until ? { until } : {}) } } : {}),
      ...(this.options.payments ? { stripe: true as const } : {}),
      bookings: tx
        .bookings()
        .filter((b) => b.email === email)
        .sort((a, b) => a.start - b.start)
        .map((b) => ({
          ...this.view(b),
          ...this.payingFor(tx, b),
          ...this.moneyOf(tx, b),
          ...this.controlsOf(b),
        })),
    };
  }

  private payingFor(tx: Tx, booking: Booking): Pick<BookingView, "payPage" | "byHand"> {
    const { payments } = this.options;
    if (!payments || booking.state !== "awaiting-payment") return {};
    if (!payments.billed(tx, booking.id)) return { byHand: true };
    const payPage = payments.pageFor(tx, booking);
    return payPage ? { payPage } : {};
  }

  /** Before an account is deleted: `shown` as in `checkTold`, if that cancels a session too late. */
  checkDelete(email: string, shown: unknown): Promise<void> {
    return this.run((tx) => {
      const now = this.options.now();
      const late = tx.bookings().some((b) => b.email === email && now < b.start && isLate(b, now));
      if (late) checkTold(shown);
    });
  }

  /** Everything of the account goes; its links are dead at once. */
  async delete(email: string): Promise<void> {
    const mails = await this.run((tx) => {
      const own = new Set(tx.bookings().flatMap((b) => (b.email === email ? [b.id] : [])));
      const gone = tx.mails().filter(({ booking }) => own.has(booking));
      const now = this.options.now();
      // The first of them first: the later ones are counted as those of somebody who came back.
      const mine = tx.bookings().filter((b) => b.email === email);
      for (const booking of mine.sort((a, b) => a.start - b.start)) {
        const { id, start } = booking;
        // Too late to be free: what was billed stands, unless it was for another day.
        const late = booking.late || isLate(booking, now);
        if (start > now) this.oweCancellation(tx, id, late ? germanDay(start) : undefined);
        // For the totals: what was still to come does not take place, on the lead's wish.
        if (isLive(booking) && start > now) {
          this.noteUnpaid(tx, booking);
          const off = { ...booking, state: "cancelled" as const };
          tx.putBooking(late ? { ...off, late: true } : { ...off, held: [] });
        }
        tx.deleteBooking(id, now);
        this.options.pictures?.forget(tx, id);
      }
      // Money that is still due goes back all the same: until then it is known to whom.
      for (const { booking, email: whose, done } of tx.refunds()) {
        if (whose === email && done !== undefined) tx.deleteRefund(booking);
      }
      // As our privacy text says: under a keyed hash, and for a day at most once the account is gone.
      const times = this.unpaidOf(tx, email);
      if (times.length > 0) {
        tx.putCounter(this.keyOf("unpaid", email), { times, expires: now + DAY });
      }
      // Theirs too; an operator who still wants to give it enters it again.
      tx.deleteDiscount(email);
      // What they wrote to us. A discount they gave to another address stays with that one.
      for (const { id, email: whose } of tx.feedback()) if (whose === email) tx.deleteFeedback(id);
      tx.deleteAccount(email);
      return gone;
    });
    await this.options.mails.forget(mails);
  }

  /**
   * Invoices are kept: one for what does not happen has to say so after the booking is gone. One
   * for the day `valid` stands.
   */
  private oweCancellation(tx: Tx, booking: string, valid?: string): void {
    for (const entry of tx.invoices()) {
      if (entry.booking !== booking || entry.cancels || entry.cancelledBy) continue;
      if (valid !== undefined && (entry.service ?? valid) === valid) continue;
      tx.putInvoice({ ...entry, dropped: true });
    }
  }

  private addCredits(tx: Tx, email: string, product: Product, change: number): Credits {
    let account = this.accountOf(tx, email);
    const count = account.credits[product] + change;
    // The ceiling stops no taking back: refunds can leave more than that.
    if (count < 0 || (change > 0 && count > MAX_CREDITS)) throw new Refusal(409, "credit-limit");
    for (let i = 0; i < Math.abs(change); i++) {
      account = change > 0 ? giveCredit(account, product, 0) : takeCredit(account, product);
    }
    tx.putAccount(change > 0 ? { ...account, granted: this.options.now() } : account);
    if (change < 0) this.closeOffers(tx, account);
    tx.count(this.options.now(), change > 0 ? "credits.given" : "credits.taken", Math.abs(change));
    return account.credits;
  }

  private startOf(value: unknown): number {
    const form = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/;
    const start = typeof value === "string" && form.test(value) ? Date.parse(value) : NaN;
    if (!Number.isFinite(start) || !onGrid(start)) throw new Refusal(400, "bad-start");
    return start;
  }

  /** Refuses a start that the rules do not allow beside the other bookings. */
  private check(
    tx: Tx,
    { kind, host, start }: Pick<Booking, "kind" | "host" | "start">,
    own?: string,
    operator = false,
  ): void {
    const now = this.options.now();
    const end = start + lengthMs(kind);
    const opening = tx.opening();
    // The operator may go outside notice and opening times, but not into the past.
    if (operator ? start < now : !inReach(start, now)) throw new Refusal(409, "out-of-reach");
    if (!operator && !isOpen(opening, start, end)) throw new Refusal(409, "closed");
    const others = tx.bookings().filter((b) => b.id !== own);
    if (!hasRoom(others, opening.capacity, start, end)) throw new Refusal(409, "full");
    if (host && !this.hostable(opening, others, host, start, operator)) {
      throw new Refusal(409, "no-host");
    }
  }

  /** The operator is the host: outside the hosting times is theirs to say, two at once is not. */
  private hostable(
    opening: Opening,
    others: Booking[],
    host: Host,
    start: number,
    operator = false,
  ): boolean {
    const end = start + hostMs(host);
    const free = operator || isOpen({ ...opening, windows: opening.hosting }, start, end);
    return free && hostFree(others, start, end);
  }

  /** The starts that could be booked, between `from` and `to`. */
  starts(
    kind: unknown,
    from: unknown,
    to: unknown,
    /** A booking of `email` that is being moved: its own time does not stand in the way. */
    moving?: string | null,
    email?: string,
    /** Only starts at which the host is free too. A moved booking has its own. */
    withHost?: string | null,
  ): Promise<string[]> {
    if (kind !== "trial" && kind !== "play") throw new Refusal(400, "bad-request");
    if (withHost && (!isHost(withHost) || kind !== "play")) throw new Refusal(400, "bad-request");
    const first = Math.ceil(Date.parse(String(from)) / START_STEP_MS) * START_STEP_MS;
    const last = Date.parse(String(to));
    if (!(last >= first - START_STEP_MS) || last - first > LIST_MS) {
      throw new Refusal(400, "bad-request");
    }
    return this.run((tx) => {
      const opening = tx.opening();
      const all = tx.bookings();
      const moved = all.find((b) => b.id === moving && b.email === email);
      const bookings = all.filter((b) => b !== moved);
      const host = moved ? moved.host : withHost ? (withHost as Host) : undefined;
      const now = this.options.now();
      const free: string[] = [];
      for (let start = first; start <= last; start += START_STEP_MS) {
        const end = start + lengthMs(kind);
        if (!inReach(start, now) || !isOpen(opening, start, end)) continue;
        if (host && !this.hostable(opening, bookings, host, start)) continue;
        if (hasRoom(bookings, opening.capacity, start, end)) free.push(iso(start));
      }
      return free;
    });
  }

  /** Refuses one request too many, open or in a day. */
  private checkRequests(tx: Tx, email: string, own?: string): void {
    const open = tx.bookings().filter((b) => b.email === email && b.id !== own && isRequest(b));
    if (open.length >= MAX_OPEN_REQUESTS) throw new Refusal(409, "too-many-requests");
    const now = this.options.now();
    const full = this.requestLimits(email).some(([key, rules]) => isFull(tx, now, key, rules));
    if (full) throw new Refusal(429, "too-many");
  }

  private requestLimits(email: string): [string, Rule[]][] {
    return [
      [this.requestsOf(email), REQUESTS_PER_ACCOUNT],
      ["requests in all", REQUESTS_IN_ALL],
    ];
  }

  private countRequest(tx: Tx, email: string, own?: string): void {
    this.checkRequests(tx, email, own);
    countWithin(tx, this.options.now(), this.requestLimits(email));
  }

  /**
   * Whether `booking`, a request that fits in (`check`), is confirmed without the operator (their
   * word of 2026-12-27): only if they have switched that on, never with a host, and only if all that
   * follows goes by itself. `stripe`: it answers. `again`: it was confirmed before, for another time.
   * Otherwise why it waits for them; undefined where nobody would expect anything else.
   */
  private mayConfirm(
    tx: Tx,
    booking: Asked,
    stripe: boolean,
    again: boolean,
  ): true | Waits | undefined {
    if (!this.isOn(tx) || booking.host) return undefined;
    const now = this.options.now();
    if (booking.kind === "trial") {
      const another = tx
        .bookings()
        .some(
          (b) =>
            b.id !== booking.id &&
            b.email === booking.email &&
            b.kind === "trial" &&
            isLive(b) &&
            now < endOf(b),
        );
      if (another) return "trial";
      if (again) return true;
      const own = this.keyOf("trials", booking.email);
      if (isFull(tx, now, own, AUTOMATIC_TRIALS_PER_ACCOUNT)) return "again";
      return isFull(tx, now, TRIALS, AUTOMATIC_TRIALS_IN_ALL) ? "trials" : true;
    }
    if (isFree(booking)) {
      const ahead = tx
        .bookings()
        .filter(
          (b) =>
            b.id !== booking.id &&
            b.email === booking.email &&
            b.state === "booked" &&
            isFree(b) &&
            now < b.start,
        );
      return ahead.length < AUTOMATIC_FREE_AHEAD || "free";
    }
    if (this.isCovered(tx, booking)) return true;
    if (booking.payLimit !== undefined && booking.payLimit - now < MIN_PAY_MS) return "deadline";
    if (this.unpaidOf(tx, booking.email).length >= MAX_UNPAID) return "unpaid";
    const invoices = this.keyOf("invoices", booking.email);
    if (isFull(tx, now, invoices, AUTOMATIC_INVOICES_PER_ACCOUNT)) return "invoices";
    return (stripe && this.options.payments?.canBill(tx, booking)) || "payment";
  }

  /** Nothing is left to pay with money. */
  private isCovered(tx: Tx, booking: Asked): boolean {
    const { credits } = this.accountOf(tx, booking.email);
    return dueOf(booking).every((product) => credits[product] > 0);
  }

  /** `mayConfirm`, and counts it if so. */
  private isAutomatic(
    tx: Tx,
    booking: Booking,
    stripe: boolean,
    again = false,
  ): true | Waits | undefined {
    const auto = this.mayConfirm(tx, booking, stripe, again);
    if (auto !== true) return auto;
    const now = this.options.now();
    if (booking.kind === "trial") {
      const own = this.keyOf("trials", booking.email);
      const limits: [string, Rule[]][] = [
        [own, AUTOMATIC_TRIALS_PER_ACCOUNT],
        [TRIALS, AUTOMATIC_TRIALS_IN_ALL],
      ];
      if (!again) countWithin(tx, now, limits);
    } else if (!this.isCovered(tx, booking)) {
      const invoices = this.keyOf("invoices", booking.email);
      countWithin(tx, now, [[invoices, AUTOMATIC_INVOICES_PER_ACCOUNT]]);
    }
    return true;
  }

  /**
   * Before a request that may be confirmed automatically, and outside of its transaction: whether
   * Stripe answers. `find` gives what is asked for, and refuses all that is refused later: nobody can
   * make us call Stripe without limit.
   */
  private async stripeAnswers(find: (tx: Tx) => Asked): Promise<boolean> {
    const { payments } = this.options;
    if (!payments) return false;
    const needed = await this.run((tx) => {
      if (!this.isOn(tx)) return false;
      const asked = find(tx);
      if (asked.kind === "trial" || this.mayConfirm(tx, asked, true, false) !== true) return false;
      return !this.isCovered(tx, asked);
    });
    return needed && payments.answers();
  }

  /** The mails about a request: it is confirmed already, or waits for the operator. */
  private async tellAsked(
    booking: Booking,
    auto: true | Waits | undefined,
    received: "received" | "changed" | undefined,
  ): Promise<void> {
    if (auto === true) {
      await this.tellConfirmed(booking);
      const news =
        received === "received"
          ? "It has no host, so it was confirmed automatically."
          : "The team lead asked for this new time. It has no host, so it was confirmed automatically.";
      await this.notify(booking, "operator_confirmed", { news });
      return;
    }
    if (received) await this.tell(received, booking);
    const noStripe = auto === "payment" && !this.options.payments;
    const waits = noStripe ? WAITS_WITHOUT_STRIPE : auto && WAITS[auto];
    await this.notify(booking, "operator_request", waits ? { waits } : {});
  }

  /** What the operator has said counts, and else how the service is set up. */
  private isOn(tx: Tx): boolean {
    return tx.autoConfirm() ?? this.options.autoConfirm ?? false;
  }

  automatic(): Promise<boolean> {
    return this.options.database.atomically((tx) => this.isOn(tx));
  }

  /** For requests from now on: those that wait still wait, and what is confirmed stays so. */
  setAutomatic(on: unknown): Promise<void> {
    if (typeof on !== "boolean") throw new Refusal(400, "bad-request");
    return this.options.database.atomically((tx) => tx.putAutoConfirm(on));
  }

  /** A request: it holds its time, and is confirmed or declined by the operator (`isAutomatic`). */
  async book(
    email: string,
    kind: unknown,
    at: unknown,
    size?: unknown,
    host?: unknown,
    billing?: unknown,
    /** EUR for each thing asked for, as the page showed it. */
    shown?: unknown,
    /** Until how many hours before the start something comes back, as the page showed it. */
    freeHours?: unknown,
  ): Promise<BookingView> {
    if (kind !== "trial" && kind !== "play") throw new Refusal(400, "bad-request");
    // A play session has a size; a trial has neither size nor host.
    const extras =
      kind === "play"
        ? isSize(size) && (host === undefined || isHost(host))
        : size === undefined && host === undefined;
    if (!extras) throw new Refusal(400, "bad-request");
    // A paid session gets an invoice.
    const buyer = kind === "play" ? decodeBilling(billing) : undefined;
    if (kind === "play" && !buyer) throw new Refusal(400, "bad-billing");
    const wanted: Pick<Booking, "size" | "host"> = {
      ...(isSize(size) ? { size } : {}),
      ...(isHost(host) ? { host } : {}),
      ...(buyer ? { billing: buyer } : {}),
    };
    // A page from before a change of prices, or of the discount, must not book at another price than it
    // shows (#91). For good: from here on only the booking says what it costs.
    const priced = (tx: Tx): Pick<Booking, "prices" | "discount"> => {
      if (kind !== "play") return {};
      const products = productsOf(wanted);
      const { percent } = discountFor(tx, email, this.options.now()) ?? {};
      const prices = pricesNow(products, percent);
      if (!shownNow(prices, shown)) throw new Refusal(409, "old-page");
      return { prices, ...(percent ? { discount: { percent, normal: pricesNow(products) } } : {}) };
    };
    // Nor on conditions that it does not show (#100). A trial has none.
    if (kind === "play" && !conditionsShown(freeHours)) throw new Refusal(409, "old-page");
    const start = this.startOf(at);
    const stripe = await this.stripeAnswers((tx) => {
      this.accountOf(tx, email);
      const cost = priced(tx);
      this.check(tx, { kind, start, ...wanted });
      this.checkRequests(tx, email);
      return { id: "", email, kind, held: [], ...wanted, ...cost };
    });
    const { booking, auto } = await this.run((tx) => {
      this.accountOf(tx, email);
      const cost = priced(tx);
      this.check(tx, { kind, start, ...wanted });
      this.countRequest(tx, email);
      const taken = new Set([...tx.bookings(), ...tx.tests()].map(({ code }) => code));
      let code: string;
      do code = this.options.secrets.sessionCode();
      while (taken.has(code));
      const id = this.options.secrets.token();
      const since = this.options.now();
      const made: Booking = {
        id,
        email,
        kind,
        ...wanted,
        ...cost,
        // Where nothing is paid nothing can be kept: cancelling is free, as for a trial.
        ...(kind === "play" && !isFree(cost)
          ? { freeHours: CREDIT_HOURS, moneyBack: { ...MONEY_BACK } }
          : {}),
        start,
        code,
        state: "requested",
        held: [],
        since,
        history: [{ at: since, what: "requested", start }],
      };
      tx.putBooking(made);
      // In the same step: nobody else can take the time, and it is never confirmed by half.
      const auto = this.isAutomatic(tx, made, stripe);
      return { booking: auto === true ? this.confirmIn(tx, made, true) : made, auto };
    });
    await this.tellAsked(booking, auto, "received");
    return this.view(booking);
  }

  /** A booking that may still be changed. Without `email`, anybody's: for the operator. */
  private changeable(tx: Tx, id: string, email?: string): Booking {
    const booking = tx.bookings().find((b) => b.id === id);
    // Another team lead's booking is as good as none.
    if (!booking || (email !== undefined && booking.email !== email)) {
      throw new Refusal(404, "no-booking");
    }
    if (!isLive(booking)) throw new Refusal(409, "cancelled");
    return booking;
  }

  /** One that can get the time `start`; without `email`, from the operator. */
  private movable(tx: Tx, id: string, start: number, email?: string): Booking {
    const found = this.changeable(tx, id, email);
    const now = this.options.now();
    const operator = email === undefined;
    if (now >= found.start) throw new Refusal(409, "started");
    if (!operator && isFixed(found, now)) throw new Refusal(409, "too-late");
    this.check(tx, { ...found, start }, id, operator);
    return found;
  }

  /** The lead's own new time gives no more time to pay than there was: else it is held for ever. */
  private limitOf({ state, payBy, payLimit }: Booking): Pick<Booking, "payLimit"> {
    const limit = state === "awaiting-payment" ? payBy : payLimit;
    return limit === undefined ? {} : { payLimit: limit };
  }

  /**
   * A new time. The team lead's (`email`) has to be confirmed again; the operator's (`email`
   * undefined, see `check`) leaves the state as it is. What was paid stays with the booking, and so
   * do its price and conditions. The lead cannot move it when it is too close (`isFixed`).
   */
  async move(id: string, at: unknown, email?: string): Promise<BookingView> {
    const start = this.startOf(at);
    const operator = email === undefined;
    const stripe =
      !operator &&
      (await this.stripeAnswers((tx) => {
        const found = this.movable(tx, id, start, email);
        this.checkRequests(tx, found.email, id);
        return { ...found, ...this.limitOf(found) };
      }));
    const { booking, was, auto } = await this.run((tx, settle) => {
      const found = this.movable(tx, id, start, email);
      const since = this.options.now();
      if (!operator) this.countRequest(tx, found.email, id);
      // Paid in the test mode only: the lead's new time has to be paid, and has its conditions again.
      const { terms, ...tried } = found.tried ?? { by: [] };
      const again = !operator && terms !== undefined;
      const rest = { ...found, ...(again ? { ...terms, tried } : {}) };
      delete rest.promised;
      // Of the old time.
      delete rest.payBy;
      delete rest.payLimit;
      delete rest.looks;
      delete rest.signs;
      delete rest.played;
      // What we promised stays when the lead asks for yet another time, as long as it lasts.
      const kept = found.moneyBack && (found.promised ?? 0) >= since ? found.promised : undefined;
      const promised = operator ? promiseBy(found, start, since) : kept;
      const moved = noted(
        found,
        {
          ...{ ...rest, start, since, noticed: false },
          ...(promised === undefined ? {} : { promised }),
          ...(operator ? {} : { state: "requested", ...this.limitOf(found) }),
          // Our move does not take the time to pay away.
          ...(operator && found.payBy !== undefined && found.state === "awaiting-payment"
            ? { payBy: payUntil(since, start) }
            : {}),
        },
        {
          ...{ at: since, what: "moved", by: operator ? "us" : "lead", start },
          ...(operator && promised !== undefined ? { freeUntil: Math.min(start, promised) } : {}),
          ...(operator && promised !== undefined && found.moneyBack ? { money: 100 } : {}),
        },
      );
      tx.putBooking(moved);
      const auto = operator
        ? undefined
        : this.isAutomatic(tx, moved, stripe, found.state === "booked");
      if (auto !== true) return { booking: moved, was: found.state, auto };
      // As if we had confirmed it later: an invoice for the old time ends, and there is a new one.
      settle();
      return { booking: this.confirmIn(tx, moved, true), was: found.state, auto };
    });
    if (operator) await this.tell("moved", booking);
    // Somebody who had a link or a price has to know that it waits again.
    else await this.tellAsked(booking, auto, was === "requested" ? undefined : "changed");
    return this.view(booking);
  }

  /**
   * The team lead until the start, the operator until the end. `shown`: what the lead's page said
   * would come back, and they chose (`chosen`).
   */
  async cancel(id: string, email?: string, shown?: unknown): Promise<BookingView> {
    const { booking, paid } = await this.run((tx) => {
      const found = this.changeable(tx, id, email);
      const until = email === undefined ? endOf(found) : found.start;
      if (this.options.now() >= until) throw new Refusal(409, "started");
      const by = email === undefined ? "us" : "lead";
      const back = by === "us" ? "credit" : chosen(found, shown, this.options.now());
      return { booking: this.drop(tx, found, "cancelled", by, back), paid: found.held };
    });
    await this.tell("cancelled", { ...booking, held: paid });
    return this.view(booking);
  }

  /**
   * We cancelled, declined or could not run it, and its lead takes the money instead of the credit,
   * as long as that is not used: never both.
   */
  async exchange(email: string, id: string): Promise<BookingView> {
    const booking = await this.run((tx) => {
      const found = tx.bookings().find((b) => b.id === id && b.email === email);
      if (!found) throw new Refusal(404, "no-booking");
      // The mail about the money says it all, should the first one not be out yet.
      const { choice = [], returned, refund, ...rest } = found;
      delete rest.toTell;
      if (!found.choice) throw new Refusal(409, "changed");
      if (choice.length === 0) throw new Refusal(409, "credit-used");
      const account = this.withoutCredits(tx.account(email), found);
      if (!account) throw new Refusal(409, "credit-used");
      tx.putAccount(account);
      const at = this.options.now();
      const cents = centsFor(found, choice);
      const left = {
        ...{ at, n: 0, eur: 0, ...returned },
        n: (returned?.n ?? 0) - choice.length,
        eur: Math.round((returned?.eur ?? 0) * 100 - cents) / 100,
      };
      const after = noted(
        found,
        {
          ...rest,
          ...(left.n > 0 ? { returned: left } : {}),
          refund: { at, kept: refund?.kept ?? 0, cents: (refund?.cents ?? 0) + cents },
        },
        { at, what: "exchanged", money: 100 },
      );
      tx.putBooking(after);
      oweMoney(tx, found, { cents, percent: 100 }, at);
      return after;
    });
    const mail = goneMail(booking);
    if (mail) await this.tell(mail, booking);
    return this.view(booking);
  }

  /** The operator has sent the money that was due for it by hand. */
  markSent(id: unknown): Promise<void> {
    return this.run((tx) => markSent(tx, id, this.options.now()));
  }

  refunds(): Promise<RefundView[]> {
    return this.run((tx) => refundViews(tx));
  }

  /** The operator's answer to a request, and to a payment. */
  private waiting(tx: Tx, id: unknown, state: Booking["state"]): Booking {
    if (typeof id !== "string") throw new Refusal(400, "bad-request");
    const found = this.changeable(tx, id);
    if (found.state !== state) throw new Refusal(409, "changed");
    return found;
  }

  async confirm(id: unknown): Promise<BookingView> {
    const booking = await this.run((tx) =>
      this.confirmIn(tx, this.waiting(tx, id, "requested"), false),
    );
    await this.tellConfirmed(booking);
    return this.view(booking);
  }

  /**
   * Credits pay what they can; a booking with nothing left to pay is booked. `auto`: without the
   * operator, and then it has to be paid in time (`payUntil`).
   */
  private confirmIn(tx: Tx, { payLimit = Infinity, ...found }: Booking, auto: boolean): Booking {
    let account = this.accountOf(tx, found.email);
    const used = dueOf(found).filter((product) => account.credits[product] > 0);
    const prices = pricesOf(found);
    for (const product of used) {
      const spent = spendCredit(account, product, this.offered(tx, found.email, product));
      account = spent.account;
      prices[product] = spent.price;
    }
    if (used.length > 0) {
      tx.putAccount(account);
      this.closeOffers(tx, account);
      // An invoice from before a new time asks for money that is no longer due.
      this.oweCancellation(tx, found.id);
    }
    const held = [...found.held, ...used];
    const paid = dueOf({ ...found, held }).length === 0;
    if (!paid) this.options.payments?.check(tx);
    const state = paid ? "booked" : "awaiting-payment";
    const since = this.options.now();
    const after: Booking = {
      ...{ ...found, held, state, since, noticed: false },
      ...(auto && !paid ? { payBy: Math.min(payLimit, payUntil(since, found.start)) } : {}),
      ...(found.moneyBack ? { confirmed: found.confirmed ?? since } : {}),
      ...(used.length > 0 ? { byCredit: [...(found.byCredit ?? []), ...used] } : {}),
      ...(found.size ? { prices } : {}),
    };
    const confirmed = noted(found, after, {
      ...{ at: since, what: "confirmed", start: found.start },
      ...(auto ? { auto } : {}),
      ...(paid ? {} : { due: amountDue(after) }),
      ...(used.length > 0 ? { credit: true } : {}),
    });
    tx.putBooking(confirmed);
    return confirmed;
  }

  private async tellConfirmed(booking: Booking): Promise<void> {
    // With Stripe that mail goes out once there is a page to pay on, which may be already. One that
    // has an invoice of our own from before gets no bill there, and so the mail now.
    if (booking.state === "booked") await this.tell("confirmed", booking);
    else if (!(await this.billed(booking))) await this.tell("payment", booking);
  }

  private async billed({ id }: Booking): Promise<boolean> {
    const { payments, database } = this.options;
    return !!payments && database.atomically((tx) => payments.billed(tx, id));
  }

  /** After an invoice of our own was cancelled: what it asked for is now for Stripe to ask. */
  async settle(): Promise<void> {
    await this.run(() => undefined);
  }

  async decline(id: unknown): Promise<BookingView> {
    const { booking, paid } = await this.run((tx) => {
      const found = this.waiting(tx, id, "requested");
      return { booking: this.drop(tx, found, "declined"), paid: found.held };
    });
    await this.tell(goneMail(booking)!, { ...booking, held: paid });
    return this.view(booking);
  }

  /** When the money was there: now, or on the `day` that the operator says, as it is in Germany. */
  private arrived(found: Booking, day: unknown): number {
    const now = this.options.now();
    const today = germanDay(now);
    if (day === undefined || day === today) return now;
    // Not before the request, against slips; money that did come earlier takes two corrections in
    // the reports. If the request was not written down, a year back is allowed.
    const first = germanDay(historyOf(found)[0]?.at ?? now - 365 * DAY);
    if (!isDate(day) || day > today || day < first) throw new Refusal(400, "bad-day");
    return momentOn(day);
  }

  private paidFor(tx: Tx, found: Booking, arrived: number): Booking {
    const at = this.options.now();
    const day = germanDay(arrived);
    const booked = noted(
      found,
      {
        ...{ ...found, held: productsOf(found), state: "booked" },
        received: { at: arrived, eur: amountDue(found) },
        ...(found.size ? { prices: pricesOf(found) } : {}),
      },
      { at, what: "paid", ...(day === germanDay(at) ? {} : { day }) },
    );
    tx.putBooking(booked);
    return booked;
  }

  /** The operator has the money, since `day` if that is not today. */
  async markPaid(id: unknown, day?: unknown): Promise<BookingView> {
    const booking = await this.run((tx) => {
      const found = this.waiting(tx, id, "awaiting-payment");
      if (this.options.payments?.byHand(tx, found.id) === false) throw new Refusal(409, "stripe");
      return this.paidFor(tx, found, this.arrived(found, day));
    });
    await this.tell("released", booking);
    return this.view(booking);
  }

  /** The team lead pays on the page, where there is a store. */
  async pay(email: string, id: unknown): Promise<BookingView> {
    const { store } = this.options;
    if (!store) throw new Refusal(409, "no-shop");
    if (typeof id !== "string") throw new Refusal(400, "bad-request");
    const own = (tx: Tx): Booking => {
      this.changeable(tx, id, email);
      return this.waiting(tx, id, "awaiting-payment");
    };
    const due = await this.run((tx) => dueOf(own(tx)));
    if (!(await store.pay(email, due))) throw new Refusal(402, "not-paid");
    // Refused if it fell through or was paid meanwhile: see `store.ts`.
    const booking = await this.run((tx) => this.paidFor(tx, own(tx), this.options.now()));
    await this.tell("released", booking);
    return this.view(booking);
  }

  /** All that `bill` asked for was paid at Stripe, once. The money is ours whatever it finds. */
  private came(tx: Tx, { booking: id, products, cents }: Bill, at: number): Came {
    const eur = cents / 100;
    const found = tx.bookings().find((b) => b.id === id);
    const account = found && tx.account(found.email);
    const due = found ? dueOf(found) : [];
    const same = due.length === products.length && products.every((p) => due.includes(p));
    if (found && isRequest(found) && same && centsDue(found) === cents) {
      if (found.state === "awaiting-payment") this.paidFor(tx, found, at);
      else {
        // The lead has asked for another time meanwhile: what was paid stays with the booking.
        const paid = {
          ...{ ...found, held: productsOf(found), prices: pricesOf(found) },
          received: { at, eur },
        };
        tx.putBooking(noted(found, paid, { at: this.options.now(), what: "paid" }));
      }
      return "paid";
    }
    if (found && !found.received) tx.putBooking({ ...found, received: { at, eur } });
    else {
      tx.count(at, "received.n", 1);
      tx.count(at, "received.eur", eur);
    }
    // It fell through before the money came: as if it had fallen through just after.
    if (!found || !account || isLive(found) || found.late || found.held.length > 0) return "refund";
    let credited = account;
    for (const product of products) {
      credited = giveCredit(credited, product, priceIn(found, product));
    }
    tx.putAccount(credited);
    const { returned = { at, n: 0, eur: 0 }, ...rest } = found;
    // The mail that follows on this says it all, should the first one not be out yet.
    delete rest.toTell;
    tx.putBooking({
      ...{ ...rest, received: found.received ?? { at, eur } },
      returned: {
        ...returned,
        n: returned.n + products.length,
        eur: Math.round(returned.eur * 100 + cents) / 100,
      },
      ...(found.moneyBack ? { choice: [...(found.choice ?? []), ...products] } : {}),
    });
    return "credit";
  }

  /** What the link's holder may know: when it opens, or why it does not. */
  linked(
    code: string,
  ): Promise<
    { kind: Kind; opens: string; start: string; end: string; open: boolean } | { dead: DeadLink }
  > {
    return this.run((tx) => {
      const booking = tx.bookings().find((b) => b.code === code);
      const now = this.options.now();
      if (!booking) return { dead: "not-found" };
      if (isRequest(booking)) return { dead: "link-waiting" };
      if (booking.state === "failed") return { dead: "link-over" };
      if (booking.state !== "booked") return { dead: "link-cancelled" };
      if (now >= endOf(booking)) return { dead: "link-over" };
      // A page asks here only when the game server has not opened the link for it.
      const away = booking.looks?.up === false;
      this.see(tx, booking, { asked: true, ...(away ? { missed: true } : {}) });
      const { kind, start } = booking;
      const opens = opensAt(booking);
      const times = { opens: iso(opens), start: iso(start), end: iso(endOf(booking)) };
      return { kind, ...times, open: now >= opens };
    });
  }

  /** What the game server needs to open a link; undefined for a link that is dead or never was. */
  session(code: string): Promise<
    | {
        kind: Kind;
        size?: Size;
        opens: string;
        opensIn: number;
        start: string;
        startsIn: number;
        endsIn: number;
        adminKey: string;
        hostKey?: string;
        pictures: Pictures;
      }
    | undefined
  > {
    return this.run((tx) => {
      const found = tx.bookings().find((b) => b.code === code && b.state === "booked");
      const now = this.options.now();
      if (!found || now >= endOf(found)) return undefined;
      const booking = hearing(found, now);
      if (booking !== found) tx.putBooking(booking);
      this.see(tx, booking, { opened: true });
      const hostKey = this.hostKey(booking);
      return {
        ...(hostKey ? { hostKey } : {}),
        kind: booking.kind,
        ...(booking.size ? { size: booking.size } : {}),
        opens: iso(opensAt(booking)),
        start: iso(booking.start),
        // As times from now, so that the game server's clock does not come into it.
        opensIn: Math.max(opensAt(booking) - now, 0),
        startsIn: Math.max(booking.start - now, 0),
        endsIn: endOf(booking) - now,
        adminKey: this.adminKey(booking),
        pictures: this.options.pictures?.stateOf(booking) ?? "none",
      };
    });
  }

  operatorBookings(): Promise<OperatorBookingView[]> {
    return this.run((tx) => {
      const mails = this.options.mails.counts(tx);
      return tx
        .bookings()
        .sort((a, b) => a.start - b.start)
        .map((b) => {
          const view = this.view(b);
          const key = this.hostKey(b);
          const look = this.lookOf(tx, b);
          return {
            ...view,
            ...this.payingFor(tx, b),
            ...this.moneyOf(tx, b),
            ...(b.state === "awaiting-payment" && this.options.payments?.byHand(tx, b.id) !== false
              ? { byHand: true as const }
              : {}),
            // After the "#": no server on the way gets to see it.
            ...(view.link && key ? { hostLink: `${view.link}#host=${key}` } : {}),
            ...(look ? { look } : {}),
            ...(isTried(b) ? { tried: b.tried!.by } : {}),
            email: b.email,
            mails: mails.get(b.id) ?? { sent: 0, received: 0 },
          };
        });
    });
  }

  opening(): Promise<Opening> {
    return this.options.database.atomically((tx) => tx.opening());
  }

  /** Bookings already made stay, also outside the new times. */
  setOpening(opening: Opening): Promise<void> {
    return this.options.database.atomically((tx) => tx.putOpening(opening));
  }

  grant(email: string, product: unknown, change: unknown): Promise<Credits> {
    if (!isProduct(product) || !Number.isInteger(change) || change === 0) {
      throw new Refusal(400, "bad-request");
    }
    return this.options.database.atomically((tx) =>
      this.addCredits(tx, email, product, change as number),
    );
  }
}
