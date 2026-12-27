/**
 * What a booking costs: always the prices it was requested at, never those of today. What a credit
 * pays costs what was received for the credit, so that an invoice never states more or less.
 */
import {
  FIRST_PRICES,
  discounted,
  hostProduct,
  priceOf,
  type Product,
} from "@couch-crawl/protocol";
import type { Account, Booking } from "./database";

/** A trial has none. */
export const productsOf = ({ size, host }: Pick<Booking, "size" | "host">): Product[] => [
  ...(size ? [size] : []),
  ...(host ? [hostProduct(host)] : []),
];

type Amounts = Partial<Record<Product, number>>;

/** Today's prices with `percent` off, to be kept with a new request. */
export const pricesNow = (products: Product[], percent = 0): Amounts =>
  Object.fromEntries(products.map((product) => [product, discounted(priceOf(product), percent)]));

/** Whether the page that asks has shown `prices` for all of it. */
export const shownNow = (prices: Amounts, shown: unknown): boolean =>
  (Object.keys(prices) as Product[]).every(
    (product) => (shown as Amounts | undefined)?.[product] === prices[product],
  );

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

/**
 * What is not paid yet. What a discount leaves nothing of is not due: neither money nor a credit
 * pays for it, and so nothing comes back for it either.
 */
export const dueOf = (
  booking: Pick<Booking, "size" | "host" | "held" | "prices" | "discount">,
): Product[] =>
  isFree(booking) ? [] : productsOf(booking).filter((product) => !booking.held.includes(product));

/** The operator's discount covers all of it. */
export const isFree = ({ discount }: Pick<Booking, "discount">): boolean =>
  discount?.percent === 100;

/** Whole cents that `products` cost in this booking; what nobody knows counts as nothing. */
export const centsOf = (booking: Pick<Booking, "prices" | "held">, products: Product[]): number =>
  products.reduce((sum, p) => sum + Math.round((priceIn(booking, p) ?? 0) * 100), 0);

/** Cents still to pay. */
export const centsDue = (booking: Booking): number => centsOf(booking, dueOf(booking));

/** EUR still to pay. */
export const amountDue = (booking: Booking): number => centsDue(booking) / 100;

/** "159.20 EUR" */
export const eurText = (eur: number): string => `${eur.toFixed(2)} EUR`;

/**
 * The discount on what is not paid by credit: EUR without it and with it. Undefined if there is none,
 * or credits paid for everything: what a credit pays is not reduced.
 */
export function discountOf(
  booking: Booking,
  products = productsOf(booking),
): { percent: number; normal: number; price: number } | undefined {
  const { discount, byCredit = [] } = booking;
  const reduced = products.filter((product) => !byCredit.includes(product));
  if (!discount || reduced.length === 0) return undefined;
  const normal = reduced.reduce((sum, product) => sum + (discount.normal[product] ?? 0), 0);
  return { percent: discount.percent, normal, price: centsOf(booking, reduced) / 100 };
}

/** "20% discount on the normal price of 199.00 EUR"; empty without one. */
export function discountText(booking: Booking, products?: Product[]): string {
  const found = discountOf(booking, products);
  return found ? `${found.percent}% discount on the normal price of ${eurText(found.normal)}` : "";
}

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
