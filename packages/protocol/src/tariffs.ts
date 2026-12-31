/**
 * What can be bought (D15, `docs/specs/pricing.md`): a play session by group size, and the owner
 * as its host. Amounts in EUR, final: no VAT is charged (§ 19 UStG). The website repeats them
 * by hand, and its test compares.
 */
export const SIZES = ["small", "medium", "full"] as const;
export type Size = (typeof SIZES)[number];

export const HOSTS = ["kickoff", "session"] as const;
export type Host = (typeof HOSTS)[number];

/** One credit is one of these. */
export const PRODUCTS = ["small", "medium", "full", "host-kickoff", "host-session"] as const;
export type Product = (typeof PRODUCTS)[number];
export type Credits = Record<Product, number>;

/** A trial lets in so many. */
export const TRIAL_PLAYERS = 2;

/** `seats` is what the game server lets in; `from` only says who the size is meant for. */
export const SIZE_TARIFFS: Record<Size, { from: number; seats: number; price: number }> = {
  small: { from: 4, seats: 5, price: 99 },
  medium: { from: 6, seats: 7, price: 149 },
  full: { from: 8, seats: 10, price: 199 },
};

/** How long a kick-off lasts is assumed (`ops/QUESTIONS.md`, Q21). */
export const KICKOFF_MINUTES = 20;

/**
 * Players, lead and host can come so long before the booked start (the owner's word of 2026-12-30,
 * #157). It is a gift: the run can start from the booked start on, and the end stays where it is.
 */
export const EARLY_MINUTES = 10;
export const HOST_PRICES: Record<Host, number> = { kickoff: 50, session: 150 };

export const hostProduct = (host: Host): Product => `host-${host}`;

export const priceOf = (product: Product): number =>
  product === "host-kickoff"
    ? HOST_PRICES.kickoff
    : product === "host-session"
      ? HOST_PRICES.session
      : SIZE_TARIFFS[product].price;

/**
 * EUR left of `price` with `percent` off, to the nearest cent, half a cent up. Each product is
 * rounded for itself, and a sum is that of the rounded ones: page, booking and invoice agree. (Of
 * whole EUR whole percents are whole cents anyway.)
 */
export const discounted = (price: number, percent: number): number =>
  Math.round(price * (100 - percent)) / 100;

/** What was asked until 2026-12-24 (#91), for bookings that do not say their price themselves. */
export const FIRST_PRICES: Record<Product, number> = {
  small: 90,
  medium: 120,
  full: 150,
  "host-kickoff": 50,
  "host-session": 150,
};

export const noCredits = (): Credits => ({
  small: 0,
  medium: 0,
  full: 0,
  "host-kickoff": 0,
  "host-session": 0,
});

export const isSize = (value: unknown): value is Size => SIZES.includes(value as Size);
export const isHost = (value: unknown): value is Host => HOSTS.includes(value as Host);
export const isProduct = (value: unknown): value is Product => PRODUCTS.includes(value as Product);
