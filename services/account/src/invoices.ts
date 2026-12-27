/**
 * Invoices (§14 UStG), issued and sent by the operator. A number is taken only when an invoice is
 * issued, together with the document; a document is never changed or removed, also when the account
 * is deleted (the law asks for it to be kept). What was billed wrongly or fell through is undone by
 * a cancellation invoice with a number of its own.
 */
import {
  BILLING_COUNTRIES,
  PRINTABLE,
  SIZE_TARIFFS,
  decodeBilling,
  hostProduct,
  inviteAddress,
  type Billing,
  type Product,
} from "@couch-crawl/protocol";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Booking, Database, InvoiceEntry, InvoiceSettings, Tx } from "./database";
import { layout } from "./invoice/layout";
import type { CustomerMails } from "./mails";
import { money, totals, type Invoice, type Line } from "./invoice/model";
import { invoicePdf, type Fonts } from "./invoice/pdf";
import { invoiceXml } from "./invoice/xml";
import { toMail, whatText, whenText, type Mail } from "./mail";
import { discountText, priceIn, productsOf } from "./prices";
import { Refusal } from "./refusal";
import { render, type Templates } from "./templates";
import { germanDay } from "./times";

export const DEFAULT_SETTINGS: InvoiceSettings = {
  name: "",
  street: "",
  zip: "",
  city: "",
  country: "DE",
  email: "",
  taxNumber: "",
  vatId: "",
  iban: "",
  bic: "",
  accountHolder: "",
  paymentDays: 14,
  replyTo: "",
  smallBusiness: true,
};

/** An IBAN's check: the letters as numbers, the first four moved to the end, 1 left over by 97. */
function isIban(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  let rest = 0;
  for (const character of iban.slice(4) + iban.slice(0, 4)) {
    const value = parseInt(character, 36);
    rest = (rest * (value > 9 ? 100 : 10) + value) % 97;
  }
  return rest === 1;
}

/** Undefined unless every field that says something is right; empty ones may wait. */
export function decodeSettings(value: unknown): InvoiceSettings | undefined {
  const given = (value ?? {}) as Record<string, unknown>;
  const result: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof InvoiceSettings)[]) {
    if (typeof DEFAULT_SETTINGS[key] !== "string") continue;
    const text = given[key] ?? "";
    if (typeof text !== "string" || text.length > 100 || !PRINTABLE.test(text)) return undefined;
    result[key] = text.trim();
  }
  const settings = result as unknown as InvoiceSettings;
  settings.iban = settings.iban.replace(/ /g, "").toUpperCase();
  settings.bic = settings.bic.replace(/ /g, "").toUpperCase();
  settings.vatId = settings.vatId.replace(/ /g, "").toUpperCase();
  const days = given.paymentDays;
  if (!Number.isInteger(days) || (days as number) < 1 || (days as number) > 60) return undefined;
  if (typeof given.smallBusiness !== "boolean") return undefined;
  settings.paymentDays = days as number;
  settings.smallBusiness = given.smallBusiness;
  if (!(BILLING_COUNTRIES as readonly string[]).includes(settings.country)) return undefined;
  if (settings.iban && !isIban(settings.iban)) return undefined;
  if (settings.bic && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(settings.bic)) return undefined;
  if (settings.vatId && !/^[A-Z]{2}[A-Z0-9]{2,12}$/.test(settings.vatId)) return undefined;
  for (const address of [settings.email, settings.replyTo]) {
    if (address && !inviteAddress(address)) return undefined;
  }
  return settings;
}

/** What an invoice cannot be sent without. */
export function missingSettings(settings: InvoiceSettings): string[] {
  const needed = ["name", "street", "zip", "city", "email", "iban", "replyTo"] as const;
  const missing: string[] = needed.filter((key) => !settings[key]);
  if (!settings.taxNumber && !settings.vatId) missing.push("taxNumber or vatId");
  return missing;
}

