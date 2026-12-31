/** Booked links: the session is made when it is first asked for in its time. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import {
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  webSocketTransport,
  type ServerMessage,
} from "@couch-crawl/protocol";
import type { Booked } from "../src/bookings";
import { startGameServer, type GameServer } from "../src/server";

const CODE = "ABCDEFGH";
let server: GameServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
  vi.restoreAllMocks();
});

const booking: Booked = {
  plan: "trial",
  start: "2027-01-05T00:00:00.000Z",
  startsIn: 0,
  endsIn: 60_000,
  adminKey: "the-lead-key",
  pictures: "none",
};

async function ask(code = CODE): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`http://127.0.0.1:${server!.port}/sessions/${code}`);
  return { status: response.status, body: await response.json() };
}

/** The first message after `hello`, the roster aside. */
function connect(role: "client" | "admin", hello: string) {
  const socket = new WebSocket(`ws://127.0.0.1:${server!.port}/s/${CODE}?role=${role}`);
  const transport = webSocketTransport(socket, role);
  transport.sendReliable(hello);
  return new Promise<ServerMessage>((resolve, reject) => {
    socket.on("error", reject);
    transport.onReliable((text) => {
      const message = decodeServerMessage(text);
      if (message && message.type !== "roster") resolve(message);
    });
  });
}
const join = () => connect("client", encodeMessage(joinMessage("")));

describe("a booked link", () => {
  it("says when it begins and makes no session before", async () => {
    server = await startGameServer({
      port: 0,
      bookings: async () => ({ ...booking, startsIn: 60_000 }),
    });
    // An account service that says no more than this lets nobody in early.
    const { start } = booking;
    expect(await ask()).toEqual({ status: 200, body: { start, opens: start } });
    expect(server.sessions.size).toBe(0);
  });

  it("opens in its time with the plan's limit and the booking's key", async () => {
    // As on AWS: only the owner's key makes sessions there, but a booked trial needs none.
    server = await startGameServer({ port: 0, createKey: "x", bookings: async () => booking });
    // Two ask at once: one session.
    const both = await Promise.all([ask(), ask()]);
    expect(both).toEqual([
      { status: 200, body: {} },
      { status: 200, body: {} },
    ]);
    expect(server.sessions.size).toBe(1);
    expect(server.sessions.get(CODE)!.plan).toBe("trial");

    expect((await join()).type).toBe("welcome");
    expect((await join()).type).toBe("welcome");
    expect((await join()).type).toBe("full");
    // They keep the server awake while they wait for the lead to start.
    const health = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(await health.json()).toMatchObject({ idleSeconds: 0, players: 2 });
    const auth = (key: string) => connect("admin", encodeMessage({ type: "auth", key }));
    expect((await auth("the-lead-key")).type).toBe("state");
    expect((await auth("another")).type).toBe("denied");
  });

  it.each([
    ["small", 5],
    ["medium", 7],
    ["team", 10],
  ] as const)("lets as many in as the %s size has seats", async (plan, seats) => {
    server = await startGameServer({ port: 0, bookings: async () => ({ ...booking, plan }) });
    await ask();
    for (let i = 0; i < seats; i++) expect((await join()).type).toBe("welcome");
    expect((await join()).type).toBe("full");
  });

  it("ends when the booked time is over", async () => {
    server = await startGameServer({ port: 0, bookings: async () => ({ ...booking, endsIn: 50 }) });
    await ask();
    await vi.waitFor(() => expect(server!.sessions.get(CODE)!.phase).toBe("ended"));
  });

  it("ends when the booking is gone, not when that cannot be found out", async () => {
    let answer: () => Promise<Booked | undefined> = async () => booking;
    let asked = 0;
    server = await startGameServer({
      port: 0,
      bookingCheckMs: 10,
      bookings: () => (asked++, answer()),
    });
    await ask();
    answer = async () => {
      throw new Error("down");
    };
    const before = asked;
    await vi.waitFor(() => expect(asked).toBeGreaterThan(before + 2));
    expect(server.sessions.get(CODE)!.phase).toBe("lobby");
    answer = async () => undefined;
    await vi.waitFor(() => expect(server!.sessions.get(CODE)!.phase).toBe("ended"));
  });

  it("is kept empty for all of its time", async () => {
    server = await startGameServer({ port: 0, emptySessionMs: 1, bookings: async () => booking });
    await ask();
    const other = await fetch(`http://127.0.0.1:${server.port}/sessions`, { method: "POST" });
    const { code } = (await other.json()) as { code: string };
    await vi.waitFor(() => expect(server!.sessions.has(code)).toBe(false));
    expect(server.sessions.has(CODE)).toBe(true);
  });

  it("says that it has ended, also when its booking is over", async () => {
    let booked: Booked | undefined = booking;
    server = await startGameServer({ port: 0, bookings: async () => booked });
    await ask();
    const session = server.sessions.get(CODE)!;
    session.cancel();
    booked = undefined;
    expect(await ask()).toEqual({ status: 200, body: { ended: true } });
  });

  it("is unknown without a booking, and without an account service", async () => {
    server = await startGameServer({ port: 0, bookings: async () => undefined });
    expect((await ask()).status).toBe(404);
    await server.close();
    server = await startGameServer({ port: 0 });
    expect((await ask()).status).toBe(404);
  });

  it("says so when the account service cannot be asked, without logging the code", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    server = await startGameServer({
      port: 0,
      bookings: async () => {
        throw new Error(`no answer for ${CODE}`);
      },
    });
    expect((await ask()).status).toBe(503);
    expect(String(logged.mock.calls)).not.toContain(CODE);
  });
});

