/**
 * Money that goes back to a team lead (#115). This program sends none: it writes down what is due,
 * to whom and until when, and the operator sends it, in Stripe's dashboard or, for what was not
 * paid there, by hand. Stripe says itself when money has gone back; by hand the operator does.
 */
import { createHash } from "node:crypto";
import type { Bill, Booking, Refund, Tx } from "./database";
import { MAX_CORRECTIONS } from "./limits";
import { Refusal } from "./refusal";
import { germanDay, germanDayAfter } from "./times";

/** Within so many days of the cancellation it has to be back. */
const REFUND_DAYS = 14;

export interface RefundView {
  booking: string;
  email: string;
  company?: string;
  /** Of the session. */
  start: string;
  cents: number;
  percent: number;
  since: string;
  /** The last day for it, in Germany: "2027-01-04". */
  by: string;
  /** Cents that Stripe says have gone back. */
  sent?: number;
  /** All of it has gone back. */
  done?: string;
  /** Of the invoice at Stripe, and its page in the dashboard. */
  number?: string;
  dashboard?: string;
  /** The payer's bank disputes the payment: sending money now could pay it back twice. */
  disputed?: true;
  /** It was not paid through Stripe: the operator says when it was sent. */
  byHand?: true;
}

const iso = (time: number): string => new Date(time).toISOString();

/** The bills whose money was for this booking; not one that found nothing to pay for. */
const billsOf = (tx: Tx, booking: string): Bill[] =>
  tx.bills().filter((b) => b.booking === booking && b.state === "paid" && b.came !== "refund");
const atStripe = ({ method }: Bill): boolean => method !== "outside";
/** What has gone back, by a refund or by the payer's bank, or was never paid. */
const sentOf = (bills: Bill[]): number =>
  bills.reduce(
    (sum, { refunded = 0, taken = 0, reduced = 0 }) => sum + refunded + taken + reduced,
    0,
  );

/** Money went back for it or is due, or the payer's bank disputes it: a credit would be too much. */
export const isMoneyBack = (tx: Tx, booking: string): boolean => {
  const bills = billsOf(tx, booking);
  const disputed = bills.some(({ dispute }) => dispute && dispute !== "won");
  return disputed || sentOf(bills) > 0 || !!refundOf(tx, booking);
};

const refundOf = (tx: Tx, booking: string): Refund | undefined =>
  tx.refunds().find((refund) => refund.booking === booking);

/** Money is due for `booking`, on top of what may be due for it already. */
export function oweMoney(
  tx: Tx,
  { id, email, billing, start }: Booking,
  { cents, percent }: Pick<Refund, "cents" | "percent">,
  now: number,
): void {
  const before = refundOf(tx, id);
  tx.putRefund({
    ...{ booking: id, email, percent, start, since: now },
    ...(billing ? { company: billing.company } : {}),
    cents: cents + (before?.cents ?? 0),
  });
}

/** What Stripe has said of refunds is all that counts for what was paid there. */
export function followRefunds(tx: Tx, now: number): void {
  for (const { done, ...due } of tx.refunds()) {
    const bills = billsOf(tx, due.booking);
    if (!bills.some(atStripe)) continue;
    const covered = sentOf(bills) >= due.cents;
    if (covered === (done !== undefined)) continue;
    // A refund can fail later: then it is due again.
    tx.putRefund({ ...due, ...(covered ? { done: now } : {}) });
  }
}

/** The operator has sent what was not paid through Stripe. */
export function markSent(tx: Tx, booking: unknown, now: number): void {
  const found = typeof booking === "string" ? refundOf(tx, booking) : undefined;
  if (!found) throw new Refusal(404, "no-booking");
  if (billsOf(tx, found.booking).some(atStripe)) throw new Refusal(409, "stripe");
  // Said twice, it was sent once.
  if (found.done !== undefined) return;
  if (!addCorrection(tx, `${found.booking}\n${found.cents}`, -found.cents, now))
    throw new Refusal(409, "too-many-corrections");
  tx.putRefund({ ...found, done: now });
}

/** Changes the money received in the reports, on today's day. False if there is no room for it. */
export function addCorrection(tx: Tx, about: string, cents: number, now: number): boolean {
  const reports = tx.reports();
  const { corrections = [] } = reports;
  if (corrections.length >= MAX_CORRECTIONS) return false;
  const id = createHash("sha256").update(`${corrections.length}\n${about}`);
  const added = {
    id: id.digest("hex").slice(0, 32),
    day: germanDay(now),
    cents,
    why: cents < 0 ? ("paid-back" as const) : ("other" as const),
    entered: iso(now),
  };
  tx.putReports({ ...reports, corrections: [...corrections, added] });
  return true;
}

/** Those still to be sent first, the most urgent on top. */
export function refundViews(tx: Tx): RefundView[] {
  return tx
    .refunds()
    .sort((a, b) => Number(!!a.done) - Number(!!b.done) || a.since - b.since)
    .map(({ booking, email, company, start, cents, percent, since, done }) => {
      const bills = billsOf(tx, booking);
      const bill = bills.find(atStripe);
      const sent = sentOf(bills);
      const disputed = bills.some(({ dispute }) => dispute && dispute !== "won");
      return {
        ...{ booking, email, start: iso(start), cents, percent, since: iso(since) },
        by: dueDay(since),
        ...(company ? { company } : {}),
        ...(sent ? { sent } : {}),
        ...(done ? { done: iso(done) } : {}),
        ...(bill?.number ? { number: bill.number } : {}),
        ...(bill?.invoice ? { dashboard: dashboardOf(bill, bill.invoice) } : {}),
        ...(disputed ? { disputed: true as const } : {}),
        ...(bill ? {} : { byHand: true as const }),
      };
    });
}

export const dueDay = (since: number): string => germanDayAfter(since, REFUND_DAYS);

export const dashboardOf = ({ mode }: Pick<Bill, "mode">, invoice: string): string =>
  `https://dashboard.stripe.com/${mode === "live" ? "" : "test/"}invoices/${invoice}`;

/** More money went back than was due, while its worth is also there as a credit. */
export function isBackTwice(tx: Tx, booking: Booking | undefined): boolean {
  if (!booking?.returned || booking.late) return false;
  const bills = billsOf(tx, booking.id);
  if (sentOf(bills) <= (refundOf(tx, booking.id)?.cents ?? 0)) return false;
  const credits = tx.account(booking.email)?.credits;
  return bills.some(({ products }) => products.some((product) => (credits?.[product] ?? 0) > 0));
}
