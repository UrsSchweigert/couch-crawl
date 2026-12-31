/** The operator's overview looks at the game server and never touches it (`now.ts`). */
import { describe, expect, it, vi } from "vitest";
import { isTicket } from "../../game/src/checkTicket";
import { MemoryDatabase, type Booking, type TestSession } from "../src/database";
import { createFunction } from "../src/lambda";
import type { Mail } from "../src/mail";
import { awake, withoutAnswer, type NowView } from "../src/now";
import { MemoryWatch, type ServerHealth } from "../src/watch";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = Date.parse("2027-01-05T10:00:00Z");
const OPERATOR = "boss@example.test";
const UP: ServerHealth = { idleSeconds: 0, players: 7, upSeconds: 3600 };

const booking = (id: string, start: number, more: Partial<Booking> = {}): Booking => ({
  ...{ id, email: "lead@example.test", kind: "play", size: "small", start },
  ...{ code: `CODE${id}`, state: "booked", held: [], ...more },
});
const test = (id: string, start: number): TestSession => ({ id, code: `CODE${id}`, start });
const there = (id: string, players: number, phase: "lobby" | "running" | "ended" = "running") => ({
  ...{ code: `CODE${id}`, phase, players, host: false },
});

function setup(answer: ServerHealth | null | (() => ServerHealth | null), asks = true) {
  const health = typeof answer === "function" ? answer : () => answer;
  const mails: Mail[] = [];
  const told: (string | undefined)[] = [];
  const wake = vi.fn(async () => "pending");
  const askServer = vi.fn(async () => health());
  const database = new MemoryDatabase();
  const watch = new MemoryWatch();
  const handler = createFunction({
    ...{ database, watch, wake, askServer, now: () => NOW, operators: [OPERATOR] },
    ...{ key: "k", serverKey: "server key", site: "https://x.test/" },
    mail: { send: async (_, mail) => void mails.push(mail) },
    ...(asks ? { glance: async (ticket) => (told.push(ticket), health()) } : {}),
  });
  const call = async (method: string, path: string, body?: unknown, token = "") => {
    const answer = (await handler({
      requestContext: { http: { method, sourceIp: "192.0.2.1" } },
      ...{ rawPath: path, headers: token ? { authorization: `Bearer ${token}` } : {} },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })) as { statusCode: number; body: string };
    return { status: answer.statusCode, body: JSON.parse(answer.body) };
  };
  const signIn = async (email: string): Promise<string> => {
    const { ticket } = (await call("POST", "/signin/code", { email })).body;
    const code = /\d{6}/.exec(mails.at(-1)!.text)![0];
    return (await call("POST", "/signin", { email, code, ticket })).body.token;
  };
  return { call, signIn, told, wake, askServer, database, watch };
}

describe("the operator's look at the game server", () => {
  it.each([
    ["asleep", null],
    ["awake", UP],
  ] as const)("starts nothing and writes nothing while it is %s", async (state, health) => {
    const s = setup(health);
    // Even with a session due: that is the timer's business.
    if (state === "awake") await s.database.atomically((tx) => tx.putBooking(booking("a", NOW)));
    const token = await s.signIn(OPERATOR);
    const before = await s.database.atomically((tx) => JSON.stringify([tx.bookings(), tx.tests()]));
    const { status, body } = await s.call("GET", "/operator/now", undefined, token);
    expect(status).toBe(200);
    expect((body as NowView).server!.state).toBe(state);
    expect(s.wake).not.toHaveBeenCalled();
    expect(s.askServer).not.toHaveBeenCalled();
    expect(await s.watch.load()).toBeUndefined();
    const after = await s.database.atomically((tx) => JSON.stringify([tx.bookings(), tx.tests()]));
    expect(after).toBe(before);
    // Asked once, with a ticket that neither keeps it awake nor sends it to sleep sooner.
    expect(s.told).toHaveLength(1);
    expect(isTicket("server key", "look", s.told[0], NOW)).toBe(true);
    expect(isTicket("server key", "stay", s.told[0], NOW)).toBe(false);
  });

  it("is for operators only, and asks nothing for others", async () => {
    const s = setup(UP);
    expect((await s.call("GET", "/operator/now")).status).toBe(401);
    const lead = await s.signIn("lead@example.test");
    expect((await s.call("GET", "/operator/now", undefined, lead)).status).toBe(403);
    expect(s.told).toEqual([]);
  });

  it("says nothing of a server that it cannot ask", async () => {
    const s = setup(UP, false);
    const { body } = await s.call("GET", "/operator/now", undefined, await s.signIn(OPERATOR));
    expect(body).toEqual({ at: new Date(NOW).toISOString() });
  });
});

