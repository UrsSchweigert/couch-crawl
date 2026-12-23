import type { Product, Size } from "@couch-crawl/protocol";

/**
 * How credits are bought (D16). Until the Beta milestone there is only the fake one (D7), which
 * takes no money. A real one needs a purchase id, recorded before the money is taken, so that a
 * purchase whose account is deleted or whose answer is lost can be traced. The same holds for an
 * upgrade, which is applied also if the session began while it was paid.
 */
export interface Store {
  /** Whether the purchase of `count` credits of `product` went through. */
  buy(email: string, product: Product, count: number): Promise<boolean>;
  /** Whether the difference between two sizes was paid, for an upgrade. */
  upgrade(email: string, from: Size, to: Size): Promise<boolean>;
}

export const fakeStore: Store = { buy: async () => true, upgrade: async () => true };
