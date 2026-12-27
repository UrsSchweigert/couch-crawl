/**
 * A stand-in for Stripe, for tests and for trying things out on one computer (`STRIPE=fake npm run
 * dev:account`). Written from the API reference in Stripe's own library (npm `stripe` 23.4.0, API
 * version `API_VERSION`): the calls that `payments.ts` makes, their checks, the states of an
 * invoice, idempotency keys, signed webhooks, and a page to pay on. It takes no money and knows no
 * card. That it answers as Stripe does is what the owner's first try in Stripe's test mode shows.
 */
import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readBody } from "../../../game/src/readBody";
import type { Mode } from "../mode";
import { API_VERSION, type StripeKeys } from "./client";
import { sign } from "./signature";

/** Made up here; at Stripe they open nothing. */
export const fakeKeys = (mode: Mode): StripeKeys => ({
  key: `rk_${mode}_${"fake".repeat(6)}`,
  webhooks: [`whsec_${mode}${"fake".repeat(8)}`],
});
export const FAKE_KEYS = fakeKeys("test");

type Thing = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** `a[b][0][c]=d` back to what it was; every value is text, as Stripe gets it. */
export function decodeForm(text: string): Thing {
  const root: Thing = {};
  for (const [name, value] of new URLSearchParams(text)) {
    const path = name.replace(/\]/g, "").split("[");
    let at = root;
    for (const part of path.slice(0, -1)) at = at[part] ??= {};
    at[path.at(-1)!] = value;
  }
  return root;
}

class Refused extends Error {
  constructor(
    readonly status: number,
    readonly type: string,
    readonly code?: string,
  ) {
    super(code ?? type);
  }
}
const invalid = (code: string): Refused => new Refused(400, "invalid_request_error", code);

export interface FakeOptions {
  port?: number;
  now?: () => number;
  /** Where events go; without it they wait in `events`. */
  webhook?: string | undefined;
  /** What it says of itself, and the key it takes. Its money is as made up in `live`. */
  mode?: Mode;
}

/** How a payment is made on the page. */
export type Method = "card" | "customer_balance"; // The second is a bank transfer: not offered.

export class FakeStripe {
  readonly customers = new Map<string, Thing>();
  readonly invoices = new Map<string, Thing>();
  readonly payments = new Map<string, Thing>();
  readonly intents = new Map<string, Thing>();
  readonly disputes: Thing[] = [];
  /** Every event there was, the oldest first. */
  readonly events: Thing[] = [];
  /** Every call: `POST /v1/invoices`. */
  readonly calls: { what: string; key?: string | undefined; params: Thing }[] = [];
  /**
   * What goes wrong with the next call that matches: refused before it is done, or done with the
   * answer lost.
   */
  trouble: { what: RegExp; kind: "down" | "lost" }[] = [];
  /** It takes every call and answers none. */
  silent = false;
  private readonly answers = new Map<string, { request: string; status: number; body: string }>();
  private count = 0;
  private http = createServer((request, response) => void this.serve(request, response));
  url = "";

  readonly mode: Mode;
  readonly keys: StripeKeys;
  private readonly livemode: boolean;

  constructor(private readonly options: FakeOptions = {}) {
    this.mode = options.mode ?? "test";
    this.keys = fakeKeys(this.mode);
    this.livemode = this.mode === "live";
  }

