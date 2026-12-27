/**
 * Paying through Stripe (#90, docs/specs/stripe.md): a confirmed booking gets an invoice there with
 * a page to pay on, and is paid once Stripe says so.
 *
 * What we want is written down first, as a `Bill`, together with the booking it is for; then Stripe
 * is asked, step by step, and each answer is written down. Whatever stops in between, the timer
 * goes on with, and looks at Stripe before it does anything a second time. A webhook is only a
 * hint that something has changed: what has is always asked of Stripe itself, so it does not matter
 * whether one comes twice, late, or in another order.
 */
import { randomBytes } from "node:crypto";
import type { Bill, Booking, Database, InvoiceSettings, Tx } from "../database";
import { EXEMPTION, EXEMPTION_DE, VAT_PERCENT } from "../invoice/model";
import { DEFAULT_SETTINGS, lineName } from "../invoices";
import { DAY, HOUR } from "../limits";
import type { Mode } from "../mode";
import { centsDue, centsOf, discountText, dueOf } from "../prices";
import { addCorrection, dashboardOf, followRefunds, isBackTwice } from "../refunds";
import { Refusal } from "../refusal";
import { endOf, germanDay } from "../times";
import {
  StripeClient,
  StripeError,
  idOf,
  type Dispute,
  type InvoicePayment,
  type List,
  type PaymentIntent,
  type StripeInvoice,
  type StripeKeys,
} from "./client";
import { isSigned } from "./signature";

export interface StripeOptions {
  /** The one setting that decides whether money is real (`STRIPE_MODE`). */
  mode: Mode;
  /** `fresh`: not from memory, in case a secret was changed. */
  keys: (fresh?: boolean) => Promise<StripeKeys>;
  /** For the fake: another address than Stripe's. */
  url?: string | undefined;
}

/** What became of money that came. */
export type Came = NonNullable<Bill["came"]>;

/** What a bill changes in the bookings, which are not this file's. */
export interface Hooks {
  /** A transaction of the bookings, after which `settle` runs and its bills are worked on. */
  run<T>(work: (tx: Tx) => T): Promise<T>;
  /** All of `bill` is paid, since `at`. Called once for each bill. */
  came(tx: Tx, bill: Bill, at: number): Came;
  /** To the team lead: there is a page to pay on. */
  payable(booking: Booking, page: string): Promise<void>;
  /** To the team lead: it is paid, or it came too late and is a credit. */
  told(booking: Booking, came: Came): Promise<void>;
}

/** Events that the webhook endpoint is to send (infra/aws/setup_stripe.py has the same list). */
export const EVENTS = [
  "invoice.paid",
  "invoice.voided",
  "invoice.marked_uncollectible",
  "invoice.overdue",
  "invoice_payment.paid",
  "charge.updated",
  "charge.refunded",
  "refund.failed",
  "charge.dispute.created",
  "charge.dispute.funds_withdrawn",
  "charge.dispute.funds_reinstated",
  "charge.dispute.closed",
  "credit_note.created",
  "credit_note.voided",
] as const;

/** Bills looked after at each turn of the timer, and by one press of the button. */
const PER_TICK = 5;
const PER_REFRESH = 12;
const REFRESH_MS = 15_000;
/** So long the timer or a request goes on asking: a call that is under way may add its own limit. */
const ASKING_MS = 10_000;
/** So long a request waits for Stripe before it is left to the operator. */
const ANSWER_MS = 4_000;
/** An open bill is looked at this often, should a webhook have been lost. */
const LOOK_MS = 12 * HOUR;
/** Refunds and disputes of older ones come by webhook, or when somebody asks for that one. */
const RECENT_MS = 120 * DAY;

export interface BillView {
  id: string;
  booking: string;
  /** `making`: not at Stripe yet. `overdue` is an open one after its due date. */
  state: Bill["state"] | "overdue";
  number?: string;
  cents: number;
  made: string;
  due: string;
  issued?: string;
  paid?: string;
  method?: string;
  refunded?: number;
  /** Cents taken back by the payer's bank; `dispute` is Stripe's word for how that stands. */
  taken?: number;
  dispute?: string;
  /** Cents on credit notes. */
  credited?: number;
  /** Cents; missing while Stripe has not said it. */
  fee?: number;
  left?: number;
  page?: string;
  pdf?: string;
  /** In Stripe's dashboard. */
  dashboard?: string;
  fetched?: string;
  /** Why it is not further. */
  problem?: string;
  came?: Came;
  /** The session is on another day than the paid invoice says. */
  otherDay?: true;
  /** Money went back or is disputed, but the session is still to take place. */
  stillBooked?: true;
  /** Its money went back, and it is there as a credit too. */
  twice?: true;
  /** It is to be voided: what it asks for is no longer wanted. */
  ending?: true;
}

/** By the month in Germany. Cents. */
export interface StripeMonth {
  month: string;
  /** By the day of the invoice; without those that were voided. */
  issued: { n: number; cents: number };
  open: { n: number; cents: number };
  /** By the day it was paid, and so all that follows. */
  paid: { n: number; cents: number };
  back: number;
  fee: number;
  left: number;
  /** Of so many the fee is not known yet: it is in neither `fee` nor `left`. */
  unknown: number;
}

