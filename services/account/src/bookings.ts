import { createHmac } from "node:crypto";
import {
  SIZE_TARIFFS,
  hostProduct,
  isHost,
  isProduct,
  isSize,
  noCredits,
  type Credits,
  type Host,
  type Product,
  type Size,
} from "@couch-crawl/protocol";
/**
 * Accounts, credits and bookings. Who is asking has been settled before: `email` is the signed-in
 * team lead, and the `operator` methods are only called for an operator.
 */
import type { Booking, Database, Kind, Opening, Tx } from "./database";
import { LIST_MS, MAX_CREDITS, MAX_PURCHASE, START_STEP_MS } from "./limits";
import { bookingMail, type Change, type MailSender } from "./mail";
import { Refusal } from "./refusal";
import type { Secrets } from "./secrets";
import type { Store } from "./store";
import { endOf, hasRoom, hostFree, hostMs, inReach, isOpen, lengthMs, onGrid } from "./times";

export interface BookingsOptions {
  database: Database;
  /** For the fingerprint of a deleted account. */
  key: string;
  mail: MailSender;
  secrets: Secrets;
  store: Store;
  now: () => number;
  /** The game's address; the session's code is added. */
  site: string;
  accountPage?: string | undefined;
}

export interface BookingView {
  id: string;
  kind: Kind;
  size?: Size;
  host?: Host;
  start: string;
  end: string;
  state: "booked" | "cancelled" | "over";
  /** Only while it works or will work. */
  link?: string;
  /** Only for its team lead and only while it runs: opens their controls on the game server. */
  adminKey?: string;
}

export interface AccountView {
  email: string;
  credits: Credits;
  trialAvailable: boolean;
  bookings: BookingView[];
}

const iso = (time: number): string => new Date(time).toISOString();

/** The credits a play booking holds, and gets back when it is cancelled. */
const productsOf = ({ size, host }: Pick<Booking, "size" | "host">): Product[] => [
  ...(size ? [size] : []),
  ...(host ? [hostProduct(host)] : []),
];

export class Bookings {
  /** Bookings whose upgrade is being paid for: not to be paid twice. */
  private readonly upgrading = new Set<string>();

  constructor(private readonly options: BookingsOptions) {}

  /** Says nothing about the address to anybody who does not have the key. */
  private fingerprint(email: string): string {
    return createHmac("sha256", this.options.key).update(`trial-spent\n${email}`).digest("hex");
  }

  /** The key of the session's controls: the same however often it is asked for. */
  private adminKey({ id }: Booking): string {
    const hmac = createHmac("sha256", this.options.key);
    return hmac.update(`admin\n${id}`).digest("hex").slice(0, 32);
  }

  private running(booking: Booking): boolean {
    const now = this.options.now();
    return booking.state === "booked" && now >= booking.start && now < endOf(booking);
  }

  private trialOf(tx: Tx, email: string): Booking | undefined {
    return tx
      .bookings()
      .find((b) => b.email === email && b.kind === "trial" && b.state === "booked");
  }

  private hasTrial(tx: Tx, email: string): boolean {
    return !!this.trialOf(tx, email) || tx.trialSpent(this.fingerprint(email));
  }

  private link(booking: Booking): string {
    return `${this.options.site}?code=${booking.code}`;
  }

  private view(booking: Booking): BookingView {
    const { id, kind, size, host, start, state } = booking;
    const over = state === "booked" && this.options.now() >= endOf(booking);
    return {
      id,
      kind,
      ...(size ? { size } : {}),
      ...(host ? { host } : {}),
      start: iso(start),
      end: iso(endOf(booking)),
      state: over ? "over" : state,
      ...(state === "booked" && !over ? { link: this.link(booking) } : {}),
    };
  }

  private async tell(change: Change, booking: Booking): Promise<void> {
    try {
      const { accountPage } = this.options;
      const mail = bookingMail(change, booking, this.link(booking), accountPage);
      await this.options.mail.send(booking.email, mail);
    } catch {
      // The booking stands. Not the error: it may repeat the address.
      console.error("account: a booking mail could not be sent");
    }
  }

  private accountOf(tx: Tx, email: string) {
    const account = tx.account(email);
    if (!account) throw new Refusal(404, "no-account");
    return account;
  }

