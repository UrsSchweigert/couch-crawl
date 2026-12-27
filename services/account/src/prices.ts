/**
 * What a booking costs: always the prices it was requested at, never those of today. What a credit
 * pays costs what was received for the credit, so that an invoice never states more or less.
 */
import { FIRST_PRICES, hostProduct, priceOf, type Product } from "@couch-crawl/protocol";
import type { Account, Booking } from "./database";

/** A trial has none. */
export const productsOf = ({ size, host }: Pick<Booking, "size" | "host">): Product[] => [
  ...(size ? [size] : []),
  ...(host ? [hostProduct(host)] : []),
];

/** Today's prices, to be kept with a new request. */
export const pricesNow = (products: Product[]): Booking["prices"] =>
  Object.fromEntries(products.map((product) => [product, priceOf(product)]));

/** Whether the page that asks has shown today's prices for all of it. */
export const shownNow = (products: Product[], shown: unknown): boolean =>
  products.every((product) => (shown as Booking["prices"])?.[product] === priceOf(product));

/**
 * null: nobody knows what was received for it. So it is for what a credit of unknown worth paid,
 * and for what was paid on a booking that kept no prices: it may have been a gift.
 */
export const priceIn = (
  { prices, held }: Pick<Booking, "prices" | "held">,
  product: Product,
): number | null => {
  const price = prices?.[product];
  if (price !== undefined) return price;
  return held.includes(product) ? null : FIRST_PRICES[product];
};

/** All of them, to be written down before something is paid. */
export const pricesOf = (booking: Booking): NonNullable<Booking["prices"]> =>
  Object.fromEntries(productsOf(booking).map((product) => [product, priceIn(booking, product)]));

export const dueOf = (booking: Pick<Booking, "size" | "host" | "held">): Product[] =>
  productsOf(booking).filter((product) => !booking.held.includes(product));

/** EUR still to pay. */
export const amountDue = (booking: Booking): number =>
  dueOf(booking).reduce((sum, product) => sum + (priceIn(booking, product) ?? 0), 0);

function change(account: Account, product: Product, by: number, worth: number[]): Account {
  return {
    ...account,
    credits: { ...account.credits, [product]: (account.credits[product] ?? 0) + by },
    worth: { ...account.worth, [product]: worth },
  };
}

/** More than there are credits: a program that does not know of it has spent some. */
const worthOf = ({ worth, credits }: Account, product: Product): number[] => {
  const known = worth?.[product] ?? [];
  return known.length > (credits[product] ?? 0) ? [] : known;
};

/** `price`: what was received for it; 0 for a gift, null if nobody knows. */
export const giveCredit = (account: Account, product: Product, price: number | null): Account =>
  change(account, product, 1, [...worthOf(account, product), ...(price === null ? [] : [price])]);

/**
 * One credit is spent: the oldest that was paid for, then a gift, then one of unknown worth.
 * `offered`: the prices of those that the lead can still have as money instead. They go last, or
 * that choice would be lost while another credit could have paid.
 */
export function spendCredit(
  account: Account,
  product: Product,
  offered: number[] = [],
): { account: Account; price: number | null } {
  const worth = worthOf(account, product);
  const left = [...offered];
  const free = worth.map((price) => {
    const found = left.indexOf(price);
    if (found >= 0) left.splice(found, 1);
    return found < 0;
  });
  const unknown = account.credits[product] > worth.length;
  if (worth.length > 0 && unknown && !free.includes(true)) {
    return { account: change(account, product, -1, worth), price: null };
  }
  const may = (index: number): boolean => free[index]! || !free.includes(true);
  const paid = worth.findIndex((price, index) => price > 0 && may(index));
  const at =
    paid >= 0
      ? paid
      : Math.max(
          0,
          worth.findIndex((_, index) => may(index)),
        );
  const rest = worth.filter((_, index) => index !== at);
  return { account: change(account, product, -1, rest), price: worth[at] ?? null };
}

/** The account without one credit for which exactly `price` was received; undefined if there is none. */
export function removeCredit(
  account: Account,
  product: Product,
  price: number,
): Account | undefined {
  const worth = worthOf(account, product);
  const at = worth.indexOf(price);
  if (at < 0) return undefined;
  return change(
    account,
    product,
    -1,
    worth.filter((_, index) => index !== at),
  );
}

/** How many credits there are for which exactly `price` was received. */
export const countCredits = (account: Account, product: Product, price: number): number =>
  worthOf(account, product).filter((one) => one === price).length;

/** The operator takes one back: the other way round, so that what was paid for goes last. */
export function takeCredit(account: Account, product: Product): Account {
  const worth = worthOf(account, product);
  if (account.credits[product] > worth.length) return change(account, product, -1, worth);
  const gift = worth.lastIndexOf(0);
  const at = gift >= 0 ? gift : worth.length - 1;
  return change(
    account,
    product,
    -1,
    worth.filter((_, index) => index !== at),
  );
}
