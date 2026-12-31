/** The account service's calls, as the team lead's pages make them (`services/account`). */
import {
  ACCOUNT_CALLS,
  queue,
  throughLimit,
  type Billing,
  type CancelTimes,
  type CheckState,
  type Choice,
  type Credits,
  type Host,
  type Product,
  type Size,
  type TeamResult,
} from "@couch-crawl/protocol";
import { errorWords } from "../loading";

/** One step of what became of a booking. */
export interface Step {
  /** ISO time; missing where it was not written down. */
  at?: string;
  what:
    | "requested"
    | "moved"
    | "confirmed"
    | "paid"
    | "declined"
    | "cancelled"
    | "lapsed"
    /** Through our fault. */
    | "failed"
    /** The lead took the money instead of the credit. */
    | "exchanged";
  /** Who moved or cancelled it, or gave it back, if that is known. */
  by?: "lead" | "us";
  /** The start of the session that this was about. */
  start?: string;
  /** Confirmed without anybody of ours. */
  auto?: boolean;
  /** The payment or credit in it was of the test mode. */
  test?: boolean;
  /** Lapsed before its start, because it was not paid in time. */
  unpaid?: boolean;
  /** Confirmed: EUR that were left to pay. */
  due?: number;
  /** Confirmed: credits paid for some or all of it. Fell through: what was paid became credit. */
  credit?: boolean;
  /** Cancelled by the lead less than so many hours before the start: nothing came back. */
  late?: number;
  /** Percent that came back as money. Moved by us: that can be had until `freeUntil`. */
  money?: number;
  /** Moved by us: cancelling is free until then. */
  freeUntil?: string;
  /** Paid: the day in Germany the money arrived, if it was marked on another one. */
  day?: string;
}

export interface Booking {
  id: string;
  kind: "trial" | "play";
  /** Play only. */
  size?: Size;
  host?: Host;
  /** ISO times. */
  start: string;
  end: string;
  /** `booked` is confirmed and paid; only that one has a link. */
  state:
    | "requested"
    | "awaiting-payment"
    | "booked"
    | "declined"
    | "cancelled"
    | "lapsed"
    /** Its time is over, and it failed through our fault. */
    | "failed"
    | "over";
  /** EUR still to pay, while it is requested (before any credit is used) or awaits payment. */
  due?: number;
  /**
   * The discount on what no credit has paid: EUR without it and with it. `due` has it taken off already.
   */
  discount?: { percent: number; normal: number; price: number };
  /** Some or all of it is paid, by money or credit, while it is still to come. */
  paid?: boolean;
  /** What of it a credit can still pay, while it is requested. */
  unpaid?: Product[];
  billing?: Billing;
  /** While it is to come: cancelling is free until so many hours before the start. */
  freeHours?: number;
  /** The last moment at which cancelling is free; missing where there is no such rule. */
  freeUntil?: string;
  /** Until when what comes back; missing where money never does. */
  cancelTimes?: CancelTimes<string>;
  /**
   * What cancelling it now brings back of what is paid: `percent`, which is `cents`, as money, or all
   * as credit; without `cents` only as credit. `credit`: a part was paid by credit.
   * `until`: the end of "full" while it waits for a confirmation or for money.
   */
  back?: {
    step: "full" | "part" | "credit" | "none";
    cents?: number;
    percent?: number;
    credit?: boolean;
    until?: string;
  };
  /** Money goes back for it: until the German day `by`, or it went back at `sent`. */
  refund?: { cents: number; percent: number; by: string; sent?: string };
  /** It came back as credit, and so many cents can be had instead. */
  exchange?: number;
  /** If the lead cancels it now nothing comes back, or that is how it was cancelled. */
  late?: boolean;
  link?: string;
  /** While the session runs: opens its controls on the game server. */
  adminKey?: string;
  /** With `adminKey`: it can be joined, and its booked time has not begun. */
  early?: true;
  /** Only where pictures can be kept. `on`: whether some are taken. */
  pictures?: {
    on: boolean;
    list: { id: string; at: string; until: string }[];
    /** When the thank-you mail went out. */
    thanked?: string;
    /** It is not known whether it did. */
    unsure?: boolean;
  };
  /** Oldest first. Missing from a service that is older than this page. */
  history?: Step[];
  /**
   * How far the team got, once its time is over; null if nobody played or it was not counted.
   * Missing from a service that is older than this page.
   */
  result?: TeamResult | null;
  /** Stripe's page to pay on, while it awaits payment. */
  payPage?: string;
  /** It has to be paid by then, or lapsed because it was not; missing where its start is the limit. */
  payBy?: string;
  /** It awaits a payment that is not made through Stripe, though that is switched on. */
  byHand?: boolean;
  /** It was paid in the test mode of our payments, and that does not count. */
  test?: boolean;
}