export interface StripeView {
  mode: Mode;
  bills: BillView[];
  /** The newest first. */
  months: StripeMonth[];
  /** When Stripe was last asked. */
  fetched?: string;
}

const iso = (time: number): string => new Date(time).toISOString();
const isFinal = ({ state }: Bill): boolean => state === "paid" || state === "void";
/** Nobody answers, or nobody can be asked: the next bill would fare no better. */
const isSilent = (error: unknown): boolean =>
  error instanceof StripeError &&
  ["no-answer", "no-key", "not-a-test-key", "not-a-live-key"].includes(error.code);
/** Something is still to be done with it at Stripe. */
const waits = (bill: Bill): boolean =>
  !isFinal(bill) && (bill.wanted === "void" || bill.state === "making");

function without<K extends keyof Bill>(bill: Bill, ...names: K[]): Omit<Bill, K> {
  const rest = { ...bill };
  for (const name of names) delete rest[name];
  return rest;
}

/** Whether it is the bill for the deadline that `booking` has now. */
const isOf = (bill: Bill, { id, state, payBy }: Booking): boolean =>
  bill.booking === id && state === "awaiting-payment" && bill.due === payBy;

/** What the invoice at Stripe cannot be without; the issuer's name is also in the owner's account. */
export function missingForStripe(settings: InvoiceSettings): string[] {
  const missing: string[] = (["name", "street", "zip", "city"] as const).filter(
    (key) => !settings[key],
  );
  if (!settings.taxNumber && !settings.vatId) missing.push("taxNumber or vatId");
  return missing;
}

/** Only a page of Stripe's is ever handed to a team lead. */
function pageOf(value: string | null | undefined, own: string | undefined): string | undefined {
  if (!value) return undefined;
  const isStripe = /^https:\/\/([a-z0-9-]+\.)*stripe\.com\//.test(value);
  return isStripe || (own && value.startsWith(`${own}/`)) ? value : undefined;
}

interface Money {
  method?: string;
  intents: string[];
  refunded: number;
  taken: number;
  dispute?: string;
  /** Missing while one part of it is not known. */
  fee?: number;
}

/** Parses what a webhook brings; of all that is in it, only which thing it is about counts. */
function subjectOf(event: unknown): { invoice?: string; bill?: string; intent?: string } {
  const thing = (event as { data?: { object?: Record<string, unknown> } })?.data?.object ?? {};
  const id = (value: unknown): string | undefined => {
    const found = typeof value === "object" && value ? (value as { id?: unknown }).id : value;
    return typeof found === "string" && /^[A-Za-z0-9_]{1,100}$/.test(found) ? found : undefined;
  };
  const of = (name: string, value: string | undefined) => (value ? { [name]: value } : {});
  if (thing.object === "invoice") return of("invoice", id(thing.id));
  return { ...of("invoice", id(thing.invoice)), ...of("intent", id(thing.payment_intent)) };
}

/** The message of `infra/aws/setup_stripe.py`: signed as Stripe signs, about nothing. */
function isSetupProbe(body: string): boolean {
  try {
    return (JSON.parse(body) as { type?: unknown } | null)?.type === "crawl.setup";
  } catch {
    return false;
  }
}

/**
 * What stays of a voided one, for good: number, dates, amount and state. All else is at Stripe, and
 * the store is small. `booking` is empty once that is gone.
 */
function recordOf(bill: Bill, booking: boolean): Bill {
  const { id, service, cents, made, due, issued, number, invoice, fetched } = bill;
  const { credited, reduced } = bill;
  return {
    ...{ id, booking: booking ? bill.booking : "", service, products: [], cents, made, due },
    ...{ wanted: "void", state: "void", invoice },
    ...(number === undefined ? {} : { number }),
    ...(issued === undefined ? {} : { issued }),
    ...(fetched === undefined ? {} : { fetched }),
    ...(credited ? { credited } : {}),
    ...(reduced ? { reduced } : {}),
  };
}

export class Payments {
  private readonly client: StripeClient;
  private hooks!: Hooks;

  constructor(
    private readonly database: Database,
    private readonly options: StripeOptions,
    private readonly now: () => number,
  ) {
    this.client = new StripeClient(options);
  }

  get mode(): Mode {
    return this.options.mode;
  }

  serve(hooks: Hooks): void {
    this.hooks = hooks;
  }

  /** Refuses to ask for money as long as the invoice would lack what the law wants on it. */
  check(tx: Tx): void {
    if (missingForStripe(tx.settings() ?? DEFAULT_SETTINGS).length > 0) {
      throw new Refusal(409, "no-settings");
    }
  }

  /** Whether the details that every invoice needs are there. */
  isReady(): Promise<boolean> {
    return this.database.atomically(
      (tx) => missingForStripe(tx.settings() ?? DEFAULT_SETTINGS).length === 0,
    );
  }