/** An invoice may not state a sum that nobody knows. */
function received(booking: Booking, product: Product): number {
  const price = priceIn(booking, product);
  if (price === null) throw new Refusal(409, "unknown-credit");
  return Math.round(price * 100);
}

export const lineName = (product: Product, booking: Booking): string => {
  if (product === booking.size) {
    const { from, seats } = SIZE_TARIFFS[booking.size];
    return `Wickwardens online team session, ${from} to ${seats} players, 4 hours`;
  }
  const whole = product === hostProduct("session");
  return `Host for ${whole ? "the whole session" : "the kick-off"}`;
};

const linesOf = (booking: Booking): Line[] =>
  productsOf(booking).map((product) => ({
    name:
      [lineName(product, booking), discountText(booking, [product])].filter(Boolean).join(", ") +
      (received(booking, product) ? "" : " (free of charge)"),
    quantity: 1,
    price: received(booking, product),
  }));

/** Confirmed and not fallen through. What the lead cancelled too late stays paid. */
const isBillable = ({ state, late }: Booking): boolean =>
  state === "awaiting-payment" || state === "booked" || !!late;

export interface InvoiceView extends InvoiceEntry {
  /** A cancellation invoice is owed: what it bills fell through or moved to another day. */
  needsCancellation: boolean;
}

export interface Draft {
  number: string;
  /** Base64. */
  pdf: string;
  subject: string;
  body: string;
  /** Settings without which it cannot be sent. */
  missing: string[];
}

interface Document {
  invoice: Invoice;
  pdf: string;
}

export interface InvoicingOptions {
  database: Database;
  mails: CustomerMails;
  fonts: Fonts;
  now: () => number;
  /** Where answers to our mails arrive; no address there can be the one they are handed on to. */
  replyDomain?: string | undefined;
  /** Invoices are Stripe's: no new one is made here. Those there are can be sent and cancelled. */
  closed?: boolean;
}

export class Invoicing {
  constructor(private readonly options: InvoicingOptions) {}

  settings(): Promise<InvoiceSettings> {
    return this.options.database.atomically((tx) => tx.settings() ?? DEFAULT_SETTINGS);
  }

  async putSettings(value: unknown): Promise<void> {
    const settings = decodeSettings(value);
    if (!settings) throw new Refusal(400, "bad-settings");
    const { replyDomain } = this.options;
    if (replyDomain && settings.replyTo.toLowerCase().endsWith(`@${replyDomain}`)) {
      throw new Refusal(400, "bad-settings");
    }
    await this.options.database.atomically((tx) => tx.putSettings(settings));
  }

  list(): Promise<InvoiceView[]> {
    return this.options.database.atomically((tx) => {
      const bookings = new Map(tx.bookings().map((b) => [b.id, b]));
      return tx.invoices().map((entry) => {
        const booking = bookings.get(entry.booking);
        const open = !entry.cancels && !entry.cancelledBy;
        // A booking that was pruned long after its session is not one that fell through.
        const fell =
          entry.dropped ||
          (booking !== undefined && (!isBillable(booking) || !this.sameDay(booking, entry)));
        return { ...entry, needsCancellation: open && fell };
      });
    });
  }

  private sameDay(booking: Booking, entry: InvoiceEntry): boolean {
    return entry.service === undefined || germanDay(booking.start) === entry.service;
  }

  private async read(number: string): Promise<Document> {
    const found = await this.options.database.document(`invoice:${number}`);
    if (!found) throw new Refusal(404, "no-invoice");
    return JSON.parse(gunzipSync(found).toString()) as Document;
  }

  async pdf(number: string): Promise<{ pdf: string }> {
    return { pdf: (await this.read(number)).pdf };
  }

  private build(invoice: Invoice): Buffer {
    const { fonts, now } = this.options;
    const title = `${invoice.cancels ? "Cancellation invoice" : "Invoice"} ${invoice.number}`;
    const created = `${new Date(now()).toISOString().slice(0, 19)}Z`;
    const details = { title, author: invoice.seller.name, created };
    return invoicePdf(layout(invoice, fonts), invoiceXml(invoice), fonts, details);
  }

