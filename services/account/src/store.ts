/**
 * How credits are bought (D16). Until the Beta milestone there is only the fake one (D7), which
 * takes no money. A real one needs a purchase id, recorded before the money is taken, so that a
 * purchase whose account is deleted or whose answer is lost can be traced.
 */
export interface Store {
  /** Whether the purchase went through. */
  buy(email: string, credits: number): Promise<boolean>;
}

export const fakeStore: Store = { buy: async () => true };