  /** Whether an invoice for `booking` could be made without anybody's help, if Stripe answers. */
  canBill(tx: Tx, booking: Pick<Booking, "id" | "billing">): boolean {
    const own = tx.invoices().some((i) => i.booking === booking.id && !i.cancels && !i.cancelledBy);
    // Paid, but not as asked: the operator has to look at that first.
    const odd = tx.bills().some((b) => b.booking === booking.id && b.state === "paid" && !b.came);
    const { length: missing } = missingForStripe(tx.settings() ?? DEFAULT_SETTINGS);
    return !!booking.billing && !own && !odd && missing === 0;
  }

  /** Whether Stripe answers now, soon enough for somebody who waits, and takes our key. */
  async answers(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<false>((done) => {
      timer = setTimeout(() => done(false), ANSWER_MS);
    });
    const asked = this.client.get("/v1/invoices", { limit: 1 }).then(
      () => true,
      () => false,
    );
    const answered = await Promise.race([asked, late]);
    clearTimeout(timer);
    return answered;
  }

  /**
   * Brings the bills in line with the bookings, at the end of every transaction on these: each
   * booking that awaits payment has one bill that fits it, and no other bill stays open. Answers
   * with those that are new or no longer wanted: the caller works on them, or `later` leaves them to
   * the timer.
   */
  settle(tx: Tx, later = false): string[] {
    const now = this.now();
    // Worked on at once; the timer comes to it only if that was cut short.
    const next = later ? now : now + 2 * 60_000;
    const touched: string[] = [];
    const bookings = new Map(tx.bookings().map((b) => [b.id, b]));
    const served = new Set<string>();
    for (const kept of tx.bills()) {
      const booking = bookings.get(kept.booking);
      // Whose it was goes with the booking; the invoice at Stripe still says it.
      const bill = booking ? kept : without(kept, "email", "company");
      if (bill !== kept && kept.email !== undefined) tx.putBill(bill);
      // Paid, but not as asked: the operator has to look at it before anything else is asked for.
      if (bill.state === "paid" && !bill.came) served.add(bill.booking);
      if (bill.state === "void") {
        const record = recordOf(bill, !!booking);
        if (JSON.stringify(record) !== JSON.stringify(kept)) tx.putBill(record);
        continue;
      }
      // Until Stripe has said whether it was paid after all, nothing else is asked for.
      if (bill.releasing && !isFinal(bill) && booking && isOf(bill, booking)) {
        served.add(booking.id);
      }
      if (isFinal(bill) || bill.wanted === "void") continue;
      const fits =
        booking?.state === "awaiting-payment" &&
        bill.service === germanDay(booking.start) &&
        bill.cents === centsDue(booking) &&
        (booking.payBy === undefined || bill.due === booking.payBy) &&
        !served.has(booking.id);
      if (fits) served.add(booking.id);
      else {
        tx.putBill({ ...bill, wanted: "void", next });
        touched.push(bill.id);
      }
    }
    // One that got an invoice of our own before Stripe was switched on is paid as that one says.
    const billed = new Set(
      tx.invoices().flatMap((i) => (i.cancels || i.cancelledBy ? [] : [i.booking])),
    );
    for (const booking of bookings.values()) {
      const cents = centsDue(booking);
      if (booking.state !== "awaiting-payment" || cents === 0) continue;
      if (served.has(booking.id) || billed.has(booking.id)) continue;
      const { paymentDays } = tx.settings() ?? DEFAULT_SETTINGS;
      const id = randomBytes(16).toString("hex");
      tx.putBill({
        id,
        booking: booking.id,
        email: booking.email,
        ...(booking.billing ? { company: booking.billing.company } : {}),
        service: germanDay(booking.start),
        products: dueOf(booking),
        cents,
        made: now,
        // Before the session: it lapses at its start, or earlier (`payBy`).
        due: booking.payBy ?? Math.min(now + paymentDays * DAY, booking.start),
        wanted: "open",
        state: "making",
        next,
      });
      touched.push(id);
    }
    followRefunds(tx, now);
    return touched;
  }

  /**
   * `booking` was not paid by its deadline, as far as we know: Stripe's word of a payment may be late
   * or lost. So its invoice is ended there first, which fails if it was paid, and after which nobody
   * can pay it. `released` once that is done; `asking` until then; undefined if there is no page to
   * pay on. What is to be worked on is put into `touched`.
   */
  release(
    tx: Tx,
    booking: Booking,
    touched: string[],
    later: boolean,
  ): "released" | "asking" | undefined {
    const bills = tx.bills().filter((bill) => isOf(bill, booking));
    const ending = bills.filter(({ releasing }) => releasing);
    if (ending.some(({ state }) => state === "void")) return "released";
    if (ending.some((bill) => !isFinal(bill))) return "asking";
    const open = bills.find((b) => b.wanted === "open" && b.state === "open" && b.page);
    if (!open) return undefined;
    const next = this.now() + (later ? 0 : 2 * 60_000);
    tx.putBill({ ...open, wanted: "void", releasing: true, next });
    touched.push(open.id);
    return "asking";
  }