  private words(templates: Templates, invoice: Invoice, what: string, start: string) {
    const sum = totals(invoice);
    const values = {
      number: invoice.number,
      original: invoice.cancels?.number ?? "",
      company: invoice.buyer.company,
      amount: money(sum.due),
      due_date: invoice.due,
      time: start,
      what,
    };
    return render(templates, invoice.cancels ? "storno" : "invoice", values);
  }

  /** Writes down the invoice and its document; in the same go as its number was taken. */
  private keep(tx: Tx, invoice: Invoice, pdf: Buffer, booking: string, start: string): void {
    const document: Document = { invoice, pdf: pdf.toString("base64") };
    tx.putDocument(`invoice:${invoice.number}`, gzipSync(JSON.stringify(document)));
    const sum = totals(invoice);
    tx.putInvoice({
      number: invoice.number,
      booking,
      email: invoice.buyer.email,
      company: invoice.buyer.company,
      issued: invoice.issued,
      service: invoice.service,
      start,
      total: sum.gross + sum.rounding,
      ...(invoice.cancels ? { cancels: invoice.cancels.number } : {}),
    });
  }

  private nextNumber(tx: Tx, preview: boolean): string {
    if (preview) return "DRAFT";
    const year = germanDay(this.options.now()).slice(0, 4);
    return `CC-${year}-${String(tx.nextInvoiceNumber()).padStart(4, "0")}`;
  }

  /** `preview`: nothing is kept or sent and no number is taken. */
  async issue(bookingId: unknown, billing: unknown, preview: boolean): Promise<Draft> {
    if (this.options.closed) throw new Refusal(409, "stripe");
    const given: Billing | undefined = billing === undefined ? undefined : decodeBilling(billing);
    if (billing !== undefined && !given) throw new Refusal(400, "bad-billing");
    const made = await this.options.database.atomically((tx) => {
      const booking = tx.bookings().find((b) => b.id === bookingId);
      if (!booking) throw new Refusal(404, "no-booking");
      if (!booking.size || !isBillable(booking)) {
        throw new Refusal(409, "not-billable");
      }
      const open = tx
        .invoices()
        .some((i) => i.booking === booking.id && !i.cancels && !i.cancelledBy);
      if (open) throw new Refusal(409, "already-invoiced");
      const buyer = given ?? booking.billing;
      if (!buyer) throw new Refusal(409, "no-billing");
      const settings = tx.settings() ?? DEFAULT_SETTINGS;
      const missing = missingSettings(settings);
      if (missing.length > 0 && !preview) throw new Refusal(409, "no-settings");
      const now = this.options.now();
      const issued = germanDay(now);
      const service = germanDay(booking.start);
      // To be paid before the session, and no later than the payment term.
      const term = germanDay(now + settings.paymentDays * 24 * 60 * 60 * 1000);
      const due = term < service ? term : service > issued ? service : issued;
      const templates = tx.templates();
      const what = whatText(booking);
      const start = whenText(booking.start, tx.account(booking.email)?.zone);
      const lines = linesOf(booking);
      // All that is paid for already, by credit or by money.
      const prepaid = booking.held.reduce((sum, p) => sum + received(booking, p), 0);
      const invoice: Invoice = {
        number: this.nextNumber(tx, preview),
        issued,
        service,
        due,
        seller: {
          ...settings,
          accountHolder: settings.accountHolder || settings.name,
        },
        buyer: { ...buyer, email: booking.email },
        lines,
        smallBusiness: settings.smallBusiness,
        prepaid,
        intro: "",
        payment: "",
        footer: "",
      };
      const values = {
        number: invoice.number,
        amount: money(totals(invoice).due),
        due_date: due,
        company: buyer.company,
        time: start,
        what,
      };
      invoice.intro = render(templates, "invoice_intro", values).body;
      invoice.payment =
        totals(invoice).due > 0
          ? render(templates, "invoice_payment", values).body
          : `${prepaid > 0 ? "Already paid: nothing" : "Nothing"} is to be paid.`;
      invoice.footer = render(templates, "invoice_footer", values).body;
      const pdf = this.build(invoice);
      if (!preview) {
        this.keep(tx, invoice, pdf, booking.id, start);
        if (given) tx.putBooking({ ...booking, billing: given });
      }
      const words = this.words(templates, invoice, what, start);
      return { invoice, booking: booking.id, pdf, words, missing, replyTo: settings.replyTo };
    });
    const { invoice, pdf, words, missing } = made;
    if (!preview) {
      await this.deliver(invoice, made.booking, pdf.toString("base64"), words, made.replyTo);
    }
    return { number: invoice.number, pdf: pdf.toString("base64"), ...words, missing };
  }

