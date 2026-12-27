/**
 * Test money and real money (docs/specs/stripe.md, "Test data once it is live"). Every record that
 * is about money knows which of the two it is: `mode: "live"` is real, and one without it is from
 * the test mode. While payments are live nothing of the test mode counts: at the start of every
 * transaction `setAside` takes it out of what the rest of the service works with, so that no other
 * file has to think of it. What there was stays on record, for the operator to see (`asideOf`).
 *
 * The other way round nothing real is ever set aside: once there is real money, the service refuses
 * the test mode (`hasReal`).
 */
import {
  PRODUCTS,
  discounted,
  noCredits,
  priceOf,
  type Correction,
  type Product,
  type Totals,
} from "@couch-crawl/protocol";
import type { Account, Booking, Data, Database } from "./database";
import { Refusal } from "./refusal";
import { receivedOf } from "./totals";

export type Mode = "test" | "live";
/** How a session was paid in the test mode: with a made-up card, a credit, or marked by hand. */
export type TriedBy = "card" | "credit" | "hand";

export const isReal = ({ mode }: { mode?: "live" }): boolean => mode === "live";

/** It counts as paid only because of the test mode; false again once real money or credit is in it. */
export const isTried = ({ tried, held }: Pick<Booking, "tried" | "held">): boolean =>
  !!tried && held.length === 0;

/** Totals that say how much money or credit there was. All others are true in both modes. */
const MONEY =
  /^((received|corrected|returned|kept|sessions|sold|customers|open|pending|credits)\.|requests\.play\.paid$|trials\.converted$)/;

function setAsideAccount({ credits, worth, ...account }: Account): Account {
  const had = PRODUCTS.some((product) => (credits[product] ?? 0) > 0);
  return {
    ...{ ...account, mode: "live", credits: noCredits() },
    ...(had ? { tried: { credits, ...(worth ? { worth } : {}) } } : {}),
  };
}

const paidByCard = (data: Data, booking: string): boolean =>
  [...data.bills.values()].some(
    (bill) =>
      bill.booking === booking &&
      !isReal(bill) &&
      bill.state === "paid" &&
      bill.method !== "outside" &&
      bill.came !== "refund",
  );

/**
 * A price of 0 is what a credit that was a gift had cost: from 2026-12-24 to 2026-12-26 that alone
 * was kept, and not `byCredit`. (With a discount of 100% it is 0 too, and stays so.)
 */
const isGift = ({ prices }: Booking, product: Product): boolean => prices?.[product] === 0;

function triedBy(data: Data, booking: Booking): TriedBy[] {
  const byCard = paidByCard(data, booking.id);
  const byCredit =
    !!booking.byCredit?.length || booking.held.some((product) => isGift(booking, product));
  // Nobody wrote down how it was paid: the operator should look, so it is not called a card.
  const byHand = !byCard && (!!receivedOf(booking) || !byCredit);
  return [
    ...(byCard ? ["card" as const] : []),
    ...(byCredit ? ["credit" as const] : []),
    ...(byHand ? ["hand" as const] : []),
  ];
}

/** What a credit has paid costs the usual price again, not what was once received for the credit. */
function pricesAgain(booking: Booking): Booking["prices"] {
  const { prices, discount, byCredit = [] } = booking;
  const usual = (product: Product): number =>
    discounted(discount?.normal[product] ?? priceOf(product), discount?.percent ?? 0);
  return (
    prices &&
    Object.fromEntries(
      (Object.entries(prices) as [Product, number | null][]).map(([product, price]) => [
        product,
        price === null || isGift(booking, product) || byCredit.includes(product)
          ? usual(product)
          : price,
      ]),
    )
  );
}

/** Nothing that was paid for it counts any more. A session that is booked stays booked. */
function setAsideBooking(data: Data, booking: Booking): Booking {
  const { held, received, returned, refund, choice, late, confirmed, ...rest } = booking;
  delete rest.byCredit;
  const had = held.length > 0 || !!received || !!returned || !!refund || !!choice || !!late;
  const history = booking.history?.map((step) =>
    step.what === "paid" || step.money || step.credit ? { ...step, test: true as const } : step,
  );
  const prices = pricesAgain(booking);
  const next: Booking = {
    ...{ ...rest, held: [], mode: "live" },
    ...(prices ? { prices } : {}),
    ...(had ? { tried: { by: triedBy(data, booking) } } : {}),
    ...(history ? { history } : {}),
    ...(rest.toTell ? { toTell: { ...rest.toTell, held: [] } } : {}),
  };
  if (booking.state === "requested") delete next.payLimit;
  if (booking.state === "awaiting-payment") {
    const own = [...data.invoices.values()].filter(
      (i) => i.booking === booking.id && !i.cancels && !i.cancelledBy,
    );
    // An invoice of our own never was at Stripe: it asks for real money, and still does.
    if (own.length > 0 && !had) return { ...next, ...(confirmed ? { confirmed } : {}) };
    for (const entry of own) data.invoices.set(entry.number, { ...entry, dropped: true });
    // Nobody gets a real invoice because of a test: the operator confirms it once more.
    next.state = "requested";
    next.noticed = false;
    next.tried ??= { by: [] };
    delete next.payBy;
    delete next.payLimit;
  }
  if (booking.state === "booked" && had) {
    // Nothing can come back, so there is nothing to lose by cancelling. If the lead moves it, it has
    // to be paid, and then these count again.
    const { freeHours, moneyBack } = booking;
    next.tried!.terms = {
      ...(freeHours === undefined ? {} : { freeHours }),
      ...(moneyBack ? { moneyBack } : {}),
    };
    delete next.freeHours;
    delete next.moneyBack;
    delete next.promised;
  }
  return next;
}