  private bill(id: string): Promise<Bill | undefined> {
    return this.database.atomically((tx) => tx.bills().find((bill) => bill.id === id));
  }

  /** Undefined if the bill is gone. */
  private change(id: string, patch: Partial<Bill>): Promise<Bill | undefined> {
    return this.database.atomically((tx) => {
      const found = tx.bills().find((bill) => bill.id === id);
      if (!found) return undefined;
      const changed = { ...found, ...patch };
      tx.putBill(changed);
      return changed;
    });
  }

  /** One after another, until Stripe is silent or it takes too long: the timer goes on with the rest. */
  async workOn(ids: readonly string[], stop = Date.now() + ASKING_MS): Promise<boolean> {
    for (const id of ids) if (Date.now() >= stop || !(await this.work(id))) return false;
    return true;
  }

  /**
   * Takes a bill as far as it goes. Never throws: what fails is tried again by the timer. False if
   * Stripe was silent.
   */
  private async work(id: string): Promise<boolean> {
    try {
      // Making one and voiding it at once are two rounds; more would be a mistake.
      for (let round = 0; round < 3; round++) {
        const bill = await this.bill(id);
        if (!bill || isFinal(bill)) return true;
        if (bill.wanted === "void") await this.end(bill);
        else if (bill.state === "making") await this.make(bill);
        else return true;
      }
      return true;
    } catch (error) {
      await this.failed(id, error);
      return !isSilent(error);
    }
  }

  private async failed(id: string, error: unknown): Promise<void> {
    const known = error instanceof StripeError ? error : undefined;
    const problem = known?.code ?? "failed";
    console.error(`account: a call of Stripe failed (${known?.status ?? "?"}, ${problem})`);
    try {
      const bill = await this.bill(id);
      // Somebody else got it done meanwhile.
      if (!bill || !waits(bill)) return;
      const tries = (bill.tries ?? 0) + 1;
      // Stripe answers the same key with the same failure for a day; what was done all the same is
      // found by looking (`find`), so that a new key does nothing twice.
      const spent = (known?.status ?? 0) >= 500 || problem === "idempotency_error";
      await this.change(id, {
        ...{ problem, tries, turn: (bill.turn ?? 0) + (spent ? 1 : 0) },
        // A session waits for this one: at every turn of the timer.
        next: bill.releasing
          ? this.now()
          : this.now() + Math.min(5 * 60_000 * 2 ** Math.min(tries - 1, 10), 6 * HOUR),
      });
    } catch {
      console.error("account: a failed call of Stripe could not be written down");
    }
  }

  private key(bill: Bill, what: string): string {
    return `crawl-${bill.id}-${what}-${bill.turn ?? 0}`;
  }

  /** The invoice of a bill whose making was interrupted before its id was written down. */
  private async find(bill: Bill): Promise<StripeInvoice | undefined> {
    if (!bill.customer) return undefined;
    const { data } = await this.client.get<List<StripeInvoice>>("/v1/invoices", {
      customer: bill.customer,
      limit: 100,
    });
    return data.find(({ metadata }) => metadata?.bill === bill.id);
  }

  private async make(first: Bill): Promise<void> {
    const { booking, settings } = await this.database.atomically((tx) => ({
      booking: tx.bookings().find((b) => b.id === first.booking),
      settings: tx.settings() ?? DEFAULT_SETTINGS,
    }));
    const buyer = booking?.billing;
    if (!booking) return;
    if (!buyer) throw new StripeError(0, "no-billing");
    if (missingForStripe(settings).length > 0) throw new StripeError(0, "no-settings");
    const about = { project: "couch-crawl", booking: booking.id, bill: first.id };

    let bill: Bill | undefined = first;
    if (!bill.customer) {
      // One for each bill: a customer's name and address are those of one invoice, never of another.
      const customer = await this.client.post<{ id: string }>(
        "/v1/customers",
        {
          name: buyer.company,
          email: booking.email,
          address: {
            line1: buyer.street,
            postal_code: buyer.zip,
            city: buyer.city,
            country: buyer.country,
          },
          metadata: about,
        },
        this.key(bill, "customer"),
      );
      bill = await this.change(bill.id, { customer: customer.id });
      if (!bill) return;
    }

    let invoice: StripeInvoice | undefined;
    if (bill.invoice) {
      try {
        invoice = await this.client.get<StripeInvoice>(`/v1/invoices/${bill.invoice}`);
      } catch (error) {
        // Somebody deleted the draft in the dashboard: another one is made.
        if (!(error instanceof StripeError) || error.status !== 404) throw error;
        bill = await this.change(bill.id, { invoice: undefined, turn: (bill.turn ?? 0) + 1 });
        if (!bill) return;
      }
    } else if (bill.tries) invoice = await this.find(bill);
    invoice ??= await this.client.post<StripeInvoice>(
      "/v1/invoices",
      this.invoiceOf(bill, booking, settings, about),
      this.key(bill, "invoice"),
    );
    if (bill.invoice !== invoice.id) {
      bill = await this.change(bill.id, { invoice: invoice.id });
      if (!bill) return;
    }

    if (invoice.status === "draft") {
      if (invoice.total === 0) {
        invoice = await this.client.post<StripeInvoice>(
          `/v1/invoices/${invoice.id}/add_lines`,
          { lines: this.linesOf(bill, booking, settings) },
          this.key(bill, "lines"),
        );
      }
      // Nothing is asked for that was not agreed.
      if (invoice.total !== bill.cents || invoice.currency !== "eur") {
        throw new StripeError(0, "wrong-amount");
      }
      // Cancelled or moved meanwhile: it never becomes an invoice.
      const still = await this.bill(bill.id);
      if (still?.wanted !== "open") return;
      invoice = await this.client.post<StripeInvoice>(
        `/v1/invoices/${invoice.id}/finalize`,
        // No reminders and no charges by Stripe on its own.
        { auto_advance: false },
        this.key(bill, "finalize"),
      );
    }
    await this.record(bill.id, this.now(), invoice);
  }