describe("a link that opens before the booked start", () => {
  const OPENS = "2027-01-04T23:50:00.000Z";
  const early: Booked = { ...booking, opens: OPENS, opensIn: 0, startsIn: 60_000, endsIn: 120_000 };
  const command = encodeMessage({ type: "admin", command: "start" });

  /** The team lead's controls, with the last state that they were told. */
  function lead() {
    const socket = new WebSocket(`ws://127.0.0.1:${server!.port}/s/${CODE}?role=admin`);
    const transport = webSocketTransport(socket, "admin");
    const states: Extract<ServerMessage, { type: "state" }>[] = [];
    transport.onReliable((text) => {
      const message = decodeServerMessage(text);
      if (message?.type === "state") states.push(message);
    });
    transport.sendReliable(encodeMessage({ type: "auth", key: "the-lead-key" }));
    return { states, start: () => transport.sendReliable(command) };
  }

  it("says from when on, and when it begins", async () => {
    server = await startGameServer({
      port: 0,
      bookings: async () => ({ ...early, opensIn: 1000 }),
    });
    expect(await ask()).toEqual({ status: 200, body: { start: booking.start, opens: OPENS } });
    expect(server.sessions.size).toBe(0);
  });

  it("lets everybody in, and the run start from the booked start on only", async () => {
    server = await startGameServer({
      port: 0,
      bookings: async () => ({ ...early, startsIn: 400, endsIn: 60_000 }),
    });
    expect(await ask()).toEqual({ status: 200, body: {} });
    expect((await join()).type).toBe("welcome");
    const { states, start } = lead();
    await vi.waitFor(() => expect(states).toHaveLength(1));
    expect(states[0]).toMatchObject({ phase: "lobby", begins: booking.start });
    start();
    await vi.waitFor(() => expect(states).toHaveLength(2));
    expect(states[1]).toMatchObject({ phase: "lobby", begins: booking.start });
    // Told without being asked once the time has come.
    await vi.waitFor(() => expect(states.at(-1)).not.toHaveProperty("begins"));
    expect(states.at(-1)!.phase).toBe("lobby");
    start();
    await vi.waitFor(() => expect(states.at(-1)!.phase).toBe("running"));
  });

  it("ends when the booked time is over, however early the first came", async () => {
    server = await startGameServer({
      port: 0,
      bookings: async () => ({ ...early, startsIn: 50, endsIn: 300 }),
    });
    await ask();
    const from = performance.now();
    await vi.waitFor(() => expect(server!.sessions.get(CODE)!.phase).toBe("ended"));
    expect(performance.now() - from).toBeLessThan(900);
  });

  it("closes when the booking is moved, and waits for the new time", async () => {
    const [start, opens] = ["2027-01-06T00:00:00.000Z", "2027-01-05T23:50:00.000Z"];
    let booked: Booked = early;
    server = await startGameServer({ port: 0, bookingCheckMs: 10, bookings: async () => booked });
    await ask();
    expect((await join()).type).toBe("welcome");
    booked = { ...early, opens, start, opensIn: 60_000, startsIn: 120_000 };
    await vi.waitFor(() => expect(server!.sessions.size).toBe(0));
    expect(await ask()).toEqual({ status: 200, body: { start, opens } });
  });

  it("goes on while its booking is open, whatever else is said about the start", async () => {
    let asked = 0;
    server = await startGameServer({
      port: 0,
      bookingCheckMs: 10,
      bookings: async () => ({ ...early, start: new Date(++asked * 1000).toISOString() }),
    });
    await ask();
    const session = server.sessions.get(CODE);
    await vi.waitFor(() => expect(asked).toBeGreaterThan(4));
    expect(server.sessions.get(CODE)).toBe(session);
  });

  it("closes when it is cancelled or waits to be confirmed again, and leaves the reason to the account service", async () => {
    let booked: Booked | undefined = early;
    server = await startGameServer({ port: 0, bookingCheckMs: 10, bookings: async () => booked });
    await ask();
    const socket = new WebSocket(`ws://127.0.0.1:${server.port}/s/${CODE}?role=client`);
    const transport = webSocketTransport(socket, "client");
    const phases: string[] = [];
    transport.onReliable((text) => {
      const message = decodeServerMessage(text);
      if (message?.type === "state") phases.push(message.phase);
    });
    transport.sendReliable(encodeMessage(joinMessage("")));
    await vi.waitFor(() => expect(server!.sessions.get(CODE)!.players.size).toBe(1));
    booked = undefined;
    await vi.waitFor(() => expect(server!.sessions.size).toBe(0));
    await vi.waitFor(() => expect(transport.connected).toBe(false));
    // Not shown as a session that is over.
    expect(phases).not.toContain("ended");
    expect((await ask()).status).toBe(404);
    // Confirmed at its new time, the same link opens again.
    booked = { ...early, start: "2027-01-06T00:00:00.000Z" };
    expect(await ask()).toEqual({ status: 200, body: {} });
    expect(server.sessions.get(CODE)!.phase).toBe("lobby");
  });
});

