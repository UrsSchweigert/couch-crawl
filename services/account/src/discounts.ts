/**
 * Discounts by address, entered by the operator (docs/specs/pricing.md, "Discounts"). One counts for
 * the requests that its account makes while it is valid; each booking keeps what it was requested at.
 */
import type { Database, Discount, Tx } from "./database";
import { MAX_DISCOUNTS } from "./limits";
import { Refusal } from "./refusal";
import { germanDay, isDate } from "./times";

export interface DiscountView extends Discount {
  /** Its last day is over: it is deleted by itself some time later. */
  ended?: true;
}

const hasEnded = ({ until }: Discount, now: number): boolean =>
  until !== undefined && germanDay(now) > until;

/** What a request of that address gets now. */
export function discountFor(tx: Tx, email: string, now: number): Discount | undefined {
  const found = tx.discounts().find((discount) => discount.email === email);
  return found && !hasEnded(found, now) ? found : undefined;
}

export class Discounts {
  constructor(
    private readonly database: Database,
    private readonly now: () => number,
  ) {}

  list(): Promise<DiscountView[]> {
    return this.database.atomically((tx) =>
      tx
        .discounts()
        .sort((a, b) => a.email.localeCompare(b.email))
        .map((entry) => ({ ...entry, ...(hasEnded(entry, this.now()) ? { ended: true } : {}) })),
    );
  }

  /** Enters one, or changes the one there is. `email`: in the one form that accounts have. */
  async put(email: string, percent: unknown, until: unknown): Promise<void> {
    if (!Number.isInteger(percent) || (percent as number) < 1 || (percent as number) > 100) {
      throw new Refusal(400, "bad-percent");
    }
    if (until !== undefined && (!isDate(until) || until < germanDay(this.now()))) {
      throw new Refusal(400, "bad-until");
    }
    await this.database.atomically((tx) => {
      const all = tx.discounts();
      if (all.length >= MAX_DISCOUNTS && !all.some((entry) => entry.email === email)) {
        throw new Refusal(409, "too-many-discounts");
      }
      tx.putDiscount({ email, percent: percent as number, ...(until ? { until } : {}) });
    });
  }

  /** Nothing of it is kept. Bookings that have it keep it. */
  remove(email: string): Promise<void> {
    return this.database.atomically((tx) => tx.deleteDiscount(email));
  }
}