  private invoiceOf(
    bill: Bill,
    booking: Booking,
    settings: InvoiceSettings,
    about: Record<string, string>,
  ) {
    const { name, street, zip, city, taxNumber, vatId, smallBusiness } = settings;
    const { billing } = booking;
    const byCredit = booking.held.map((product) => lineName(product, booking));
    const discount = discountText(booking, bill.products);
    const fields = [
      ["Date of service", bill.service],
      taxNumber ? ["Tax number (issuer)", taxNumber] : ["VAT ID (issuer)", vatId],
      ["Your VAT ID", billing?.vatId ?? ""],
      ["Your order number", billing?.po ?? ""],
    ].filter(([, value]) => value) as [string, string][];
    return {
      customer: bill.customer,
      currency: "eur",
      collection_method: "send_invoice",
      due_date: Math.floor(bill.due / 1000),
      auto_advance: false,
      automatic_tax: { enabled: false },
      pending_invoice_items_behavior: "exclude",
      description:
        `Wickwardens online team session on ${bill.service}${discount ? `, with a ${discount}` : ""}.` +
        (byCredit.length > 0 ? ` Paid by credit and not billed here: ${byCredit.join("; ")}.` : ""),
      custom_fields: fields.map(([label, value]) => ({ name: label, value })),
      footer: [
        `${name}, ${street}, ${zip} ${city}`,
        [taxNumber && `Tax number: ${taxNumber}`, vatId && `VAT ID: ${vatId}`]
          .filter(Boolean)
          .join(", "),
        ...(smallBusiness ? [EXEMPTION, EXEMPTION_DE] : []),
      ].join("\n"),
      // Cards only: a bank transfer takes days, and may arrive for an invoice that is void by then.
      // What is missing before that can be offered: docs/specs/stripe.md, "Cards only".
      payment_settings: { payment_method_types: ["card"] },
      metadata: about,
    };
  }

  /** Our own prices, as the booking has them. With VAT it is within the price. */
  private linesOf(bill: Bill, booking: Booking, { smallBusiness }: InvoiceSettings) {
    return bill.products.map((product) => {
      const amount = centsOf(booking, [product]);
      const discount = discountText(booking, [product]);
      const net = Math.round((amount * 100) / (100 + VAT_PERCENT));
      const vat = {
        amount: amount - net,
        taxable_amount: net,
        tax_rate_data: {
          ...{ display_name: "VAT", country: "DE", inclusive: true },
          percentage: VAT_PERCENT,
        },
      };
      return {
        amount,
        description: [lineName(product, booking), discount].filter(Boolean).join(", "),
        period: {
          start: Math.floor(booking.start / 1000),
          end: Math.floor(endOf(booking) / 1000),
        },
        ...(smallBusiness ? {} : { tax_amounts: [vat] }),
      };
    });
  }

  /** What it asks for is no longer wanted. */
  private async end(bill: Bill): Promise<void> {
    let id = bill.invoice;
    if (!id) id = (await this.find(bill))?.id;
    const gone = () => this.database.atomically((tx) => tx.deleteBill(bill.id));
    // A draft at most, which nobody has seen and nobody can pay.
    if (!id) return gone();
    const began = this.now();
    let invoice: StripeInvoice;
    try {
      invoice = await this.client.get<StripeInvoice>(`/v1/invoices/${id}`);
    } catch (error) {
      if (error instanceof StripeError && error.status === 404) return gone();
      throw error;
    }
    if (invoice.status === "draft") {
      await this.client.delete(`/v1/invoices/${id}`);
      return gone();
    }
    if (invoice.status === "open" || invoice.status === "uncollectible") {
      invoice = await this.client.post<StripeInvoice>(
        `/v1/invoices/${id}/void`,
        {},
        this.key(bill, "void"),
      );
    }
    // Or it was paid just before.
    await this.record(bill.id, began, invoice);
  }

