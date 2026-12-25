/**
 * The few calls of Stripe's API that are needed, over plain HTTPS. Written from the reference in
 * Stripe's own library (npm `stripe` 23.4.0), whose API version is pinned here: Stripe answers in
 * its form until this line is changed.
 *
 * Test mode only: a live key is refused before anything is sent, and an answer from live mode is
 * refused too. Taking real money is a decision of the owner (docs/decisions.md) and a change here.
 */
export const API_VERSION = "2026-12-16.endive";
export const STRIPE_URL = "https://api.stripe.com";
const TIMEOUT_MS = 8_000;

export interface StripeKeys {
  /** A restricted key, or a secret one, of the test mode. */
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

export const isTestKey = (key: string): boolean => /^(sk|rk)_test_[A-Za-z0-9_]{10,}$/.test(key);

export interface ClientOptions {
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
    if (!isTestKey(secret)) throw new StripeError(0, "not-a-test-key");
    let status = 0;
    let answer: { livemode?: unknown; error?: { type?: unknown; code?: unknown } };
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
    // Lists have no such field; a deleted object neither.
    if (answer.livemode === true) throw new StripeError(status, "live-mode");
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