  async start(): Promise<this> {
    await new Promise<void>((resolve, reject) => {
      this.http.once("error", reject);
      this.http.listen(this.options.port ?? 0, "127.0.0.1", resolve);
    });
    this.url = `http://127.0.0.1:${(this.http.address() as { port: number }).port}`;
    return this;
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      this.http.close(() => resolve());
      this.http.closeAllConnections();
    });
  }

  private now(): number {
    return Math.floor((this.options.now ?? Date.now)() / 1000);
  }
  /** Letters only, so that tests can look for digits that should not be in a log. */
  private id(kind: string): string {
    const letters = [...randomBytes(20)].map((byte) => String.fromCharCode(97 + (byte % 26)));
    return `${kind}_${letters.join("")}`;
  }

  private async serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", this.url);
    const text = (await readBody(request, 1_000_000)) ?? "";
    if (url.pathname.startsWith("/pay/")) return this.page(request, response, url, text);
    const what = `${request.method} ${url.pathname}`;
    const params = decodeForm(request.method === "POST" ? text : url.search.slice(1));
    const key = request.headers["idempotency-key"] as string | undefined;
    this.calls.push({ what, key, params });
    if (this.silent) return void response.destroy();
    const trouble = this.trouble.findIndex((one) => one.what.test(what));
    const kind = trouble < 0 ? undefined : this.trouble.splice(trouble, 1)[0]!.kind;
    const answer = (status: number, body: string): void => {
      if (kind === "lost") return void response.destroy();
      response.writeHead(status, { "Content-Type": "application/json" }).end(body);
    };
    const failed = ({ status, type, code }: Refused): void =>
      answer(status, JSON.stringify({ error: { type, code, message: "made up" } }));
    if (request.headers.authorization !== `Bearer ${this.keys.key}`) {
      return failed(new Refused(401, "invalid_request_error"));
    }
    if (request.headers["stripe-version"] !== API_VERSION) return failed(invalid("version"));
    if (request.method === "POST" && !key) return failed(invalid("idempotency_key_missing"));
    const asked = `${what}\n${text}`;
    const before = key === undefined ? undefined : this.answers.get(key);
    if (before) {
      if (before.request !== asked) return failed(new Refused(400, "idempotency_error"));
      return answer(before.status, before.body);
    }
    if (kind === "down") {
      const body = JSON.stringify({ error: { type: "api_error" } });
      // As at Stripe, the same key gets the same failure again.
      if (key) this.answers.set(key, { request: asked, status: 500, body });
      return answer(500, body);
    }
    try {
      const body = JSON.stringify(this.act(request.method ?? "", url.pathname, params));
      if (key) this.answers.set(key, { request: asked, status: 200, body });
      answer(200, body);
    } catch (error) {
      failed(error instanceof Refused ? error : new Refused(500, "api_error"));
    }
  }

  private act(method: string, path: string, params: Thing): Thing {
    const [, , kind = "", id, action] = path.split("/");
    const list = (data: Thing[]): Thing => ({
      ...{ object: "list", has_more: false },
      data: data.slice(0, Number(params.limit ?? 10)),
    });
    const what = `${method} ${kind}${id ? "/id" : ""}${action ? `/${action}` : ""}`;
    const invoice = (): Thing => {
      const found = this.invoices.get(id!);
      if (!found) throw new Refused(404, "invalid_request_error", "resource_missing");
      return found;
    };
    switch (what) {
      case "POST customers": {
        const made = { id: this.id("cus"), object: "customer", livemode: this.livemode, ...params };
        this.customers.set(made.id, made);
        return made;
      }
      case "POST invoices":
        return this.draft(params);
      case "GET invoices":
        return list(
          [...this.invoices.values()].filter((i) => i.customer === params.customer).reverse(),
        );
      case "GET invoices/id":
        return invoice();
      case "DELETE invoices/id":
        if (invoice().status !== "draft") throw invalid("invoice_not_editable");
        this.invoices.delete(id!);
        return { id, object: "invoice", deleted: true };
      case "POST invoices/id/add_lines": {
        const draft = invoice();
        if (draft.status !== "draft") throw invalid("invoice_not_editable");
        for (const line of Object.values(params.lines as Thing)) {
          const cents = Number(line.amount);
          if (!Number.isInteger(cents) || !line.description) throw invalid("parameter_invalid");
          if (Number(line.period.end) < Number(line.period.start)) throw invalid("period");
          draft.lines.data.push({ ...line, amount: cents });
          draft.total += cents;
        }
        draft.amount_remaining = draft.total;
        return draft;
      }
      case "POST invoices/id/finalize": {
        const draft = invoice();
        if (draft.status !== "draft") throw invalid("invoice_already_finalized");
        const number = `${this.livemode ? "LIVE" : "TEST"}-${String(++this.count).padStart(4, "0")}`;
        const page = `${this.url}/pay/${id}`;
        Object.assign(draft, { status: "open", number, hosted_invoice_url: page });
        Object.assign(draft, { invoice_pdf: `${page}/pdf` });
        draft.status_transitions.finalized_at = this.now();
        return draft;
      }
      case "POST invoices/id/void":
        if (!["open", "uncollectible"].includes(invoice().status as string)) {
          throw invalid("invoice_not_voidable");
        }
        this.void(id!);
        return invoice();
      case "GET invoice_payments": {
        const intent = params.payment?.payment_intent as string | undefined;
        return list(
          [...this.payments.values()].filter(
            (p) =>
              (!params.invoice || p.invoice === params.invoice) &&
              (!params.status || p.status === params.status) &&
              (!intent || p.payment.payment_intent === intent),
          ),
        );
      }
      case "GET payment_intents/id": {
        const found = this.intents.get(id!);
        if (!found) throw new Refused(404, "invalid_request_error", "resource_missing");
        const expanded = Object.values((params.expand ?? {}) as Thing);
        if (!expanded.includes("latest_charge.balance_transaction")) {
          return { ...found, latest_charge: found.latest_charge.id };
        }
        return found;
      }
      case "GET disputes":
        return list(this.disputes.filter((d) => d.payment_intent === params.payment_intent));
    }
    throw new Refused(404, "invalid_request_error");
  }

  private draft(params: Thing): Thing {
    if (!this.customers.has(params.customer as string)) throw invalid("resource_missing");
    if (params.collection_method !== "send_invoice") throw invalid("collection_method");
    // As Stripe: no invoice that is to be sent for a customer without an address.
    if (!this.customers.get(params.customer as string)?.email) throw invalid("email_invalid");
    const due = Number(params.due_date);
    if (!(due > this.now())) throw invalid("due_date");
    const fields = Object.values((params.custom_fields ?? {}) as Thing);
    const long = fields.some((f) => !f.value || f.name.length > 40 || f.value.length > 140);
    if (fields.length > 4 || long) throw invalid("custom_fields");
    // What is not said here depends on settings in the dashboard; ours says it.
    const methods = Object.values((params.payment_settings?.payment_method_types ?? {}) as Thing);
    if (methods.length === 0) throw invalid("invoice_no_payment_method_types");
    const made: Thing = {
      payment_settings: { payment_method_types: methods },
      ...{
        id: this.id("in"),
        object: "invoice",
        livemode: this.livemode,
        status: "draft",
        number: null,
      },
      ...{ customer: params.customer, currency: params.currency, total: 0, amount_remaining: 0 },
      ...{ due_date: due, description: params.description, footer: params.footer },
      ...{ custom_fields: fields, metadata: params.metadata ?? {}, created: this.now() },
      ...{ hosted_invoice_url: null, invoice_pdf: null, lines: { object: "list", data: [] } },
      status_transitions: { finalized_at: null, paid_at: null, voided_at: null },
      ...{ pre_payment_credit_notes_amount: 0, post_payment_credit_notes_amount: 0 },
    };
    this.invoices.set(made.id as string, made);
    return made;
  }

  /** As Stripe sends it: `t` and `v1`, over the body as it goes out. */
  signed(event: unknown, secret = this.keys.webhooks[0]!, seconds = this.now()) {
    const body = JSON.stringify(event);
    return { body, signature: `t=${seconds},v1=${sign(body, secret, seconds)}` };
  }

  /** Says that something happened, and sends it if there is somebody to send it to. */
  async tell(type: string, object: Thing): Promise<Thing> {
    const event = {
      ...{ id: this.id("evt"), object: "event", api_version: API_VERSION, livemode: this.livemode },
      ...{ created: this.now(), type, data: { object: structuredClone(object) } },
    };
    this.events.push(event);
    if (this.options.webhook) await this.deliver(event);
    return event;
  }

  async deliver(event: Thing, to = this.options.webhook!): Promise<number> {
    const { body, signature } = this.signed(event);
    const headers = { "stripe-signature": signature, "content-type": "application/json" };
    try {
      return (await fetch(to, { method: "POST", headers, body })).status;
    } catch {
      return 0;
    }
  }

  /** Somebody pays on the page. `fee`: 1.5 % and 0.25 EUR, about what a card costs. */
  async pay(id: string, method: Method = "card"): Promise<void> {
    const invoice = this.invoices.get(id)!;
    if (invoice.status !== "open") throw new Error("it is not open");
    if (!invoice.payment_settings.payment_method_types.includes(method)) {
      throw new Error("it is not paid that way");
    }
    const amount = invoice.total - invoice.pre_payment_credit_notes_amount;
    const intent = this.id("pi");
    const fee = Math.round(amount * 0.015) + 25;
    const charge = {
      ...{
        id: this.id("ch"),
        object: "charge",
        livemode: this.livemode,
        payment_intent: intent,
        amount,
      },
      ...{ amount_refunded: 0, disputed: false, payment_method_details: { type: method } },
      balance_transaction: { amount, fee, net: amount - fee, currency: "eur" },
    };
    this.intents.set(intent, {
      ...{ id: intent, object: "payment_intent", livemode: this.livemode, latest_charge: charge },
    });
    const payment = {
      ...{ id: this.id("inpay"), object: "invoice_payment", livemode: this.livemode, invoice: id },
      ...{ status: "paid", payment: { type: "payment_intent", payment_intent: intent } },
    };
    this.payments.set(payment.id, payment);
    Object.assign(invoice, { status: "paid", amount_remaining: 0 });
    invoice.status_transitions.paid_at = this.now();
    await this.tell("invoice_payment.paid", payment);
    await this.tell("invoice.paid", invoice);
  }

  private charge(invoice: string): Thing {
    const paid = [...this.payments.values()].find((p) => p.invoice === invoice)!;
    return this.intents.get(paid.payment.payment_intent as string)!.latest_charge as Thing;
  }

  /** The owner pays back in the dashboard, all of it or some cents. */
  async refund(invoice: string, cents?: number): Promise<void> {
    const charge = this.charge(invoice);
    charge.amount_refunded += cents ?? charge.amount - charge.amount_refunded;
    await this.tell("charge.refunded", charge);
  }

  /** The payer's bank takes the money back; Stripe takes 20 EUR for that. */
  async dispute(invoice: string): Promise<Thing> {
    const charge = this.charge(invoice);
    charge.disputed = true;
    const dispute = {
      ...{
        id: this.id("du"),
        object: "dispute",
        livemode: this.livemode,
        status: "needs_response",
      },
      payment_intent: charge.payment_intent,
      balance_transactions: [{ amount: -charge.amount, fee: 2000, currency: "eur" }],
    };
    this.disputes.push(dispute);
    await this.tell("charge.dispute.created", dispute);
    return dispute;
  }

  void(id: string): void {
    const invoice = this.invoices.get(id)!;
    invoice.status = "void";
    invoice.status_transitions.voided_at = this.now();
  }

  /** The page to pay on: as plain as can be, and with no field for a card. */
  private async page(
    request: IncomingMessage,
    response: ServerResponse,
    url: URL,
    text: string,
  ): Promise<void> {
    const invoice = this.invoices.get(url.pathname.split("/")[2] ?? "");
    if (!invoice) return void response.writeHead(404).end();
    if (request.method === "POST" && invoice.status === "open") {
      await this.pay(invoice.id as string, decodeForm(text).method as Method);
      return void response.writeHead(303, { Location: url.pathname }).end();
    }
    const safe = (value: unknown): string =>
      String(value).replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
    const eur = (cents: number): string => `${(cents / 100).toFixed(2)} EUR`;
    const lines = (invoice.lines.data as Thing[]).map(
      (line) => `<tr><td>${safe(line.description)}<td>${eur(line.amount as number)}`,
    );
    const fields = (invoice.custom_fields as Thing[]).map(
      ({ name, value }) => `<tr><td>${safe(name)}<td>${safe(value)}`,
    );
    const pay =
      invoice.status === "open"
        ? `<form method="post"><button name="method" value="card">Pay by card (made up)</button></form>`
        : `<p><strong>This invoice is ${safe(invoice.status)}.</strong></p>`;
    const token = createHash("sha256").update(String(invoice.id)).digest("hex").slice(0, 8);
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(
      `<!doctype html><html lang="en"><title>Stand-in for Stripe</title>
      <style>body{font:16px/1.5 system-ui;max-width:44rem;margin:3rem auto;padding:0 1rem}
      td{padding:.2rem 1rem .2rem 0}button{font:inherit;padding:.5rem 1rem;margin-right:.5rem}
      pre{font:inherit;color:#555;white-space:pre-wrap}</style>
      <p>Stand-in for Stripe's page, on this computer only. No money moves. (${token})</p>
      <h1>Invoice ${safe(invoice.number)}: ${eur(invoice.total as number)}</h1>
      <p>${safe(invoice.description)}</p><table>${lines.join("")}${fields.join("")}</table>
      ${pay}<pre>${safe(invoice.footer)}</pre></html>`,
    );
  }
}
