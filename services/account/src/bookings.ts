import { createHmac } from "node:crypto";
import {
  decodeBilling,
  hostProduct,
  isHost,
  isProduct,
  isSize,
  noCredits,
  priceOf,
  type Billing,
  type Credits,
  type Host,
  type Pictures,
  type Product,
  type Size,
} from "@couch-crawl/protocol";
/**
 * Accounts, credits and bookings. Who is asking has been settled before: `email` is the signed-in
 * team lead, and the `operator` methods are only called for an operator.
 */
import type { Booking, Database, Kind, Opening, Tx } from "./database";
import {
  LIST_MS,
  MAX_CREDITS,
  MAX_OPEN_REQUESTS,
  REQUESTS_IN_ALL,
  REQUESTS_PER_ACCOUNT,
  START_STEP_MS,
} from "./limits";
import { isZone, toMail, whatText, whenText, type MailSender } from "./mail";
import { picturesView, type BookingPictures, type PicturesView } from "./pictures";
import { countWithin } from "./rate";
import { Refusal } from "./refusal";
import type { Secrets } from "./secrets";
import type { Store } from "./store";
import { render, type TemplateId } from "./templates";
import {
  endOf,
  hasRoom,
  hostFree,
  hostMs,
  inReach,
  isLive,
  isOpen,
  lengthMs,
  noticeAt,
  onGrid,
} from "./times";

export interface BookingsOptions {
  database: Database;
  /** For the fingerprint of a deleted account. */
  key: string;
  mail: MailSender;
  secrets: Secrets;
  /** Without one, nothing is paid here: the operator marks bookings as paid. */
  store?: Store | undefined;
  /** They get a mail about every request. */
  operators: string[];
  now: () => number;
  /** The game's address; the session's code is added. */
  site: string;
  accountPage?: string | undefined;
  /** Whether pictures of the sessions can be kept, and are deleted here when they are too old. */
  pictures?: BookingPictures | undefined;
}

export interface BookingView {
  id: string;
  kind: Kind;
  size?: Size;
  host?: Host;
  start: string;
  end: string;
  state: Booking["state"] | "over";
  /** EUR still to pay, while it awaits payment. */
  due?: number;
  billing?: Billing;
  /** Only while it works or will work. */
  link?: string;
  /** Only for its team lead and only while it runs: opens their controls on the game server. */
  adminKey?: string;
  /** Only where pictures can be kept. */
  pictures?: PicturesView;
}

export interface AccountView {
  email: string;
  credits: Credits;
  trialAvailable: boolean;
  /** Whether a confirmed request can be paid on the page. */
  payOnline: boolean;
  bookings: BookingView[];
}

/** Why a link does not open: `link-waiting` is one whose new time is not confirmed yet. */
export type DeadLink = "not-found" | "link-waiting" | "link-cancelled" | "link-over";

const iso = (time: number): string => new Date(time).toISOString();

/** What a play booking costs; a trial costs nothing. */
const productsOf = ({ size, host }: Pick<Booking, "size" | "host">): Product[] => [
  ...(size ? [size] : []),
  ...(host ? [hostProduct(host)] : []),
];

const dueOf = (booking: Booking): Product[] =>
  productsOf(booking).filter((product) => !booking.held.includes(product));

const euros = (products: Product[]): number =>
  products.reduce((sum, product) => sum + priceOf(product), 0);

/** Not yet confirmed and paid: these lapse at their start and count against the limit. */
const isRequest = ({ state }: Booking): boolean =>
  state === "requested" || state === "awaiting-payment";

export class Bookings {
  constructor(private readonly options: BookingsOptions) {}

