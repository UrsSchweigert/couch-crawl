/**
 * Test sessions on the live game server, made by an operator and for nobody else (#106). They are
 * no bookings: kept apart from them, so that no table, report, mail, invoice or free start knows of
 * them. The game server opens one as it opens a booked session, so all it does is the real thing.
 * Nothing about a person is kept, and they go by themselves.
 */
import { createHmac } from "node:crypto";
import type { Size } from "@couch-crawl/protocol";
import type { Database, Kind, TestSession, Tx } from "./database";
import { MAX_TEST_SESSIONS, TEST_SESSION_MS, TEST_SESSIONS_IN_ALL, TEST_WAKE_MS } from "./limits";
import { countWithin } from "./rate";
import { Refusal } from "./refusal";
import type { Secrets } from "./secrets";

export interface TestSessionsOptions {
  database: Database;
  /** For the keys of the sessions' controls. */
  key: string;
  secrets: Secrets;
  now: () => number;
  /** The game's address; the session's code is added. */
  site: string;
  /** Starts the game server if it is off; without it the server is taken to be running. */
  wake?: (() => Promise<void>) | undefined;
}

export interface TestSessionView {
  id: string;
  start: string;
  end: string;
  /** For the players. */
  link: string;
}

const iso = (time: number): string => new Date(time).toISOString();

const endOfTest = ({ start }: TestSession): number => start + TEST_SESSION_MS;

export class TestSessions {
  constructor(private readonly options: TestSessionsOptions) {}

  private running(tx: Tx): TestSession[] {
    const now = this.options.now();
    return tx.tests().filter((test) => now < endOfTest(test));
  }

  private view(test: TestSession): TestSessionView {
    const { id, code, start } = test;
    const link = `${this.options.site}?code=${code}`;
    return { id, start: iso(start), end: iso(endOfTest(test)), link };
  }

  /** The key of the session's controls. Never the one of a booking, whatever its id. */
  private adminKey({ id }: TestSession): string {
    const hmac = createHmac("sha256", this.options.key);
    return hmac.update(`test admin\n${id}`).digest("hex").slice(0, 32);
  }

  /** It runs from now on. */
  async make(): Promise<TestSessionView> {
    const { database, secrets, now, wake } = this.options;
    const made = await database.atomically((tx) => {
      const running = this.running(tx);
      if (running.length >= MAX_TEST_SESSIONS) throw new Refusal(409, "too-many-tests");
      if (!countWithin(tx, now(), [["test sessions", TEST_SESSIONS_IN_ALL]])) {
        throw new Refusal(429, "tests-used");
      }
      const taken = new Set([...tx.bookings(), ...tx.tests()].map(({ code }) => code));
      let code: string;
      do code = secrets.sessionCode();
      while (taken.has(code));
      const test: TestSession = { id: secrets.token(), code, start: now() };
      tx.putTest(test);
      return test;
    });
    try {
      await wake?.();
    } catch {
      // The timer tries again (`waking`).
      console.error("account: the game server could not be started for a test session");
    }
    return this.view(made);
  }

  list(): Promise<TestSessionView[]> {
    return this.options.database.atomically((tx) =>
      this.running(tx)
        .sort((a, b) => a.start - b.start)
        .map((test) => this.view(test)),
    );
  }

  /** One of them, with what opens its controls. */
  async show(id: string): Promise<TestSessionView & { adminKey: string }> {
    const found = await this.options.database.atomically((tx) =>
      this.running(tx).find((test) => test.id === id),
    );
    if (!found) throw new Refusal(404, "no-test");
    return { ...this.view(found), adminKey: this.adminKey(found) };
  }

  /** The game server closes it when it next asks. */
  end(id: string): Promise<void> {
    return this.options.database.atomically((tx) => {
      if (!tx.tests().some((test) => test.id === id)) throw new Refusal(404, "no-test");
      tx.deleteTest(id);
    });
  }

  /** As `Bookings.linked`, for a link that is no booking's. */
  linked(
    code: string,
  ): Promise<{ kind: Kind; opens: string; start: string; end: string; open: boolean } | undefined> {
    return this.options.database.atomically((tx) => {
      const found = this.running(tx).find((test) => test.code === code);
      if (!found) return undefined;
      const start = iso(found.start);
      return { kind: "play", opens: start, start, end: iso(endOfTest(found)), open: true };
    });
  }

  /** As `Bookings.session`: a full session without a host and without pictures. */
  session(code: string): Promise<
    | {
        kind: Kind;
        size: Size;
        opens: string;
        opensIn: number;
        start: string;
        startsIn: number;
        endsIn: number;
        adminKey: string;
        pictures: "none";
      }
    | undefined
  > {
    return this.options.database.atomically((tx) => {
      const found = this.running(tx).find((test) => test.code === code);
      if (!found) return undefined;
      return {
        kind: "play",
        size: "full",
        opens: iso(found.start),
        opensIn: 0,
        start: iso(found.start),
        startsIn: 0,
        endsIn: endOfTest(found) - this.options.now(),
        adminKey: this.adminKey(found),
        pictures: "none",
      };
    });
  }
}

/**
 * Whether the timer has to see to it that the game server runs: only just after one was made, in
 * case the server was stopping then. Later the server stays off once it has stopped for want of
 * players, unlike for a booked session.
 */
export const wakesFor = ({ start }: TestSession, now: number): boolean =>
  now >= start && now < start + TEST_WAKE_MS;
