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

const lastDay = ({ until }: Discount): string => until ?? "9999";

/**
 * What a request of that address gets now: of what is valid the largest, never a sum. Of two that are
 * as large, the one that lasts longer.
 */
export function discountFor(tx: Tx, email: string, now: number): Discount | undefined {
  const [found] = tx
    .discounts()
    .filter((entry) => entry.email === email && !hasEnded(entry, now))
    .sort((a, b) => b.percent - a.percent || lastDay(b).localeCompare(lastDay(a)));
  return found;
}

/**
 * The thank-you for a testimonial (`feedback.ts`), beside what the operator has entered for that
 * address: only the larger one counts (`discountFor`). One that is there already is never shortened.
 */
export function giveThanks(tx: Tx, email: string, percent: number, until: string): void {
  const all = tx.discounts();
  // Whether the address has one makes no difference, or the refusal would tell.
  if (all.length >= MAX_DISCOUNTS) throw new Refusal(503, "feedback-full");
  const last = all.find((entry) => entry.email === email && entry.thanks)?.until ?? until;
  tx.putDiscount({ email, percent, until: last > until ? last : until, thanks: true });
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
      if (all.length >= MAX_DISCOUNTS && !all.some((e) => e.email === email && !e.thanks)) {
        throw new Refusal(409, "too-many-discounts");
      }
      tx.putDiscount({ email, percent: percent as number, ...(until ? { until } : {}) });
    });
  }

  /** The operator's own, or the thank-you. Nothing of it is kept. Bookings that have it keep it. */
  remove(email: string, thanks: boolean): Promise<void> {
    return this.database.atomically((tx) => tx.deleteDiscount(email, thanks));
  }
}