export interface Account {
  email: string;
  credits: Credits;
  /** Whether a confirmed request can be paid on the page. */
  payOnline: boolean;
  /** What a request for a paid session gets taken off now, and the last day of that in Germany. */
  discount?: { percent: number; until?: string };
  /** Payments and invoices are Stripe's; missing while they are not. */
  stripe?: boolean;
  bookings: Booking[];
  /**
   * Once a session was played: when the lead last wrote to us, and after a testimonial the thank-you
   * for it, while no address is chosen.
   */
  feedback?: { sent?: string; gift?: { percent: number; months: number } };
  /** Whether the operator panel is theirs. The service checks it at every call. */
  operator: boolean;
  /** Makes this browser a known one for the address: `known.ts`. */
  known: string;
}

/** `reason` is the service's word, or `offline` if there was no answer. */
export class ApiError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

/** One of several things a page needs before it can show anything: says which one failed. */
export class StepError extends Error {
  constructor(
    readonly what: string,
    override readonly cause: unknown,
  ) {
    super(what);
  }
}
export const step = <T>(what: string, work: Promise<T>): Promise<T> =>
  work.catch((error: unknown) => {
    throw new StepError(what, error);
  });

/** The service's word for it; undefined where it was the page itself that failed. */
export function reasonOf(error: unknown): string | undefined {
  const cause = error instanceof StepError ? error.cause : error;
  return cause instanceof ApiError ? cause.reason : undefined;
}

/** For the page. `words`: what the page calls the service's reasons. */
export function failure(error: unknown, words: (reason: string) => string): string {
  const reason = reasonOf(error);
  const cause = error instanceof StepError ? error.cause : error;
  const said =
    reason === undefined
      ? `Something in this page went wrong. Reload it; if that does not help, send us these words: ${errorWords(cause)}`
      : words(reason);
  return error instanceof StepError ? `Could not load ${error.what}. ${said}` : said;
}

/** Goes away by itself, so the message goes with the next answer. */
export const PASSING = ["offline", "busy"] as const;

const REQUEST_MS = 10_000;
const START_REQUEST_MS = 25_000;

/** One of the operator's own, on the live game server; it is no booking. */
export interface TestSession {
  id: string;
  start: string;
  end: string;
  /** For the players. */
  link: string;
}

export class AccountApi {
  /** A page asks for several things at once, and the service takes few. */
  private readonly turn = queue(ACCOUNT_CALLS);

  constructor(
    private readonly base: string,
    /** The sign-in token, where somebody is signed in. */
    private readonly token: () => string | undefined,
    private readonly request: typeof fetch = (input, init) => fetch(input, init),
    private readonly sleep?: (ms: number) => Promise<unknown>,
  ) {}

  protected async call<T>(
    method: string,
    path: string,
    body?: unknown,
    ms = REQUEST_MS,
  ): Promise<T> {
    const token = this.token();
    const ask = (): Promise<Response> =>
      this.request(`${this.base}${path}`, {
        method,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(ms),
      });
    return this.turn(async () => {
      let response: Response;
      try {
        response = await throughLimit(ask, this.sleep);
      } catch {
        throw new ApiError("offline");
      }
      const answer = (await response.json().catch(() => undefined)) as
        Record<string, unknown> | undefined;
      if (!response.ok) {
        if (typeof answer?.error === "string") throw new ApiError(answer.error);
        throw new ApiError(response.status === 429 ? "busy" : "failed");
      }
      // Cut off on the way, or no answer of the service: nothing that a page could show.
      if (!answer && response.status !== 204) throw new ApiError("offline");
      return (answer ?? {}) as T;
    });
  }