  /** Asks Stripe how a bill stands, and writes it down. */
  async fetch(id: string): Promise<void> {
    const bill = await this.bill(id);
    if (!bill?.invoice) return;
    const began = this.now();
    const invoice = await this.client.get<StripeInvoice>(`/v1/invoices/${bill.invoice}`);
    await this.record(id, began, invoice);
  }

  private async moneyOf(invoice: string): Promise<Money> {
    const { data } = await this.client.get<List<InvoicePayment>>("/v1/invoice_payments", {
      ...{ invoice, status: "paid", limit: 20 },
    });
    const money: Money = { intents: [], refunded: 0, taken: 0, fee: 0 };
    const addFee = (moved: { fee: number; currency: string } | null | undefined): void => {
      if (!moved || moved.currency !== "eur") delete money.fee;
      else if (money.fee !== undefined) money.fee += moved.fee;
    };
    for (const { payment } of data) {
      if (!payment.payment_intent) continue;
      const intent = idOf(payment.payment_intent);
      money.intents.push(intent);
      const { latest_charge: charge } = await this.client.get<PaymentIntent>(
        `/v1/payment_intents/${intent}`,
        { expand: ["latest_charge.balance_transaction"] },
      );
      if (!charge) continue;
      if (charge.payment_method_details) money.method = charge.payment_method_details.type;
      money.refunded += charge.amount_refunded;
      addFee(charge.balance_transaction);
      if (!charge.disputed) continue;
      const disputes = await this.client.get<List<Dispute>>("/v1/disputes", {
        ...{ payment_intent: intent, limit: 20 },
      });
      for (const { status, balance_transactions: moved } of disputes.data) {
        money.dispute = status;
        for (const one of moved) {
          money.taken -= one.amount;
          addFee(one);
        }
      }
    }
    // Nothing went through Stripe: the owner has marked it as paid there.
    if (data.length === 0 || money.intents.length === 0) money.method = "outside";
    return money;
  }

  /**
   * Writes down what Stripe has said, asked at `began`. The first time that all is paid, the
   * booking follows.
   */
  private async record(id: string, began: number, invoice: StripeInvoice): Promise<void> {
    const reduced = invoice.pre_payment_credit_notes_amount;
    // Taken back by a credit note before anything was paid: Stripe calls that paid as well.
    const status = invoice.status === "paid" && reduced >= invoice.total ? "void" : invoice.status;
    if (!status || status === "draft") return;
    const money = status === "paid" ? await this.moneyOf(invoice.id) : undefined;
    const seconds = (value: number | null) => (value ? value * 1000 : undefined);
    const outcome = await this.hooks.run((tx) => {
      const bill = tx.bills().find((b) => b.id === id);
      // Another one's, or an older answer than the one that is written down.
      if (!bill || invoice.metadata?.bill !== id || began < (bill.fetched ?? 0)) return undefined;
      if (isFinal(bill) && status !== bill.state) return undefined;
      const own = this.options.url;
      const credited = reduced + invoice.post_payment_credit_notes_amount;
      // An issued invoice cannot be changed, so this is never otherwise; if it is, nobody gets a link.
      const asAsked = invoice.total === bill.cents && invoice.currency === "eur";
      // What may have been so, and is said anew.
      const kept = without(
        bill,
        ...(["problem", "tries", "next", "page", "pdf", "fee", "dispute"] as const),
      );
      const page = pageOf(invoice.hosted_invoice_url, own);
      const pdf = pageOf(invoice.invoice_pdf, own);
      const issued = seconds(invoice.status_transitions.finalized_at);
      const paidAt = Math.min(seconds(invoice.status_transitions.paid_at) ?? began, this.now());
      const next: Bill = {
        ...{ ...kept, state: status, invoice: invoice.id, fetched: began },
        ...(invoice.number ? { number: invoice.number } : {}),
        ...(page ? { page } : {}),
        ...(pdf ? { pdf } : {}),
        ...(issued ? { issued } : {}),
        ...(credited ? { credited } : {}),
        ...(reduced ? { reduced } : {}),
        ...(status === "open" && !page ? { problem: "no-page" } : {}),
        ...(money ? { ...money, paid: paidAt } : {}),
        ...(asAsked ? {} : { problem: "changed-amount" }),
      };
      const booking = (): Booking | undefined => tx.bookings().find((b) => b.id === bill.booking);
      let came: Came | undefined;
      if (money && asAsked) {
        if (!bill.came) came = next.came = this.hooks.came(tx, bill, paidAt);
        next.corrected = this.correct(tx, bill, -(money.refunded + money.taken + reduced));
      }
      tx.putBill(next);
      const payable = bill.state === "making" && status === "open" && bill.wanted === "open";
      return { came, payable: payable ? page : undefined, booking: booking() };
    });
    if (!outcome?.booking) return;
    if (outcome.came) await this.hooks.told(outcome.booking, outcome.came);
    else if (outcome.payable) await this.hooks.payable(outcome.booking, outcome.payable);
  }

  /** Money that went back is taken off the money received in the reports, each part of it once. */
  private correct(tx: Tx, bill: Bill, should: number): number {
    const { corrected: is = 0 } = bill;
    if (should === is) return is;
    const about = `${bill.id}\n${should}`;
    return addCorrection(tx, about, should - is, this.now()) ? should : is;
  }