describe("a booking that is found gone only after its start", () => {
  it("ends its session, which opens again if it is confirmed for another time", async () => {
    let booked: Booked | undefined = { ...booking, startsIn: 0 };
    server = await startGameServer({ port: 0, bookingCheckMs: 10, bookings: async () => booked });
    await ask();
    booked = undefined;
    await vi.waitFor(() => expect(server!.sessions.get(CODE)!.phase).toBe("ended"));
    expect(await ask()).toEqual({ status: 200, body: { ended: true } });
    booked = { ...booking, startsIn: 0 };
    expect(await ask()).toEqual({ status: 200, body: {} });
    expect(server.sessions.get(CODE)!.phase).toBe("lobby");
  });
});

describe("a restart of the game server before the booked start", () => {
  it("lets everybody in again, and still holds the run until then", async () => {
    const from = performance.now();
    const left = (ms: number): number => Math.max(ms - (performance.now() - from), 0);
    const bookings = async (): Promise<Booked> => ({
      ...{ ...booking, opens: "2027-01-04T23:50:00.000Z", opensIn: 0 },
      ...{ startsIn: left(1500), endsIn: left(60_000) },
    });
    server = await startGameServer({ port: 0, bookings });
    await ask();
    expect((await join()).type).toBe("welcome");
    await server.close();

    server = await startGameServer({ port: 0, bookings });
    expect(await ask()).toEqual({ status: 200, body: {} });
    expect((await join()).type).toBe("welcome");
    const socket = new WebSocket(`ws://127.0.0.1:${server.port}/s/${CODE}?role=admin`);
    const transport = webSocketTransport(socket, "admin");
    const start = () => transport.sendReliable(encodeMessage({ type: "admin", command: "start" }));
    const begins: (string | undefined)[] = [];
    transport.onReliable((text) => {
      const message = decodeServerMessage(text);
      if (message?.type === "state") begins.push(message.begins);
    });
    transport.sendReliable(encodeMessage({ type: "auth", key: "the-lead-key" }));
    start();
    await vi.waitFor(() => expect(begins).toHaveLength(2));
    expect(begins).toEqual([booking.start, booking.start]);
    const session = server.sessions.get(CODE)!;
    expect(session.phase).toBe("lobby");
    await vi.waitFor(() => expect(begins.at(-1)).toBeUndefined(), 3000);
    start();
    await vi.waitFor(() => expect(session.phase).toBe("running"));
  });
});

describe("a slow account service", () => {
  it("is not checked again while a check is under way", async () => {
    let asked = 0;
    let slow = false;
    server = await startGameServer({
      port: 0,
      bookingCheckMs: 10,
      bookings: async () => {
        asked++;
        if (slow) await new Promise((done) => setTimeout(done, 150));
        return booking;
      },
    });
    await ask();
    slow = true;
    asked = 0;
    await new Promise((done) => setTimeout(done, 120));
    expect(asked).toBeLessThanOrEqual(2);
  });

  it("does not keep the server from closing", async () => {
    server = await startGameServer({
      port: 0,
      bookings: async () => booking,
      played: () => new Promise(() => {}),
      lastWordsMs: 50,
    });
    await ask();
    await join();
    const from = performance.now();
    await server.close();
    server = undefined;
    expect(performance.now() - from).toBeLessThan(2000);
  });
});