  account(email: string): Promise<AccountView> {
    return this.options.database.atomically((tx) => ({
      email,
      credits: this.accountOf(tx, email).credits,
      trialAvailable: !this.hasTrial(tx, email),
      bookings: tx
        .bookings()
        .filter((b) => b.email === email)
        .sort((a, b) => a.start - b.start)
        .map((b) => ({
          ...this.view(b),
          ...(this.running(b) ? { adminKey: this.adminKey(b) } : {}),
        })),
    }));
  }

  /**
   * Everything of the account goes; its links are dead at once. Only if the trial had begun, a
   * fingerprint of the address stays, so that there is no second one (owner, 2026-12-23).
   */
  delete(email: string): Promise<void> {
    return this.options.database.atomically((tx) => {
      const trial = this.trialOf(tx, email);
      if (trial && this.options.now() >= trial.start) tx.putTrialSpent(this.fingerprint(email));
      for (const { id } of tx.bookings().filter((b) => b.email === email)) tx.deleteBooking(id);
      tx.deleteAccount(email);
    });
  }

  private addCredits(tx: Tx, email: string, product: Product, change: number): Credits {
    const account = this.accountOf(tx, email);
    const count = account.credits[product] + change;
    // The ceiling stops no taking back: refunds can leave more than that.
    if (count < 0 || (change > 0 && count > MAX_CREDITS)) throw new Refusal(409, "credit-limit");
    const credits = { ...account.credits, [product]: count };
    tx.putAccount({ ...account, credits });
    return credits;
  }

  /** Changes by what has been settled, without a limit: paid is paid, refunded is refunded. */
  private settle(tx: Tx, email: string, changes: [Product, number][]): Credits {
    const account = this.accountOf(tx, email);
    const credits = { ...noCredits(), ...account.credits };
    for (const [product, change] of changes) credits[product] += change;
    tx.putAccount({ ...account, credits });
    return credits;
  }

  async buy(email: string, product: unknown, amount: unknown): Promise<Credits> {
    const count = amount as number;
    if (!isProduct(product) || !Number.isInteger(count) || count < 1 || count > MAX_PURCHASE) {
      throw new Refusal(400, "bad-request");
    }
    await this.options.database.atomically((tx) => {
      if (this.accountOf(tx, email).credits[product] + count > MAX_CREDITS) {
        throw new Refusal(409, "credit-limit");
      }
    });
    if (!(await this.options.store.buy(email, product, count))) throw new Refusal(402, "not-paid");
    // Added even if a grant came in between.
    return this.options.database.atomically((tx) => this.settle(tx, email, [[product, count]]));
  }

  /** While an upgrade is being paid for, its booking takes no other upgrade and no cancellation. */
  private notBeingPaid(id: string): void {
    if (this.upgrading.has(id)) throw new Refusal(409, "changed");
  }

  /**
   * More seats for a play booking that has not started. A spare credit of the larger size is
   * swapped for the booked one; otherwise the difference is paid. `spare`: the lead was told that
   * a spare credit is used, so nothing may be charged.
   */
  async upgrade(email: string, id: unknown, to: unknown, spare?: unknown): Promise<BookingView> {
    if (typeof id !== "string" || !isSize(to)) throw new Refusal(400, "bad-request");
    const first = await this.options.database.atomically((tx) => {
      const found = this.changeable(tx, id, email);
      this.notBeingPaid(id);
      if (this.options.now() >= found.start) throw new Refusal(409, "started");
      const { size } = found;
      if (!size || SIZE_TARIFFS[to].seats <= SIZE_TARIFFS[size].seats) {
        throw new Refusal(409, "not-larger");
      }
      if (this.accountOf(tx, email).credits[to] < 1) {
        if (spare === true) throw new Refusal(409, "changed");
        this.upgrading.add(id);
        return { from: size };
      }
      this.settle(tx, email, [
        [to, -1],
        [size, 1],
      ]);
      const upgraded = { ...found, size: to };
      tx.putBooking(upgraded);
      return { done: upgraded };
    });
    let booking: Booking;
    if (first.done) booking = first.done;
    else {
      try {
        booking = await this.payAndUpgrade(email, id, first.from, to);
      } finally {
        this.upgrading.delete(id);
      }
    }
    await this.tell("upgraded", booking);
    return this.view(booking);
  }

  private async payAndUpgrade(email: string, id: string, from: Size, to: Size): Promise<Booking> {
    if (!(await this.options.store.upgrade(email, from, to))) {
      throw new Refusal(402, "not-paid");
    }
    return this.options.database.atomically((tx) => {
      // Gone only if the account was deleted meanwhile: see `store.ts`.
      const upgraded: Booking = { ...this.changeable(tx, id, email), size: to };
      tx.putBooking(upgraded);
      return upgraded;
    });
  }