  /**
   * A webhook: `body` as it came. Refused unless Stripe has signed it. One that is not about a bill
   * of ours is taken and left. If Stripe cannot be asked now, it sends the event again.
   */
  async hear(body: string | undefined, signature: string | undefined): Promise<void> {
    if (body === undefined) throw new Refusal(413, "too-large");
    let known: boolean;
    try {
      const signed = async (fresh: boolean): Promise<boolean> =>
        isSigned(body, signature, (await this.options.keys(fresh)).webhooks, this.now());
      known = (await signed(false)) || (await signed(true));
    } catch {
      throw new Refusal(503, "no-key");
    }
    if (!known) throw new Refusal(400, "bad-signature");
    let event: { livemode?: unknown };
    try {
      event = JSON.parse(body) as typeof event;
    } catch {
      throw new Refusal(400, "bad-request");
    }
    if (event?.livemode !== (this.mode === "live")) throw new Refusal(400, "wrong-mode");
    const { invoice, intent } = subjectOf(event);
    try {
      const of = (test: (bill: Bill) => boolean) =>
        this.database.atomically((tx) => tx.bills().find(test)?.id);
      let id = invoice && (await of((bill) => bill.invoice === invoice));
      if (!id && intent) {
        id = await of((bill) => !!bill.intents?.includes(intent));
        if (!id) {
          const { data } = await this.client.get<List<InvoicePayment>>("/v1/invoice_payments", {
            payment: { type: "payment_intent", payment_intent: intent },
            limit: 1,
          });
          const paid = data[0] && idOf(data[0].invoice);
          id = paid && (await of((bill) => bill.invoice === paid));
        }
      }
      if (id) await this.fetch(id);
    } catch (error) {
      const code = error instanceof StripeError ? `${error.status}, ${error.code}` : "?";
      console.error(`account: a message of Stripe could not be followed up (${code})`);
      throw new Refusal(503, "try-again");
    }
  }

  /**
   * Whether the operators should know that `hear` refused this one. Anybody can send something with
   * a wrong signature: that counts only if it is about an invoice of ours, whose id no stranger
   * knows. Everything else went wrong here, or with something that Stripe has signed.
   */
  async isMissed(body: string | undefined, error: unknown): Promise<boolean> {
    if (body === undefined) return false;
    // The owner's script asks until the service is ready, and says itself if it never is: whatever
    // the reason, nothing of Stripe's is lost.
    if (isSetupProbe(body)) return false;
    if (!(error instanceof Refusal) || error.reason !== "bad-signature") return true;
    try {
      const { invoice, intent } = subjectOf(JSON.parse(body));
      return await this.database.atomically((tx) =>
        tx
          .bills()
          .some(
            (bill) =>
              (!!invoice && bill.invoice === invoice) ||
              (!!intent && !!bill.intents?.includes(intent)),
          ),
      );
    } catch {
      return false;
    }
  }

  /**
   * The timer: goes on with what was interrupted, and looks after what may have been missed. It ends
   * at the first call that Stripe does not answer.
   */
  async tick(): Promise<void> {
    const stop = Date.now() + ASKING_MS;
    const now = this.now();
    const bills = await this.database.atomically((tx) => tx.bills());
    const due = bills
      .filter((bill) => waits(bill) && now >= (bill.next ?? 0))
      .sort((a, b) => (a.next ?? 0) - (b.next ?? 0));
    const first = due.slice(0, PER_TICK).map(({ id }) => id);
    if (!(await this.workOn(first, stop))) return;
    const stale = bills.filter(
      (b) =>
        !waits(b) &&
        now - (b.fetched ?? 0) >= LOOK_MS &&
        (!isFinal(b) || (b.state === "paid" && b.fee === undefined && now - b.made < RECENT_MS)),
    );
    for (const { id } of stale.slice(0, PER_TICK)) {
      if (Date.now() >= stop) return;
      try {
        await this.fetch(id);
      } catch (error) {
        console.error("account: a bill could not be fetched from Stripe");
        if (isSilent(error)) return;
      }
    }
  }

  /** The operator's button: all of one booking, or of all of them those asked longest ago. */
  async refresh(booking?: unknown): Promise<{ more: number }> {
    if (booking !== undefined && typeof booking !== "string") throw new Refusal(400, "bad-request");
    const began = this.now();
    const bills = await this.database.atomically((tx) => tx.bills());
    const due = bills
      .filter((b) => (booking ? b.booking === booking : b.made > began - RECENT_MS))
      .filter((b) => b.state !== "void" && (b.fetched ?? 0) < began - 1000)
      .sort((a, b) => (a.fetched ?? 0) - (b.fetched ?? 0));
    const stop = Date.now() + REFRESH_MS;
    let done = 0;
    for (const { id, state, wanted } of due.slice(0, PER_REFRESH)) {
      if (Date.now() > stop) break;
      if (state === "making" || wanted === "void") {
        if (!(await this.work(id))) throw new Refusal(503, "no-stripe");
      } else {
        try {
          await this.fetch(id);
        } catch {
          throw new Refusal(503, "no-stripe");
        }
      }
      done++;
    }
    return { more: due.length - done };
  }