  /** A cancellation invoice (Storno): the same lines, taken back. */
  async cancel(number: unknown, preview: boolean): Promise<Draft> {
    if (typeof number !== "string") throw new Refusal(400, "bad-request");
    const { invoice: original } = await this.read(number);
    const made = await this.options.database.atomically((tx) => {
      const entry = tx.invoices().find((i) => i.number === number);
      if (!entry) throw new Refusal(404, "no-invoice");
      if (entry.cancels || entry.cancelledBy) throw new Refusal(409, "already-cancelled");
      const templates = tx.templates();
      const issued = germanDay(this.options.now());
      const invoice: Invoice = {
        ...original,
        number: this.nextNumber(tx, preview),
        issued,
        due: issued,
        lines: original.lines.map((line) => ({ ...line, quantity: -line.quantity })),
        prepaid: -original.prepaid,
        cancels: { number, issued: original.issued },
        payment: "",
      };
      const start = entry.start;
      const values = { original: number, company: invoice.buyer.company, time: start, what: "" };
      invoice.intro = render(templates, "storno_intro", values).body;
      const pdf = this.build(invoice);
      if (!preview) {
        this.keep(tx, invoice, pdf, entry.booking, start);
        tx.putInvoice({ ...entry, cancelledBy: invoice.number });
      }
      const words = this.words(templates, invoice, "", start);
      const replyTo = (tx.settings() ?? DEFAULT_SETTINGS).replyTo;
      return { invoice, booking: entry.booking, pdf, words, replyTo };
    });
    const { invoice, pdf, words } = made;
    if (!preview) {
      await this.deliver(invoice, made.booking, pdf.toString("base64"), words, made.replyTo);
    }
    return { number: invoice.number, pdf: pdf.toString("base64"), ...words, missing: [] };
  }

  /** The same document again, never a new number. */
  async resend(number: unknown): Promise<{ number: string }> {
    if (typeof number !== "string") throw new Refusal(400, "bad-request");
    const { invoice, pdf } = await this.read(number);
    const { entry, templates, replyTo } = await this.options.database.atomically((tx) => ({
      entry: tx.invoices().find((i) => i.number === number),
      templates: tx.templates(),
      replyTo: (tx.settings() ?? DEFAULT_SETTINGS).replyTo,
    }));
    const words = this.words(templates, invoice, "", entry?.start ?? "");
    await this.deliver(invoice, entry?.booking ?? "", pdf, words, replyTo);
    return { number };
  }

  private async deliver(
    { number, buyer }: Invoice,
    booking: string,
    pdf: string,
    words: { subject: string; body: string },
    replyTo: string,
  ): Promise<void> {
    const mail: Mail = toMail(words, {
      ...(replyTo ? { replyTo } : {}),
      attachments: [
        { name: `${number}.pdf`, type: "application/pdf", data: Buffer.from(pdf, "base64") },
      ],
    });
    try {
      await this.options.mails.send({ id: booking, email: buyer.email }, mail);
    } catch {
      console.error("account: an invoice mail could not be sent");
      throw new Refusal(503, "no-mail");
    }
    await this.options.database.atomically((tx) => {
      const entry = tx.invoices().find((i) => i.number === number);
      if (entry) tx.putInvoice({ ...entry, sent: this.options.now() });
    });
  }
}
