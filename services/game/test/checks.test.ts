/** The connection test: who gets in, what it answers, and that it neither plays nor keeps awake. */
import { CHECK_BUSY, CHECK_REFUSED, encodeMessage, joinMessage } from "@couch-crawl/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { MAX_CHECKS, MAX_WAITING } from "../src/checks";
import { CHECK_TICKET_MS, isTicket, makeTicket, type TicketKind } from "../src/checkTicket";
import {
  CHECK_IDLE_MAX_S,
  CHECK_REST_MS,
  STAY_IDLE_MAX_S,
  startGameServer,
  type GameServer,
} from "../src/server";
import type { MediaServer } from "../src/voice";

const KEY = "the shared key";
let server: GameServer;
let clock = 0;
const sockets: WebSocket[] = [];
afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.terminate();
  await server?.close();
});

async function start(options: Parameters<typeof startGameServer>[0] = {}): Promise<void> {
  clock = 0;
  server = await startGameServer({ port: 0, checkKey: KEY, now: () => clock, ...options });
}
const ticket = (kind: TicketKind = "check", at = Date.now()): string => makeTicket(KEY, kind, at);

function open(first?: string) {
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/check`);
  sockets.push(socket);
  const heard: Record<string, unknown>[] = [];
  let code: number | undefined;
  socket.on("message", (data) => void heard.push(JSON.parse(String(data))));
  socket.on("error", () => (code ??= 0));
  socket.on("close", (why) => (code ??= why));
  socket.on("open", () => first !== undefined && socket.send(first));
  const say = (message: unknown): void => socket.send(JSON.stringify(message));
  return { socket, heard, say, closed: () => code };
}
const health = async (rest?: string): Promise<Record<string, unknown>> => {
  const headers = rest ? { "x-check": rest } : {};
  return (await fetch(`http://127.0.0.1:${server.port}/health`, { headers })).json() as never;
};

function media(there = true) {
  const rooms = new Set<string>();
  const given: { room: string; canSpeak: boolean }[] = [];
  const server: MediaServer = {
    url: "wss://media.example.test",
    createRoom: async (room) => {
      if (!there) throw new Error("not there");
      rooms.add(room);
    },
    token: async (room, _identity, canSpeak) => {
      given.push({ room, canSpeak });
      return `token ${given.length}`;
    },
    setCanSpeak: async () => {},
    remove: async () => {},
    participants: async () => [],
    deleteRoom: async (room) => void rooms.delete(room),
  };
  return { server, rooms, given, start: () => (there = true), stop: () => (there = false) };
}

describe("a ticket", () => {
  it("is good for its own purpose, with the right key, and for ten minutes", () => {
    const made = makeTicket(KEY, "check", 1000);
    expect(isTicket(KEY, "check", made, 1000)).toBe(true);
    expect(isTicket(KEY, "check", made, 1000 + CHECK_TICKET_MS)).toBe(false);
    expect(isTicket(KEY, "rest", made, 1000)).toBe(false);
    expect(isTicket("another key", "check", made, 1000)).toBe(false);
    const [until, ...rest] = made.split(".");
    expect(isTicket(KEY, "check", [Number(until) + 1, ...rest].join("."), 1000)).toBe(false);
    for (const wrong of ["", "..", undefined, 7, "x".repeat(500)]) {
      expect(isTicket(KEY, "check", wrong, 0)).toBe(false);
    }
  });
});