function setAsideReports({ reports, bookings }: Data, now: number): void {
  const before = reports.tried ?? { months: {}, corrections: [] };
  for (const [month, totals] of Object.entries(reports.months)) {
    const kept: Totals = (before.months[month] ??= {});
    for (const key of Object.keys(totals) as (keyof Totals)[]) {
      if (!MONEY.test(key)) continue;
      kept[key] = (kept[key] ?? 0) + (totals[key] ?? 0);
      delete totals[key];
    }
    if (Object.keys(kept).length === 0) delete before.months[month];
  }
  const corrections: Correction[] = [...before.corrections, ...(reports.corrections ?? [])];
  reports.tried = { months: before.months, corrections };
  delete reports.corrections;
  reports.live = now;
  // Of a session that was paid in the test mode.
  for (const booking of bookings.values()) delete booking.returning;
}

/** Takes everything of the test mode out of the way. Done once, it finds nothing more to do. */
function setAside(data: Data, now: number): void {
  if (data.reports.live === undefined) setAsideReports(data, now);
  for (const [id, booking] of data.bookings) {
    if (!isReal(booking)) data.bookings.set(id, setAsideBooking(data, booking));
  }
  for (const [email, account] of data.accounts) {
    if (!isReal(account)) data.accounts.set(email, setAsideAccount(account));
  }
  for (const bill of data.bills.values()) {
    if (isReal(bill)) continue;
    // Whose it was is of no more use, and `settle` no longer looks after it.
    delete bill.email;
    delete bill.company;
    delete bill.page;
    delete bill.pdf;
  }
  for (const [booking, refund] of data.refunds) {
    if (isReal(refund) || refund.hand) continue;
    if (refund.done === undefined && !paidByCard(data, booking)) {
      // Perhaps real money is owed: the operator is told, also once booking and account are gone.
      data.refunds.set(booking, { ...refund, hand: true });
    } else if (!data.bookings.has(booking)) {
      // Never paid back, so it would keep somebody's address for good.
      data.refunds.delete(booking);
    }
  }
}

/** Whether anything here is worth real money. */
export function hasReal(data: Data): boolean {
  const { bills, refunds, accounts, bookings, reports } = data;
  return (
    [...bills.values()].some((bill) => isReal(bill) && bill.state !== "void") ||
    [...refunds.values()].some(isReal) ||
    [...accounts.values()].some(
      (a) => isReal(a) && PRODUCTS.some((p) => (a.credits[p] ?? 0) > 0),
    ) ||
    [...bookings.values()].some((b) => isReal(b) && (b.held.length > 0 || !!b.received)) ||
    (reports.live !== undefined &&
      Object.values(reports.months).some((month) => (month["received.n"] ?? 0) > 0))
  );
}

/** Live was tried and left again before there was any real money: credits of the test come back. */
function backToTest(data: Data): void {
  for (const [email, account] of data.accounts) {
    const { tried, ...rest } = account;
    delete rest.mode;
    data.accounts.set(email, { ...rest, ...tried });
  }
  for (const booking of data.bookings.values()) delete booking.mode;
  delete data.reports.live;
  delete data.world;
}

/**
 * The first thing in a transaction. `mode` is that of Stripe; without Stripe it stays what it was
 * last, so that real credits stay real when payments are switched off. Answers with what counts.
 */
export function enter(data: Data, mode: Mode | undefined, now: number): Mode {
  const world = mode ?? data.world ?? "test";
  if (world === "live") {
    data.world = "live";
    setAside(data, now);
  } else if (data.world === "live") {
    // `lambda.ts` looks before it starts; this is for a program that runs on from before.
    if (hasReal(data)) throw new Refusal(503, "real-money");
    backToTest(data);
  }
  return world;
}

/** What the test mode left behind, for the operator. None of it is money. */
export interface Aside {
  credits: { email: string; product: Product; n: number; gifts: number }[];
  /** What would have had to be paid back. `hand`: no test card paid for it, so it may be real. */
  refunds: { email: string; cents: number; hand?: true }[];
}

export function asideOf(data: Data): Aside | undefined {
  if (data.world !== "live") return undefined;
  const credits = [...data.accounts.values()].flatMap(({ email, tried }) =>
    PRODUCTS.flatMap((product) => {
      const n = tried?.credits[product] ?? 0;
      const gifts = (tried?.worth?.[product] ?? []).filter((price) => price === 0).length;
      return n > 0 ? [{ email, product, n, gifts: Math.min(gifts, n) }] : [];
    }),
  );
  const refunds = [...data.refunds.values()]
    .filter((refund) => !isReal(refund) && refund.done === undefined)
    .map(({ email, cents, hand }) => ({ email, cents, ...(hand ? { hand } : {}) }));
  return { credits, refunds };
}

/** The same database, in which every transaction begins with `enter`. */
export function inMode(database: Database, mode: Mode | undefined, now: () => number): Database {
  return {
    atomically: (work) =>
      database.atomically((tx) => {
        tx.enter(mode, now());
        return work(tx);
      }),
    document: (key) => database.document(key),
    get bytes() {
      return database.bytes;
    },
  };
}