  /** Every look at the bookings first lets those lapse whose time has come. */
  private async run<T>(work: (tx: Tx) => T): Promise<T> {
    let lapsed: Booking[] = [];
    const result = await this.options.database.atomically((tx) => {
      const now = this.options.now();
      // Anew at every try: what was not written did not happen.
      lapsed = [];
      for (const booking of tx.bookings()) {
        if (!isRequest(booking) || now < booking.start) continue;
        this.drop(tx, booking, "lapsed");
        lapsed.push(booking);
      }
      return work(tx);
    });
    for (const booking of lapsed) await this.tell("lapsed", booking);
    return result;
  }

  /**
   * Lets what is due lapse, tells of what soon will and forgets what is old (the timer on AWS).
   * Says what there is.
   */
  async sweep(): Promise<Booking[]> {
    let lapsing: Booking[] = [];
    const bookings = await this.run((tx) => {
      const now = this.options.now();
      lapsing = tx.bookings().filter((b) => isRequest(b) && !b.noticed && now >= noticeAt(b));
      for (const booking of lapsing) tx.putBooking({ ...booking, noticed: true });
      tx.prune(now);
      return tx.bookings();
    });
    try {
      await this.options.pictures?.purge();
    } catch {
      // The timer comes again.
      console.error("account: old pictures could not be deleted");
    }
    for (const booking of lapsing) {
      const due = booking.state === "awaiting-payment" ? `${euros(dueOf(booking))}.00 EUR` : "";
      await this.tell("lapsing", booking, {
        missing: due
          ? `It is not paid yet: ${due}. If you have paid already, or do not have the payment ` +
            "details, tell the organiser now, so that your link can be released in time."
          : "We have not confirmed it yet. We have just been reminded of it.",
      });
      await this.notify(booking, "operator_lapsing", {
        missing: due
          ? `It is not paid yet: ${due}. Mark it as paid in the panel once the money is there, or ` +
            "move it to a later time."
          : "You have not confirmed it yet. Confirm it, decline it or move it in the panel.",
      });
    }
    return bookings;
  }