describe("the connection test", () => {
  it("sends every ping back, and leads into no session", async () => {
    await start();
    const page = open(ticket());
    await vi.waitFor(() => expect(page.heard).toEqual([{ type: "ready" }]));
    page.say({ type: "ping", n: 1 });
    page.say({ type: "ping", n: 2 });
    await vi.waitFor(() =>
      expect(page.heard.slice(1)).toEqual([
        { type: "ping", n: 1 },
        { type: "ping", n: 2 },
      ]),
    );
    expect(server.sessions.size).toBe(0);
    // Whoever says anything else is not our page.
    page.say({ type: "join", name: "Ada" });
    await vi.waitFor(() => expect(page.closed()).toBeDefined());
    expect(server.sessions.size).toBe(0);
  });

  it("lets nobody in without a ticket that is good", async () => {
    await start();
    const old = ticket("check", Date.now() - CHECK_TICKET_MS);
    for (const wrong of [
      "",
      "hello",
      old,
      ticket("rest"),
      makeTicket("another", "check", Date.now()),
    ]) {
      const page = open(wrong);
      await vi.waitFor(() => expect(page.closed()).toBe(CHECK_REFUSED));
      expect(page.heard).toEqual([]);
    }
    await server.close();
    // Without a key there is no such test at all.
    await start({ checkKey: undefined });
    const page = open(ticket());
    await vi.waitFor(() => expect(page.closed()).toBeDefined());
    expect(await health()).toMatchObject({ checks: false });
  });

  it("takes only a few at once, and room is free again after them", async () => {
    await start();
    const pages = Array.from({ length: MAX_CHECKS }, () => open(ticket()));
    await vi.waitFor(() => expect(pages.every(({ heard }) => heard.length === 1)).toBe(true));
    const late = open(ticket());
    // Told why, so that the page does not take it for a blocked network.
    await vi.waitFor(() => expect(late.closed()).toBe(CHECK_BUSY));
    expect(late.heard).toEqual([]);
    pages[0]!.socket.close();
    await vi.waitFor(async () => {
      const next = open(ticket());
      await vi.waitFor(() => expect(next.heard).toHaveLength(1), 200);
    });
  });

  it("keeps its places from whoever shows no ticket", async () => {
    await start();
    const strangers = Array.from({ length: MAX_CHECKS + 1 }, () => open());
    await vi.waitFor(() =>
      expect(strangers.every(({ socket }) => socket.readyState === socket.OPEN)).toBe(true),
    );
    clock = 60_000;
    // Nor does it count as a test, which would put off the server's early end.
    expect(await health(ticket("rest"))).toMatchObject({ idleSeconds: 60 + CHECK_REST_MS / 1000 });
    const page = open(ticket());
    await vi.waitFor(() => expect(page.heard).toEqual([{ type: "ready" }]));
    await vi.waitFor(
      () => expect(strangers.every(({ closed }) => closed() !== undefined)).toBe(true),
      5000,
    );
    expect(page.closed()).toBeUndefined();
  });

  it("has an end to how many may wait without a ticket", async () => {
    await start();
    const strangers = Array.from({ length: MAX_WAITING }, () => open());
    await vi.waitFor(() =>
      expect(strangers.every(({ socket }) => socket.readyState === socket.OPEN)).toBe(true),
    );
    const late = open(ticket());
    await vi.waitFor(() => expect(late.closed()).toBe(CHECK_BUSY));
  });

  it("opens an empty voice room to listen only, and takes it away again", async () => {
    const voice = media(false);
    await start({ media: voice.server });
    const page = open(ticket());
    await vi.waitFor(() => expect(page.heard).toHaveLength(1));
    // The media server starts after the game.
    page.say({ type: "voice" });
    await vi.waitFor(() => expect(page.heard[1]).toEqual({ type: "voice", state: "later" }));
    voice.start();
    page.say({ type: "voice" });
    const { url } = voice.server;
    await vi.waitFor(() =>
      expect(page.heard[2]).toEqual({ type: "voice", state: "on", url, token: "token 1" }),
    );
    expect(voice.given[0]).toMatchObject({ canSpeak: false });
    // Never the name of a session's room.
    expect([...voice.rooms][0]).toMatch(/^check-[0-9a-f]{24}$/);
    page.socket.close();
    await vi.waitFor(() => expect(voice.rooms.size).toBe(0));
  });

  it("says so where there is no voice chat", async () => {
    await start();
    const page = open(ticket());
    await vi.waitFor(() => expect(page.heard).toHaveLength(1));
    page.say({ type: "voice" });
    await vi.waitFor(() => expect(page.heard[1]).toEqual({ type: "voice", state: "off" }));
  });
});