  /** Where a booking that awaits payment is paid. */
  pageFor(tx: Tx, booking: Booking): string | undefined {
    if (booking.state !== "awaiting-payment") return undefined;
    const open = tx
      .bills()
      .find((b) => b.booking === booking.id && b.wanted === "open" && b.state === "open");
    return open?.page;
  }

  /** Whether there is, or will be, an invoice of Stripe for it. */
  billed(tx: Tx, booking: string): boolean {
    return tx.bills().some((bill) => bill.booking === booking && bill.state !== "void");
  }

  /** Whether the operator still marks it as paid: only what was billed before the switch. */
  byHand(tx: Tx, booking: string): boolean {
    return !tx.bills().some((bill) => bill.booking === booking && !isFinal(bill));
  }

  view(): Promise<StripeView> {
    return this.database.atomically((tx) => {
      const now = this.now();
      const bookings = new Map(tx.bookings().map((b) => [b.id, b]));
      const bills = tx.bills().sort((a, b) => b.made - a.made);
      const asked = Math.max(0, ...bills.map(({ fetched = 0 }) => fetched));
      return {
        mode: this.mode,
        bills: bills.map((bill) => {
          const booking = bookings.get(bill.booking);
          const twice = !!bill.refunded && isBackTwice(tx, booking);
          return { ...this.viewOf(bill, booking, now), ...(twice ? { twice } : {}) };
        }),
        months: monthsOf(bills),
        ...(asked ? { fetched: iso(asked) } : {}),
      };
    });
  }

  private viewOf(bill: Bill, booking: Booking | undefined, now: number): BillView {
    const { id, state, number, cents, made, due, issued, paid, method, page, pdf, came } = bill;
    const { refunded, taken, dispute, credited, fee, invoice, fetched, problem, wanted } = bill;
    const left = leftOf(bill);
    const stands = came === "paid" && booking?.state === "booked";
    const back = !!refunded || !!credited || (!!dispute && dispute !== "won");
    return {
      ...{ id, booking: bill.booking, cents, made: iso(made), due: iso(due) },
      state: state === "open" && now > due ? "overdue" : state,
      ...(number ? { number } : {}),
      ...(issued ? { issued: iso(issued) } : {}),
      ...(paid ? { paid: iso(paid) } : {}),
      ...(method ? { method } : {}),
      ...(refunded ? { refunded } : {}),
      ...(taken ? { taken } : {}),
      ...(dispute ? { dispute } : {}),
      ...(credited ? { credited } : {}),
      ...(fee === undefined ? {} : { fee }),
      ...(left === undefined ? {} : { left }),
      ...(page ? { page } : {}),
      ...(pdf ? { pdf } : {}),
      ...(invoice ? { dashboard: dashboardOf(bill, invoice) } : {}),
      ...(fetched ? { fetched: iso(fetched) } : {}),
      ...(problem ? { problem } : {}),
      ...(came ? { came } : {}),
      ...(stands && germanDay(booking.start) !== bill.service ? { otherDay: true as const } : {}),
      ...(stands && back && booking.start > now ? { stillBooked: true as const } : {}),
      ...(wanted === "void" && !isFinal(bill) ? { ending: true as const } : {}),
    };
  }
}

/** All of it, but for what a credit note took off before it was paid. */
const paidOf = ({ cents, reduced = 0 }: Bill): number => cents - reduced;
const leftOf = (bill: Bill): number | undefined => {
  const { state, refunded = 0, taken = 0, fee } = bill;
  return state === "paid" && fee !== undefined ? paidOf(bill) - refunded - taken - fee : undefined;
};

function monthsOf(bills: readonly Bill[]): StripeMonth[] {
  const months = new Map<string, StripeMonth>();
  const of = (time: number): StripeMonth => {
    const month = germanDay(time).slice(0, 7);
    const none = () => ({ n: 0, cents: 0 });
    const found = months.get(month) ?? {
      ...{ month, issued: none(), open: none(), paid: none() },
      ...{ back: 0, fee: 0, left: 0, unknown: 0 },
    };
    months.set(month, found);
    return found;
  };
  const add = (sum: { n: number; cents: number }, cents: number): void => {
    sum.n++;
    sum.cents += cents;
  };
  for (const bill of bills) {
    const { state, cents, issued, paid, refunded = 0, taken = 0, fee } = bill;
    if (!issued || state === "void") continue;
    add(of(issued).issued, cents);
    if (state === "open" || state === "uncollectible") add(of(issued).open, cents);
    if (state !== "paid" || !paid) continue;
    const month = of(paid);
    add(month.paid, paidOf(bill));
    month.back += refunded + taken;
    if (fee === undefined) month.unknown++;
    else {
      month.fee += fee;
      month.left += leftOf(bill)!;
    }
  }
  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
}