  /** It falls through: what was paid for it comes back as credit. */
  private drop(tx: Tx, booking: Booking, state: "declined" | "cancelled" | "lapsed"): Booking {
    const dropped: Booking = { ...booking, state, held: [] };
    this.oweCancellation(tx, booking.id);
    tx.putBooking(dropped);
    this.settle(
      tx,
      booking.email,
      booking.held.map((product) => [product, 1]),
    );
    return dropped;
  }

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
    return tx.bookings().find((b) => b.email === email && b.kind === "trial" && isLive(b));
  }

  private hasTrial(tx: Tx, email: string): boolean {
    return !!this.trialOf(tx, email) || tx.trialSpent(this.fingerprint(email));
  }

  private link(booking: Booking): string {
    return `${this.options.site}?code=${booking.code}`;
  }

  private view(booking: Booking): BookingView {
    const { id, kind, size, host, start, state, billing } = booking;
    const over = state === "booked" && this.options.now() >= endOf(booking);
    const pictures = this.options.pictures && picturesView(booking, this.options.now());
    return {
      id,
      kind,
      ...(size ? { size } : {}),
      ...(host ? { host } : {}),
      ...(billing ? { billing } : {}),
      start: iso(start),
      end: iso(endOf(booking)),
      state: over ? "over" : state,
      ...(state === "awaiting-payment" ? { due: euros(dueOf(booking)) } : {}),
      ...(state === "booked" && !over ? { link: this.link(booking) } : {}),
      ...(pictures ? { pictures } : {}),
    };
  }

  /** One mail in the operator's words. What was done stands, also when it cannot be sent. */
  private async send(
    to: string,
    id: TemplateId,
    booking: Booking,
    more: Record<string, string> = {},
  ): Promise<void> {
    const { templates, replyTo, zone } = await this.options.database.atomically((tx) => ({
      templates: tx.templates(),
      replyTo: tx.settings()?.replyTo,
      // The reader's own time; an operator whose zone is not known gets the lead's.
      zone: tx.account(to)?.zone ?? tx.account(booking.email)?.zone,
    }));
    const values = { ...this.values(booking), time: whenText(booking.start, zone), ...more };
    const mail = toMail(render(templates, id, values), replyTo ? { replyTo } : {});
    try {
      await this.options.mail.send(to, mail);
    } catch {
      // Not the error: it may repeat the address.
      console.error("account: a booking mail could not be sent");
    }
  }

  private values(booking: Booking): Record<string, string> {
    const { accountPage, store } = this.options;
    const link = this.link(booking);
    const booked = booking.state === "booked";
    return {
      what: whatText(booking),
      account_page: accountPage ?? "",
      link,
      amount: `${euros(dueOf(booking))}.00 EUR`,
      how_to_pay: store
        ? "Pay on your account page."
        : "Payment details follow from the organiser.",
      credit_note:
        booking.held.length > 0 ? "What was paid is back in your account as credit." : "",
      link_note: booked
        ? `Your link stays the same: ${link}`
        : "The link follows once it is confirmed and paid.",
    };
  }

  private tell(id: TemplateId, booking: Booking, more?: Record<string, string>): Promise<void> {
    return this.send(booking.email, id, booking, more);
  }

  /** A request waits for the operator. */
  private async notify(
    booking: Booking,
    id: TemplateId = "operator_request",
    more: Record<string, string> = {},
  ): Promise<void> {
    const panel = this.options.accountPage?.replace(/account\.html$/, "operator.html") ?? "";
    for (const operator of this.options.operators) {
      await this.send(operator, id, booking, { email: booking.email, panel, ...more });
    }
  }

  private accountOf(tx: Tx, email: string) {
    const account = tx.account(email);
    if (!account) throw new Refusal(404, "no-account");
    return account;
  }

  /** `zone`: the time zone of the page that asks; kept for the mails if it is a new one. */
  account(email: string, zone?: unknown): Promise<AccountView> {
    return this.run((tx) => {
      const account = this.accountOf(tx, email);
      if (isZone(zone) && zone !== account.zone) tx.putAccount({ ...account, zone });
      return this.accountView(tx, email);
    });
  }

  private accountView(tx: Tx, email: string): AccountView {
    return {
      email,
      credits: this.accountOf(tx, email).credits,
      trialAvailable: !this.hasTrial(tx, email),
      payOnline: !!this.options.store,
      bookings: tx
        .bookings()
        .filter((b) => b.email === email)
        .sort((a, b) => a.start - b.start)
        .map((b) => ({
          ...this.view(b),
          ...(this.running(b) ? { adminKey: this.adminKey(b) } : {}),
        })),
    };
  }

  /**
   * Everything of the account goes; its links are dead at once. Only if the trial had begun, a
   * fingerprint of the address stays, so that there is no second one (owner, 2026-12-23).
   */
  delete(email: string): Promise<void> {
    return this.run((tx) => {
      const trial = this.trialOf(tx, email);
      if (trial?.state === "booked" && this.options.now() >= trial.start)
        tx.putTrialSpent(this.fingerprint(email));
      for (const { id, start } of tx.bookings().filter((b) => b.email === email)) {
        if (start > this.options.now()) this.oweCancellation(tx, id);
        tx.deleteBooking(id);
        this.options.pictures?.forget(tx, id);
      }
      tx.deleteAccount(email);
    });
  }

  /** Invoices are kept: one for what does not happen has to say so after the booking is gone. */
  private oweCancellation(tx: Tx, booking: string): void {
    for (const entry of tx.invoices()) {
      if (entry.booking !== booking || entry.cancels || entry.cancelledBy) continue;
      tx.putInvoice({ ...entry, dropped: true });
    }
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
    return this.run((tx) => {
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

  /** Refuses one request too many, open or in a day. */
  private countRequest(tx: Tx, email: string, own?: string): void {
    const open = tx.bookings().filter((b) => b.email === email && b.id !== own && isRequest(b));
    if (open.length >= MAX_OPEN_REQUESTS) throw new Refusal(409, "too-many-requests");
    const counted = countWithin(tx, this.options.now(), [
      [this.fingerprint(`requests\n${email}`), REQUESTS_PER_ACCOUNT],
      ["requests in all", REQUESTS_IN_ALL],
    ]);
    if (!counted) throw new Refusal(429, "too-many");
  }

  /** A request: it holds its time, and the operator confirms or declines it. */
  async book(
    email: string,
    kind: unknown,
    at: unknown,
    size?: unknown,
    host?: unknown,
    billing?: unknown,
  ): Promise<BookingView> {
    if (kind !== "trial" && kind !== "play") throw new Refusal(400, "bad-request");
    // A play session has a size; a trial has neither size nor host.
    const extras =
      kind === "play"
        ? isSize(size) && (host === undefined || isHost(host))
        : size === undefined && host === undefined;
    if (!extras) throw new Refusal(400, "bad-request");
    // A paid session gets an invoice.
    const buyer = kind === "play" ? decodeBilling(billing) : undefined;
    if (kind === "play" && !buyer) throw new Refusal(400, "bad-billing");
    const wanted: Pick<Booking, "size" | "host"> = {
      ...(isSize(size) ? { size } : {}),
      ...(isHost(host) ? { host } : {}),
      ...(buyer ? { billing: buyer } : {}),
    };
    const start = this.startOf(at);
    const booking = await this.run((tx) => {
      this.accountOf(tx, email);
      if (kind === "trial" && this.hasTrial(tx, email)) throw new Refusal(409, "trial-used");
      this.check(tx, { kind, start, ...wanted });
      this.countRequest(tx, email);
      const taken = new Set(tx.bookings().map((b) => b.code));
      let code: string;
      do code = this.options.secrets.sessionCode();
      while (taken.has(code));
      const id = this.options.secrets.token();
      const made: Booking = {
        id,
        email,
        kind,
        ...wanted,
        start,
        code,
        state: "requested",
        held: [],
        since: this.options.now(),
      };
      tx.putBooking(made);
      return made;
    });
    await this.tell("received", booking);
    await this.notify(booking);
    return this.view(booking);
  }

  /** A booking that may still be changed. Without `email`, anybody's: for the operator. */
  private changeable(tx: Tx, id: string, email?: string): Booking {
    const booking = tx.bookings().find((b) => b.id === id);
    // Another team lead's booking is as good as none.
    if (!booking || (email !== undefined && booking.email !== email)) {
      throw new Refusal(404, "no-booking");
    }
    if (!isLive(booking)) throw new Refusal(409, "cancelled");
    return booking;
  }

  /**
   * A new time. The team lead's (`email`) has to be confirmed again; the operator's (`email`
   * undefined, see `check`) leaves the state as it is. What was paid stays with the booking.
   */
  async move(id: string, at: unknown, email?: string): Promise<BookingView> {
    const start = this.startOf(at);
    const operator = email === undefined;
    const { booking, was } = await this.run((tx) => {
      const found = this.changeable(tx, id, email);
      if (this.options.now() >= found.start) throw new Refusal(409, "started");
      this.check(tx, { ...found, start }, id, operator);
      if (!operator) this.countRequest(tx, found.email, id);
      const moved: Booking = {
        ...{ ...found, start, since: this.options.now(), noticed: false },
        ...(operator ? {} : { state: "requested" }),
      };
      tx.putBooking(moved);
      return { booking: moved, was: found.state };
    });
    if (operator) await this.tell("moved", booking);
    else {
      // Somebody who had a link or a price has to know that it waits again.
      if (was !== "requested") await this.tell("changed", booking);
      await this.notify(booking);
    }
    return this.view(booking);
  }

  /** The team lead until the start, the operator until the end. */
  async cancel(id: string, email?: string): Promise<BookingView> {
    const { booking, paid } = await this.run((tx) => {
      const found = this.changeable(tx, id, email);
      const until = email === undefined ? endOf(found) : found.start;
      if (this.options.now() >= until) throw new Refusal(409, "started");
      return { booking: this.drop(tx, found, "cancelled"), paid: found.held };
    });
    await this.tell("cancelled", { ...booking, held: paid });
    return this.view(booking);
  }

  /** The operator's answer to a request, and to a payment. */
  private waiting(tx: Tx, id: unknown, state: Booking["state"]): Booking {
    if (typeof id !== "string") throw new Refusal(400, "bad-request");
    const found = this.changeable(tx, id);
    if (found.state !== state) throw new Refusal(409, "changed");
    return found;
  }

  /** Credits pay what they can; a booking with nothing left to pay is booked. */
  async confirm(id: unknown): Promise<BookingView> {
    const booking = await this.run((tx) => {
      const found = this.waiting(tx, id, "requested");
      const { credits } = this.accountOf(tx, found.email);
      const used = dueOf(found).filter((product) => credits[product] > 0);
      this.settle(
        tx,
        found.email,
        used.map((product) => [product, -1]),
      );
      const held = [...found.held, ...used];
      const paid = dueOf({ ...found, held }).length === 0;
      const state = paid ? "booked" : "awaiting-payment";
      const since = this.options.now();
      const confirmed: Booking = { ...found, held, state, since, noticed: false };
      tx.putBooking(confirmed);
      return confirmed;
    });
    await this.tell(booking.state === "booked" ? "confirmed" : "payment", booking);
    return this.view(booking);
  }

  async decline(id: unknown): Promise<BookingView> {
    const { booking, paid } = await this.run((tx) => {
      const found = this.waiting(tx, id, "requested");
      return { booking: this.drop(tx, found, "declined"), paid: found.held };
    });
    await this.tell("declined", { ...booking, held: paid });
    return this.view(booking);
  }

  private paidFor(tx: Tx, found: Booking): Booking {
    const booked: Booking = { ...found, held: productsOf(found), state: "booked" };
    tx.putBooking(booked);
    return booked;
  }

  /** The operator has the money. */
  async markPaid(id: unknown): Promise<BookingView> {
    const booking = await this.run((tx) =>
      this.paidFor(tx, this.waiting(tx, id, "awaiting-payment")),
    );
    await this.tell("released", booking);
    return this.view(booking);
  }

  /** The team lead pays on the page, where there is a store. */
  async pay(email: string, id: unknown): Promise<BookingView> {
    const { store } = this.options;
    if (!store) throw new Refusal(409, "no-shop");
    if (typeof id !== "string") throw new Refusal(400, "bad-request");
    const own = (tx: Tx): Booking => {
      this.changeable(tx, id, email);
      return this.waiting(tx, id, "awaiting-payment");
    };
    const due = await this.run((tx) => dueOf(own(tx)));
    if (!(await store.pay(email, due))) throw new Refusal(402, "not-paid");
    // Refused if it fell through or was paid meanwhile: see `store.ts`.
    const booking = await this.run((tx) => this.paidFor(tx, own(tx)));
    await this.tell("released", booking);
    return this.view(booking);
  }

  /** What the link's holder may know: when it opens, or why it does not. */
  linked(
    code: string,
  ): Promise<{ kind: Kind; start: string; end: string; open: boolean } | { dead: DeadLink }> {
    return this.run((tx) => {
      const booking = tx.bookings().find((b) => b.code === code);
      const now = this.options.now();
      if (!booking) return { dead: "not-found" };
      if (isRequest(booking)) return { dead: "link-waiting" };
      if (booking.state !== "booked") return { dead: "link-cancelled" };
      if (now >= endOf(booking)) return { dead: "link-over" };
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
        pictures: Pictures;
      }
    | undefined
  > {
    return this.run((tx) => {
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
        pictures: this.options.pictures?.stateOf(booking) ?? "none",
      };
    });
  }

  operatorBookings(): Promise<(BookingView & { email: string })[]> {
    return this.run((tx) =>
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