  /** `known`: what this browser has kept from its sign-ins. The ticket goes with the code. */
  sendCode(email: string, known: string[] = []): Promise<{ ticket: string }> {
    return this.call("POST", "/signin/code", { email, known });
  }

  signIn(email: string, code: string, ticket: string): Promise<{ token: string; known: string }> {
    return this.call("POST", "/signin", { email, code, ticket });
  }

  signOut(): Promise<void> {
    return this.call("POST", "/signout");
  }

  /** Says the time zone of this browser too: the mails give times in it. */
  account(): Promise<Account> {
    const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    return this.call("GET", `/account?${new URLSearchParams({ zone })}`);
  }

  /** The page says that nothing comes back, also of a session that is paid. */
  delete(): Promise<void> {
    return this.call("DELETE", "/account?credit=none");
  }

  /** Only where `payOnline`. */
  pay(booking: string): Promise<Booking> {
    return this.call("POST", "/payments", { booking });
  }

  /**
   * The free starts from `from` to `to`; `moving`: the booking whose new time is asked for;
   * `host`: only where the host is free too.
   */
  async starts(
    kind: Booking["kind"],
    from: Date,
    to: Date,
    moving?: string,
    host?: Host,
  ): Promise<string[]> {
    const query = new URLSearchParams({ kind, from: from.toISOString(), to: to.toISOString() });
    if (moving) query.set("booking", moving);
    if (host) query.set("host", host);
    return (await this.call<{ starts: string[] }>("GET", `/starts?${query}`)).starts;
  }

  book(
    kind: Booking["kind"],
    start: string,
    /** `prices`, `freeHours`: as this page shows them; the service refuses others than today's. */
    extras: Pick<Booking, "size" | "host" | "billing"> & {
      prices?: Partial<Record<Product, number>>;
      freeHours?: number;
    } = {},
  ): Promise<Booking> {
    return this.call("POST", "/bookings", { kind, start, ...extras });
  }

  move(id: string, start: string): Promise<Booking> {
    return this.call("PUT", `/bookings/${encodeURIComponent(id)}`, { start });
  }

  /**
   * `told`: what the page said would come back of what was paid, and the lead chose. The service
   * refuses if it is less than that.
   */
  cancel(id: string, told: Choice): Promise<Booking> {
    return this.call("DELETE", `/bookings/${encodeURIComponent(id)}?credit=${told}`);
  }

  /** The money instead of the credit, for one that fell through on our side. */
  exchange(id: string): Promise<Booking> {
    return this.call("POST", `/bookings/${encodeURIComponent(id)}/money`, {});
  }

  async sendFeedback(given: {
    feedback: string;
    testimonial: string;
    name: string;
    role: string;
    company: string;
    publish: boolean;
  }): Promise<void> {
    await this.call("POST", "/feedback", given);
  }

  /** Once, after a testimonial. `until`: the last day of the discount. `mailed`: to the lead. */
  gift(email: string): Promise<{ until: string; mailed: boolean }> {
    return this.call("POST", "/gift", { email });
  }

  /** Whether there can be a connection test now. */
  checkState(): Promise<CheckState> {
    return this.call("GET", "/check");
  }

  /** Starts the game server for one: that takes the service longer than most. */
  startCheck(): Promise<{ ticket: string; left: number }> {
    return this.call("POST", "/check", undefined, START_REQUEST_MS);
  }

  /** Whether the game server answers the service. */
  checkUp(ticket: string): Promise<{ up: boolean }> {
    return this.call("GET", `/check/${encodeURIComponent(ticket)}`, undefined, START_REQUEST_MS);
  }

  /** For an operator only: a test session with the key of its controls. */
  testSession(id: string): Promise<TestSession & { adminKey: string }> {
    return this.call("GET", `/operator/tests/${encodeURIComponent(id)}`);
  }

  /** Off deletes those there are. */
  switchPictures(booking: string, on: boolean): Promise<void> {
    return this.call("PUT", `/pictures/${encodeURIComponent(booking)}`, { on });
  }

  /** In base64. */
  picture(booking: string, picture: string): Promise<{ jpeg: string }> {
    return this.call("GET", `/pictures/${encodeURIComponent(booking)}/${picture}`);
  }

  deletePicture(booking: string, picture: string): Promise<void> {
    return this.call("DELETE", `/pictures/${encodeURIComponent(booking)}/${picture}`);
  }
}