describe("a server that was started for a test", () => {
  it("is not kept awake by it", async () => {
    await start();
    const page = open(ticket());
    await vi.waitFor(() => expect(page.heard).toHaveLength(1));
    clock = 100_000;
    expect(await health()).toMatchObject({ idleSeconds: 100, players: 0, checks: true });
  });

  it("stops sooner once the account service has said so, but not during a test", async () => {
    await start();
    clock = 60_000;
    // Anybody can ask how it is, and nobody else can make it stop sooner.
    expect(await health("hello")).toMatchObject({ idleSeconds: 60 });
    expect(await health(ticket())).toMatchObject({ idleSeconds: 60 });
    const sooner = 60 + CHECK_REST_MS / 1000;
    expect(await health(ticket("rest"))).toMatchObject({ idleSeconds: sooner });
    expect(await health()).toMatchObject({ idleSeconds: sooner });
    const page = open(ticket());
    await vi.waitFor(() => expect(page.heard).toHaveLength(1));
    expect(await health()).toMatchObject({ idleSeconds: 60 });
    page.socket.close();
    await vi.waitFor(async () => expect(await health()).toMatchObject({ idleSeconds: sooner }));
  });

  it("is not switched off under a test", async () => {
    await start();
    const page = open(ticket());
    await vi.waitFor(() => expect(page.heard).toHaveLength(1));
    clock = 45 * 60_000;
    expect(await health()).toMatchObject({ idleSeconds: CHECK_IDLE_MAX_S });
    page.socket.close();
    await vi.waitFor(async () => expect(await health()).toMatchObject({ idleSeconds: 45 * 60 }));
  });

  it("stays for a booked session, however long ago the test has started it", async () => {
    await start();
    const MINUTE = 60_000;
    const idle = async (minutes: number, told?: TicketKind): Promise<number> => {
      clock = minutes * MINUTE;
      return (await health(told && ticket(told))).idleSeconds as number;
    };
    // Started 31 minutes before the session: without a word it would stop a minute before it.
    await idle(1, "rest");
    for (const minutes of [16, 21, 26]) expect(await idle(minutes, "stay")).toBe(minutes * 60);
    for (const minutes of [31, 36]) expect(await idle(minutes, "stay")).toBe(STAY_IDLE_MAX_S);
    // One word may get lost.
    expect(await idle(46)).toBe(STAY_IDLE_MAX_S);
    // Only the account service can say so, and once it no longer does the server stops.
    expect(await idle(47, "check")).toBe(47 * 60);
  });

  it("does not take the word to stay for somebody's arrival", async () => {
    await start();
    clock = 60_000;
    // The first start with voice restarts the game only if this has not gone down (setup.sh).
    expect(await health(ticket("stay"))).toMatchObject({ idleSeconds: 60, players: 0 });
    clock = 120_000;
    expect(await health()).toMatchObject({ idleSeconds: 120 });
  });

  it("has its whole half hour again once somebody opens a session", async () => {
    await start({ createKey: "create" });
    clock = 60_000;
    await health(ticket("rest"));
    await fetch(`http://127.0.0.1:${server.port}/sessions`, {
      method: "POST",
      headers: { "x-create-key": "create" },
    });
    clock = 70_000;
    expect(await health(ticket("rest"))).toMatchObject({ idleSeconds: 10 });
  });
});

describe("the operator's look at it", () => {
  it("names the sessions to the account service alone, and changes nothing", async () => {
    await start();
    const { port } = server;
    const made = await fetch(`http://127.0.0.1:${port}/sessions`, { method: "POST" });
    const { code } = (await made.json()) as { code: string };
    const player = new WebSocket(`ws://127.0.0.1:${port}/s/${code}?role=client`);
    sockets.push(player);
    player.on("open", () => player.send(encodeMessage(joinMessage(""))));
    await vi.waitFor(() => expect(server.sessions.get(code)!.players.size).toBe(1));
    const about = { code, phase: "lobby", players: 1, host: false };
    expect((await health(ticket("look"))).sessions).toEqual([about]);
    // A code opens a session: nobody else may learn one.
    for (const wrong of [
      ...[undefined, "x", ticket("check"), ticket("rest"), ticket("stay")],
      ...[
        makeTicket("another key", "look", Date.now()),
        ticket("look", Date.now() - CHECK_TICKET_MS),
      ],
    ]) {
      expect(await health(wrong)).not.toHaveProperty("sessions");
    }
  });

  it("does not keep it awake", async () => {
    await start();
    clock = 29 * 60_000;
    expect(await health(ticket("look"))).toMatchObject({ idleSeconds: 29 * 60, sessions: [] });
    clock = 30 * 60_000;
    expect(await health(ticket("look"))).toMatchObject({ idleSeconds: 1800 });
    expect(await health()).toMatchObject({ idleSeconds: 1800 });
  });
});
