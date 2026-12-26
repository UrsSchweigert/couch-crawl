/**
 * Connection tests of team leads (#124). The game server sleeps when nobody plays, and it costs money
 * while it is up: so only somebody signed in who has a session or a request can start it for a test,
 * a few times a day. Of a test only its time is kept, for a day, to count them. Its result never
 * comes here.
 */
import { createHmac } from "node:crypto";
import type { CheckState } from "@couch-crawl/protocol";
import { isTicket, makeTicket } from "../../game/src/checkTicket";
import type { Database, Tx } from "./database";
import {
  CHECKS_IN_ALL,
  CHECKS_PER_ACCOUNT,
  CHECK_CLEAR_MS,
  CHECK_WATCH_MS,
  type Rule,
} from "./limits";
import { countWithin } from "./rate";
import { Refusal } from "./refusal";
import { endOf, isLive } from "./times";

const IN_ALL = "connection tests";

export interface ChecksOptions {
  database: Database;
  /** So that no counter holds an address. */
  key: string;
  /** Shared with the game server; without it there are no tests. */
  serverKey?: string | undefined;
  now: () => number;
  /** Starts the game server if it is off; without it the server is taken to be running. */
  wake?: (() => Promise<void>) | undefined;
  /** One short question to the game server; without it the server is taken to be running. */
  answers?: (() => Promise<boolean>) | undefined;
}

export class ConnectionChecks {
  constructor(private readonly options: ChecksOptions) {}

  private counterOf(email: string): string {
    const hmac = createHmac("sha256", this.options.key);
    return hmac.update(`connection tests\n${email}`).digest("hex");
  }

  private look(tx: Tx, email: string): CheckState {
    const now = this.options.now();
    // As they are found free: how many are left, and when there is one again.
    const room = (key: string, rules: Rule[]) => {
      const { ms, max } = rules[0]!;
      const times = (tx.counter(key)?.times ?? []).filter((time) => now - time < ms);
      return { left: max - times.length, again: (times.at(-max) ?? now) + ms };
    };
    const [mine, all] = [
      room(this.counterOf(email), CHECKS_PER_ACCOUNT),
      room(IN_ALL, CHECKS_IN_ALL),
    ];
    const left = Math.max(Math.min(mine.left, all.left), 0);
    if (!tx.bookings().some((b) => b.email === email && isLive(b) && now < endOf(b))) {
      return { left, why: "no-session" };
    }
    if (left > 0) return { left };
    const again = Math.max(...[mine, all].filter((r) => r.left <= 0).map((r) => r.again));
    return { left, why: "checks-used", again: new Date(again).toISOString() };
  }

  /** Whether this lead can make a test now. */
  state(email: string): Promise<CheckState> {
    return this.options.database.atomically((tx) => this.look(tx, email));
  }

  /** Counts one, starts the game server and gives the ticket that it asks for. */
  async start(email: string): Promise<{ ticket: string; left: number }> {
    const { database, serverKey, now } = this.options;
    if (!serverKey) throw new Refusal(503, "checks-off");
    const left = await database.atomically((tx) => {
      const { why, left } = this.look(tx, email);
      if (why) throw new Refusal(why === "no-session" ? 409 : 429, why);
      const counted = countWithin(tx, now(), [
        [this.counterOf(email), CHECKS_PER_ACCOUNT],
        [IN_ALL, CHECKS_IN_ALL],
      ]);
      if (!counted) throw new Refusal(429, "checks-used");
      return left - 1;
    });
    await this.wake();
    return { ticket: makeTicket(serverKey, "check", now()), left };
  }

  private async wake(): Promise<void> {
    try {
      await this.options.wake?.();
    } catch {
      // Tried again when the page asks whether it is up.
      console.error("account: the game server could not be started for a connection test");
    }
  }

  /**
   * Whether the game server can be reached from here: only then may the page say that the network in
   * between blocks it. For whoever holds a ticket that is still good.
   */
  async up(ticket: string): Promise<{ up: boolean }> {
    const { serverKey, now, answers } = this.options;
    if (!serverKey || !isTicket(serverKey, "check", ticket, now())) {
      throw new Refusal(404, "not-found");
    }
    const up = answers ? await answers() : true;
    // It may have been stopping when the test began. One that runs or starts is left alone.
    if (!up) await this.wake();
    return { up };
  }

  /**
   * For the timer, while a booked session is near or on: what tells the game server not to stop for
   * want of players. A test may have started it so long ago that it would stop at the session's start.
   */
  stay(): string | undefined {
    const { serverKey, now } = this.options;
    return serverKey && makeTicket(serverKey, "stay", now());
  }

  /**
   * For the timer: what tells the game server that it was started for a test and nothing else, so that
   * it stops sooner. Undefined if there was no test lately, or a session is on or near.
   */
  rest(): Promise<string | undefined> {
    const { database, serverKey, now } = this.options;
    return database.atomically((tx) => {
      const at = now();
      const last = tx.counter(IN_ALL)?.times.at(-1);
      if (!serverKey || last === undefined || at - last >= CHECK_WATCH_MS) return undefined;
      const busy =
        tx.tests().length > 0 ||
        tx
          .bookings()
          .some((b) => b.state === "booked" && at >= b.start - CHECK_CLEAR_MS && at < endOf(b));
      return busy ? undefined : makeTicket(serverKey, "rest", at);
    });
  }
}