  private startOf(value: unknown): number {
    const form = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/;
    const start = typeof value === "string" && form.test(value) ? Date.parse(value) : NaN;
    if (!Number.isFinite(start) || !onGrid(start)) throw new Refusal(400, "bad-start");
    return start;
  }

  /** Refuses a start that the rules do not allow beside the other bookings. */
  private check(
    tx: Tx,
    { kind, host, start }: Pick<Booking, "kind" | "host" | "start">,
    own?: string,
    operator = false,
  ): void {
    const now = this.options.now();
    const end = start + lengthMs(kind);
    const opening = tx.opening();
    // The operator may go outside notice and opening times, but not into the past.
    if (operator ? start < now : !inReach(start, now)) throw new Refusal(409, "out-of-reach");
    if (!operator && !isOpen(opening, start, end)) throw new Refusal(409, "closed");
    const others = tx.bookings().filter((b) => b.id !== own);
    if (!hasRoom(others, opening.capacity, start, end)) throw new Refusal(409, "full");
    if (host && !this.hostable(opening, others, host, start, operator)) {
      throw new Refusal(409, "no-host");
    }
  }

  /** The operator is the host: outside the hosting times is theirs to say, two at once is not. */
  private hostable(
    opening: Opening,
    others: Booking[],
    host: Host,
    start: number,
    operator = false,
  ): boolean {
    const end = start + hostMs(host);
    const free = operator || isOpen({ ...opening, windows: opening.hosting }, start, end);
    return free && hostFree(others, start, end);
  }

  /** The starts that could be booked, between `from` and `to`. */
  starts(
    kind: unknown,
    from: unknown,
    to: unknown,
    /** A booking of `email` that is being moved: its own time does not stand in the way. */
    moving?: string | null,
    email?: string,
    /** Only starts at which the host is free too. A moved booking has its own. */
    withHost?: string | null,
  ): Promise<string[]> {
    if (kind !== "trial" && kind !== "play") throw new Refusal(400, "bad-request");
    if (withHost && (!isHost(withHost) || kind !== "play")) throw new Refusal(400, "bad-request");
    const first = Math.ceil(Date.parse(String(from)) / START_STEP_MS) * START_STEP_MS;
    const last = Date.parse(String(to));
    if (!(last >= first - START_STEP_MS) || last - first > LIST_MS) {
      throw new Refusal(400, "bad-request");
    }
    return this.options.database.atomically((tx) => {
      const opening = tx.opening();
      const all = tx.bookings();
      const moved = all.find((b) => b.id === moving && b.email === email);
      const bookings = all.filter((b) => b !== moved);
      const host = moved ? moved.host : withHost ? (withHost as Host) : undefined;
      const now = this.options.now();
      const free: string[] = [];
      for (let start = first; start <= last; start += START_STEP_MS) {
        const end = start + lengthMs(kind);
        if (!inReach(start, now) || !isOpen(opening, start, end)) continue;
        if (host && !this.hostable(opening, bookings, host, start)) continue;
        if (hasRoom(bookings, opening.capacity, start, end)) free.push(iso(start));
      }
      return free;
    });
  }

  async book(
    email: string,
    kind: unknown,
    at: unknown,
    size?: unknown,
    host?: unknown,
  ): Promise<BookingView> {
    if (kind !== "trial" && kind !== "play") throw new Refusal(400, "bad-request");
    // A play session has a size; a trial has neither size nor host.
    const extras =
      kind === "play"
        ? isSize(size) && (host === undefined || isHost(host))
        : size === undefined && host === undefined;
    if (!extras) throw new Refusal(400, "bad-request");
    const wanted: Pick<Booking, "size" | "host"> = {
      ...(isSize(size) ? { size } : {}),
      ...(isHost(host) ? { host } : {}),
    };
    const start = this.startOf(at);
    const booking = await this.options.database.atomically((tx) => {
      const account = this.accountOf(tx, email);
      if (kind === "trial" && this.hasTrial(tx, email)) throw new Refusal(409, "trial-used");
      const needed = productsOf(wanted);
      if (needed.some((product) => account.credits[product] < 1)) {
        throw new Refusal(409, "no-credit");
      }
      this.check(tx, { kind, start, ...wanted });
      const taken = new Set(tx.bookings().map((b) => b.code));
      let code: string;
      do code = this.options.secrets.sessionCode();
      while (taken.has(code));
      const id = this.options.secrets.token();
      const made: Booking = { id, email, kind, ...wanted, start, code, state: "booked" };
      tx.putBooking(made);
      this.settle(
        tx,
        email,
        needed.map((product) => [product, -1]),
      );
      return made;
    });
    await this.tell("booked", booking);
    return this.view(booking);
  }

