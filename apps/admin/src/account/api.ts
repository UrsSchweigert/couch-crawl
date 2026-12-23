/** The account service's calls, as the team lead's pages make them (`services/account`). */
import type { Credits, Host, Product, Size } from "@couch-crawl/protocol";

export interface Booking {
  id: string;
  kind: "trial" | "play";
  /** Play only. */
  size?: Size;
  host?: Host;
  /** ISO times. */
  start: string;
  end: string;
  state: "booked" | "cancelled" | "over";
  link?: string;
  /** While the session runs: opens its controls on the game server. */
  adminKey?: string;
}

export interface Account {
  email: string;
  credits: Credits;
  trialAvailable: boolean;
  bookings: Booking[];
  /** Whether the operator panel is theirs. The service checks it at every call. */
  operator: boolean;
}

/** `reason` is the service's word, or `offline` if there was no answer. */
export class ApiError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

const REQUEST_MS = 10_000;

export class AccountApi {
  constructor(
    private readonly base: string,
    /** The sign-in token, where somebody is signed in. */
    private readonly token: () => string | undefined,
    private readonly request: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  protected async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = this.token();
    let response: Response;
    try {
      response = await this.request(`${this.base}${path}`, {
        method,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(REQUEST_MS),
      });
    } catch {
      throw new ApiError("offline");
    }
    const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      throw new ApiError(typeof answer.error === "string" ? answer.error : "failed");
    }
    return answer as T;
  }

  sendCode(email: string): Promise<void> {
    return this.call("POST", "/signin/code", { email });
  }

  signIn(email: string, code: string): Promise<{ token: string }> {
    return this.call("POST", "/signin", { email, code });
  }

  signOut(): Promise<void> {
    return this.call("POST", "/signout");
  }

  account(): Promise<Account> {
    return this.call("GET", "/account");
  }

  delete(): Promise<void> {
    return this.call("DELETE", "/account");
  }

  buy(product: Product, count = 1): Promise<{ credits: Credits }> {
    return this.call("POST", "/purchases", { product, count });
  }

  /** More seats for a booking that has not started. `spare`: only with a spare credit. */
  upgrade(booking: string, size: Size, spare: boolean): Promise<Booking> {
    return this.call("POST", "/upgrades", { booking, size, spare });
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
    extras: Pick<Booking, "size" | "host"> = {},
  ): Promise<Booking> {
    return this.call("POST", "/bookings", { kind, start, ...extras });
  }

  move(id: string, start: string): Promise<Booking> {
    return this.call("PUT", `/bookings/${encodeURIComponent(id)}`, { start });
  }

  cancel(id: string): Promise<Booking> {
    return this.call("DELETE", `/bookings/${encodeURIComponent(id)}`);
  }
}
