import type { Product } from "@couch-crawl/protocol";

/**
 * How a confirmed request is paid (D16, D19). Until the Beta milestone no money is taken (D7): on
 * one computer there is this fake one, and a public server has none, so that the operator marks a
 * booking as paid. With Stripe switched on (`stripe/payments.ts`) neither is used. A real one needs a purchase id, recorded before the money is taken, so that a
 * payment for a booking that fell through meanwhile, or whose answer is lost, can be traced, and the amount, which is
 * the booking's own (`prices.ts`) and not that of the tariffs.
 */
export interface Store {
  /** Whether what is due for these products was paid. */
  pay(email: string, due: Product[]): Promise<boolean>;
}

export const fakeStore: Store = { pay: async () => true };