  /** A booking that may still be changed. Without `email`, anybody's: for the operator. */
  private changeable(tx: Tx, id: string, email?: string): Booking {
    const booking = tx.bookings().find((b) => b.id === id);
    // Another team lead's booking is as good as none.
    if (!booking || (email !== undefined && booking.email !== email)) {
      throw new Refusal(404, "no-booking");
    }
    if (booking.state === "cancelled") throw new Refusal(409, "cancelled");
    return booking;
  }

  /** `email` undefined: the operator, see `check`. */
  async move(id: string, at: unknown, email?: string): Promise<BookingView> {
    const start = this.startOf(at);
    const booking = await this.options.database.atomically((tx) => {
      const found = this.changeable(tx, id, email);
      if (this.options.now() >= found.start) throw new Refusal(409, "started");
      this.check(tx, { ...found, start }, id, email === undefined);
      const moved = { ...found, start };
      tx.putBooking(moved);
      return moved;
    });
    await this.tell("moved", booking);
    return this.view(booking);
  }

  /** The team lead until the start, the operator until the end. */
  async cancel(id: string, email?: string): Promise<BookingView> {
    const booking = await this.options.database.atomically((tx) => {
      const found = this.changeable(tx, id, email);
      this.notBeingPaid(id);
      const until = email === undefined ? endOf(found) : found.start;
      if (this.options.now() >= until) throw new Refusal(409, "started");
      const cancelled: Booking = { ...found, state: "cancelled" };
      tx.putBooking(cancelled);
      this.settle(
        tx,
        found.email,
        productsOf(found).map((product) => [product, 1]),
      );
      return cancelled;
    });
    await this.tell("cancelled", booking);
    return this.view(booking);
  }

  /** What the link's holder may know; undefined for a link that is dead or never was. */
  linked(code: string): Promise<{ kind: Kind; start: string; end: string; open: boolean } | void> {
    return this.options.database.atomically((tx) => {
      const booking = tx.bookings().find((b) => b.code === code && b.state === "booked");
      const now = this.options.now();
      if (!booking || now >= endOf(booking)) return;
      const { kind, start } = booking;
      return { kind, start: iso(start), end: iso(endOf(booking)), open: now >= start };
    });
  }

  /** What the game server needs to open a link; undefined for a link that is dead or never was. */
  session(code: string): Promise<
    | {
        kind: Kind;
        size?: Size;
        start: string;
        startsIn: number;
        endsIn: number;
        adminKey: string;
      }
    | undefined
  > {
    return this.options.database.atomically((tx) => {
      const booking = tx.bookings().find((b) => b.code === code && b.state === "booked");
      const now = this.options.now();
      if (!booking || now >= endOf(booking)) return undefined;
      return {
        kind: booking.kind,
        ...(booking.size ? { size: booking.size } : {}),
        start: iso(booking.start),
        // As times from now, so that the game server's clock does not come into it.
        startsIn: Math.max(booking.start - now, 0),
        endsIn: endOf(booking) - now,
        adminKey: this.adminKey(booking),
      };
    });
  }

  operatorBookings(): Promise<(BookingView & { email: string })[]> {
    return this.options.database.atomically((tx) =>
      tx
        .bookings()
        .sort((a, b) => a.start - b.start)
        .map((b) => ({ ...this.view(b), email: b.email })),
    );
  }

  opening(): Promise<Opening> {
    return this.options.database.atomically((tx) => tx.opening());
  }

  /** Bookings already made stay, also outside the new times. */
  setOpening(opening: Opening): Promise<void> {
    return this.options.database.atomically((tx) => tx.putOpening(opening));
  }

  grant(email: string, product: unknown, change: unknown): Promise<Credits> {
    if (!isProduct(product) || !Number.isInteger(change) || change === 0) {
      throw new Refusal(400, "bad-request");
    }
    return this.options.database.atomically((tx) =>
      this.addCredits(tx, email, product, change as number),
    );
  }
}
