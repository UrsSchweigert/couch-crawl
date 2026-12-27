/**
 * The few calls of Stripe's API that are needed, over plain HTTPS. Written from the reference in
 * Stripe's own library (npm `stripe` 23.4.0), whose API version is pinned here: Stripe answers in
 * its form until this line is changed.
 *
 * It is told whether it works in Stripe's test mode or in live mode, where money is real. A key of the
 * other one is refused before anything is sent, and so is an answer from the other one.
 */
import type { Mode } from "../mode";

export const API_VERSION = "2026-12-16.endive";
export const STRIPE_URL = "https://api.stripe.com";
const TIMEOUT_MS = 8_000;

export interface StripeKeys {
  /** A restricted key, or a secret one, of the mode that is set. */
  key: string;
  /** Signing secrets of the webhook endpoint: more than one while it is being replaced. */
  webhooks: string[];
}

/** `code`: a short word, never text of Stripe's, which may repeat what was sent. */
export class StripeError extends Error {
  constructor(
    /** 0: no answer, so nobody knows whether it was done. */
    readonly status: number,
    readonly code: string,
  ) {
    super(`Stripe: ${status} ${code}`);
    this.name = "StripeError";
  }
}

export type Params = { [name: string]: Param };
type Param = string | number | boolean | undefined | Param[] | Params;

/** `a[b][0][c]=d`, as Stripe reads it. */
export function encodeForm(params: Params): string {
  const pairs: string[] = [];
  const add = (name: string, value: Param): void => {
    if (value === undefined) return;
    if (Array.isArray(value)) value.forEach((one, index) => add(`${name}[${index}]`, one));
    else if (typeof value === "object") {
      for (const [key, one] of Object.entries(value)) add(`${name}[${key}]`, one);
    } else pairs.push(`${encodeURIComponent(name)}=${encodeURIComponent(value)}`);
  };
  for (const [name, value] of Object.entries(params)) add(name, value);
  return pairs.join("&");
}

export const isKeyOf = (mode: Mode, key: string): boolean =>
  new RegExp(`^(sk|rk)_${mode}_[A-Za-z0-9_]{10,}$`).test(key);

/** Lists and deleted objects do not say of which mode they are; what is in a list does. */
function isOf(mode: Mode, answer: { livemode?: unknown; data?: unknown }): boolean {
  const things = [answer, ...(Array.isArray(answer.data) ? (answer.data as unknown[]) : [])];
  return things.every((thing) => {
    const said = (thing as { livemode?: unknown } | null)?.livemode;
    return said === undefined || said === (mode === "live");
  });
}

export interface ClientOptions {
  mode: Mode;
  keys: () => Promise<StripeKeys>;
  /** Another address than Stripe's, for the fake. */
  url?: string | undefined;
}

export class StripeClient {
  constructor(private readonly options: ClientOptions) {}

  get<T>(path: string, params: Params = {}): Promise<T> {
    const query = encodeForm(params);
    return this.call<T>("GET", query ? `${path}?${query}` : path);
  }

  /** `key`: the same for the same thing, so that asking again does it once. */
  post<T>(path: string, params: Params, key: string): Promise<T> {
    return this.call<T>("POST", path, params, key);
  }

  delete(path: string): Promise<unknown> {
    return this.call("DELETE", path);
  }

  private async call<T>(method: string, path: string, params?: Params, key?: string): Promise<T> {
    let secret: string;
    try {
      secret = (await this.options.keys()).key;
    } catch {
      throw new StripeError(0, "no-key");
    }
    const { mode } = this.options;
    if (!isKeyOf(mode, secret)) throw new StripeError(0, `not-a-${mode}-key`);
    let status = 0;
    let answer: { livemode?: unknown; data?: unknown; error?: { type?: unknown; code?: unknown } };
    try {
      const response = await fetch(`${this.options.url ?? STRIPE_URL}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${secret}`,
          "stripe-version": API_VERSION,
          ...(params ? { "content-type": "application/x-www-form-urlencoded" } : {}),
          ...(key ? { "idempotency-key": key } : {}),
        },
        ...(params ? { body: encodeForm(params) } : {}),
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      answer = (await response.json()) as typeof answer;
      status = response.status;
    } catch {
      throw new StripeError(status, "no-answer");
    }
    if (status !== 200) {
      const { type, code } = answer.error ?? {};
      const word = [code, type].find((x) => typeof x === "string" && /^[a-z_]{1,60}$/.test(x));
      throw new StripeError(status, (word as string | undefined) ?? "refused");
    }
    if (!isOf(mode, answer)) {
      throw new StripeError(status, mode === "live" ? "test-mode" : "live-mode");
    }
    return answer as T;
  }
}

/** The fields that are read of Stripe's objects; `null` as Stripe says it. */
export interface StripeInvoice {
  id: string;
  status: "draft" | "open" | "paid" | "uncollectible" | "void" | null;
  number: string | null;
  currency: string;
  total: number;
  amount_remaining: number;
  due_date: number | null;
  hosted_invoice_url?: string | null;
  invoice_pdf?: string | null;
  metadata: Record<string, string> | null;
  status_transitions: { finalized_at: number | null; paid_at: number | null };
  pre_payment_credit_notes_amount: number;
  post_payment_credit_notes_amount: number;
}

export interface List<T> {
  data: T[];
}

export interface InvoicePayment {
  invoice: string | { id: string };
  payment: { type: string; payment_intent?: string | { id: string } };
}

export interface BalanceTransaction {
  amount: number;
  fee: number;
  currency: string;
}

export interface PaymentIntent {
  id: string;
  latest_charge: {
    amount_refunded: number;
    disputed: boolean;
    payment_method_details: { type: string } | null;
    balance_transaction: BalanceTransaction | null;
  } | null;
}

export interface Dispute {
  status: string;
  balance_transactions: BalanceTransaction[];
}

export const idOf = (value: string | { id: string }): string =>
  typeof value === "string" ? value : value.id;
