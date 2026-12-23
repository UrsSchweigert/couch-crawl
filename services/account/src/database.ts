/**
 * What is kept, behind an interface: in memory on one computer, later in DynamoDB. Every record
 * with an `expires` may be dropped after that time.
 */
import type { Credits, Host, Product, Size } from "@couch-crawl/protocol";

export interface Account {
  email: string;
  credits: Credits;
  created: number;
}

export type Kind = "trial" | "play";

export interface Booking {
  id: string;
  email: string;
  kind: Kind;
  /** Play only. */
  size?: Size;
  /** The owner as host, play only. */
  host?: Host;
  start: number;
  /** The game server's session code, which the link carries. */
  code: string;
  /**
   * `requested`: the operator has not confirmed it. `awaiting-payment`: confirmed, not paid.
   * `booked`: confirmed and paid (or a trial): only this one has a link that opens.
   * `lapsed`: its start came before it was confirmed and paid.
   */
  state: "requested" | "awaiting-payment" | "booked" | "declined" | "cancelled" | "lapsed";
  /** What has been paid for it, by credit or money; given back as credits when it falls through. */
  held: Product[];
}

/** A weekly window in UTC: `day` 0 is Sunday, `from` and `to` are minutes after midnight. */
export interface Window {
  day: number;
  from: number;
  to: number;
}

export interface Opening {
  windows: Window[];
  /** Weekly windows in UTC in which the owner is free to host. */
  hosting: Window[];
  /** UTC dates such as `2027-01-01`. */
  closed: string[];
  /** Sessions that may run at the same time. */
  capacity: number;
}

/** A sign-in code that was sent, as a keyed hash. */
export interface Challenge {
  hash: string;
  tries: number;
  expires: number;
}

/** When something rate limited was done. */
export interface Counter {
  times: number[];
  expires: number;
}

export interface Token {
  email: string;
  expires: number;
}

export interface Tx {
  account(email: string): Account | undefined;
  putAccount(account: Account): void;
  deleteAccount(email: string): void;
  /** Fingerprints of deleted accounts that had their trial; they outlive the account. */
  trialSpent(fingerprint: string): boolean;
  putTrialSpent(fingerprint: string): void;
  bookings(): Booking[];
  putBooking(booking: Booking): void;
  deleteBooking(id: string): void;
  opening(): Opening;
  putOpening(opening: Opening): void;
  challenge(key: string): Challenge | undefined;
  putChallenge(key: string, challenge: Challenge): void;
  deleteChallenge(key: string): void;
  counter(key: string): Counter | undefined;
  putCounter(key: string, counter: Counter): void;
  deleteCounter(key: string): void;
  token(hash: string): Token | undefined;
  putToken(hash: string, token: Token): void;
  deleteToken(hash: string): void;
  deleteTokensOf(email: string): void;
  prune(now: number): void;
}

export interface Database {
  /**
   * Runs `work` alone, so that what it read still holds when it writes: capacity, credits and
   * attempts depend on it. If it throws, nothing is written.
   */
  atomically<T>(work: (tx: Tx) => T): Promise<T>;
}

interface Data {
  accounts: Map<string, Account>;
  bookings: Map<string, Booking>;
  opening: Opening;
  challenges: Map<string, Challenge>;
  counters: Map<string, Counter>;
  tokens: Map<string, Token>;
  spentTrials: Set<string>;
}

function over(data: Data): Tx {
  const copy = <T>(value: T): T => structuredClone(value);
  return {
    account: (email) => copy(data.accounts.get(email)),
    putAccount: (account) => void data.accounts.set(account.email, copy(account)),
    deleteAccount: (email) => void data.accounts.delete(email),
    trialSpent: (fingerprint) => data.spentTrials.has(fingerprint),
    putTrialSpent: (fingerprint) => void data.spentTrials.add(fingerprint),
    bookings: () => copy([...data.bookings.values()]),
    putBooking: (booking) => void data.bookings.set(booking.id, copy(booking)),
    deleteBooking: (id) => void data.bookings.delete(id),
    opening: () => copy(data.opening),
    putOpening: (opening) => void (data.opening = copy(opening)),
    challenge: (key) => copy(data.challenges.get(key)),
    putChallenge: (key, challenge) => void data.challenges.set(key, copy(challenge)),
    deleteChallenge: (key) => void data.challenges.delete(key),
    counter: (key) => copy(data.counters.get(key)),
    putCounter: (key, counter) => void data.counters.set(key, copy(counter)),
    deleteCounter: (key) => void data.counters.delete(key),
    token: (hash) => copy(data.tokens.get(hash)),
    putToken: (hash, token) => void data.tokens.set(hash, copy(token)),
    deleteToken: (hash) => void data.tokens.delete(hash),
    deleteTokensOf: (email) => {
      for (const [hash, token] of data.tokens) if (token.email === email) data.tokens.delete(hash);
    },
    prune: (now) => {
      for (const map of [data.challenges, data.counters, data.tokens]) {
        for (const [key, { expires }] of map) if (expires <= now) map.delete(key);
      }
    },
  };
}

/** Everything is gone when the program ends. */
export class MemoryDatabase implements Database {
  private data: Data = {
    accounts: new Map(),
    bookings: new Map(),
    // Closed until the operator sets opening times.
    opening: { windows: [], hosting: [], closed: [], capacity: 1 },
    challenges: new Map(),
    counters: new Map(),
    tokens: new Map(),
    spentTrials: new Set(),
  };

  atomically<T>(work: (tx: Tx) => T): Promise<T> {
    return new Promise((resolve) => {
      const draft = structuredClone(this.data);
      const result = work(over(draft));
      this.data = draft;
      resolve(result);
    });
  }

  /** For tests: everything, as text. */
  dump(): string {
    return JSON.stringify(this.data, (_key, value: unknown) =>
      value instanceof Map ? [...value] : value,
    );
  }
}