describe("no answer", () => {
  const now = (bookings: Booking[], tests: TestSession[] = [], missed = false) =>
    withoutAnswer(bookings, tests, NOW, missed);

  it("is most likely sleep while no session needs it", () => {
    expect(now([])).toBe("asleep");
    expect(now([booking("a", NOW + 26 * MINUTE)], [], true)).toBe("asleep");
    expect(now([booking("a", NOW - 4 * HOUR)], [test("t", NOW - 4 * HOUR)])).toBe("asleep");
    expect(now([booking("a", NOW, { state: "requested" })])).toBe("asleep");
  });

  it("is the start of it before a session, unless the timer has found it missing", () => {
    for (const minutes of [25, 15, 10, 1]) {
      const near = [booking("a", NOW + minutes * MINUTE)];
      expect(now(near)).toBe("starting");
      expect(now(near, [], true)).toBe("silent");
    }
    expect(now([], [test("t", NOW - MINUTE)])).toBe("starting");
  });

  it("is not called sleep later in a test session", () => {
    expect(now([], [test("t", NOW - HOUR)])).toBe("unsure");
    expect(now([booking("a", NOW + 5 * MINUTE)], [test("t", NOW - HOUR)])).toBe("starting");
  });

  it("is trouble while a booked session is on", () => {
    expect(now([booking("a", NOW)])).toBe("silent");
    expect(now([booking("a", NOW - HOUR)], [test("t", NOW)])).toBe("silent");
  });

  /** Signed in once: there is one code a minute, and the clock stands still. */
  const looker = async (s: ReturnType<typeof setup>): Promise<() => Promise<string>> => {
    const token = await s.signIn(OPERATOR);
    return async () =>
      (await s.call("GET", "/operator/now", undefined, token)).body.server.state as string;
  };

  it("is asked for once more during a booked session, and wakes nothing", async () => {
    const answers = [null, UP];
    const s = setup(() => answers.shift() ?? null);
    await s.database.atomically((tx) => tx.putBooking(booking("a", NOW - HOUR)));
    const look = await looker(s);
    expect(await look()).toBe("awake");
    expect(s.told).toHaveLength(2);
    s.told.length = 0;
    expect(await look()).toBe("silent");
    expect(s.told).toHaveLength(2);
    expect(s.wake).not.toHaveBeenCalled();
  });

  it("before a session goes by what the timer has seen", async () => {
    const s = setup(null);
    await s.database.atomically((tx) => tx.putBooking(booking("a", NOW + 11 * MINUTE)));
    const look = await looker(s);
    expect(await look()).toBe("starting");
    expect(s.told).toHaveLength(1);
    const seen = { since: NOW, last: NOW };
    await s.watch.save({ open: { "mails-refused": seen }, notes: {} }, 0);
    expect(await look()).toBe("starting");
    await s.watch.save({ open: { "server-silent": seen }, notes: {} }, 1);
    expect(await look()).toBe("silent");
    expect(s.wake).not.toHaveBeenCalled();
  });
});

describe("an answer", () => {
  it("knows a session that is joined before its start", () => {
    const sessions = [there("a", 4, "lobby")];
    const said = (minutes: number) =>
      awake({ ...UP, sessions }, [booking("a", NOW + minutes * MINUTE)], [], NOW);
    expect(said(10)).toMatchObject({ sessions: [{ id: "a", phase: "lobby", players: 4 }] });
    expect(said(11)).toMatchObject({ sessions: [], others: { n: 1, players: 4 } });
  });

  it("names our sessions by their ids and never says a code", () => {
    const sessions = [there("a", 4), there("t", 1, "lobby"), there("x", 2), there("y", 0, "ended")];
    const bookings = [booking("a", NOW - HOUR), booking("b", NOW + HOUR)];
    const said = awake({ ...UP, sessions }, bookings, [test("t", NOW - HOUR)], NOW);
    expect(said).toEqual({
      ...{ state: "awake", players: 7, since: "2027-01-05T09:00:00.000Z" },
      sessions: [
        { id: "a", phase: "running", players: 4, host: false },
        { id: "t", phase: "lobby", players: 1, host: false },
      ],
      others: { n: 1, players: 2 },
    });
    expect(JSON.stringify(said)).not.toContain("CODE");
  });

  it("of a game server from before it names sessions leaves them out", () => {
    expect(awake({ idleSeconds: 0, players: 3 }, [], [], NOW)).toEqual({
      ...{ state: "awake", players: 3 },
    });
  });
});
