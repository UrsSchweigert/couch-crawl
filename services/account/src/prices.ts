/** What a booking costs: always the prices it was requested at, never those of today. */
import { FIRST_PRICES, hostProduct, priceOf, type Product } from "@couch-crawl/protocol";
import type { Booking } from "./database";

/** A trial has none. */
export const productsOf = ({ size, host }: Pick<Booking, "size" | "host">): Product[] => [
  ...(size ? [size] : []),
  ...(host ? [hostProduct(host)] : []),
];

/** Today's prices, to be kept with a new request. */
export const pricesNow = (products: Product[]): Booking["prices"] =>
  Object.fromEntries(products.map((product) => [product, priceOf(product)]));

export const priceIn = ({ prices }: Pick<Booking, "prices">, product: Product): number =>
  prices?.[product] ?? FIRST_PRICES[product];

export const dueOf = (booking: Booking): Product[] =>
  productsOf(booking).filter((product) => !booking.held.includes(product));

/** EUR still to pay. */
export const amountDue = (booking: Booking): number =>
  dueOf(booking).reduce((sum, product) => sum + priceIn(booking, product), 0);
