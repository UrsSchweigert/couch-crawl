import { connect } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import {
  MAX_PLAYERS,
  PROTOCOL_VERSION,
  decodeServerMessage,
  encodeInput,
  encodeMessage,
  joinMessage,
  webSocketTransport,
  type ServerMessage,
  type Transport,
} from "@couch-crawl/protocol";
import { LOBBY_AWAKE_MS } from "../src/limits";
import { startGameServer, type GameServer } from "../src/server";

let server: GameServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

async function createSession(port: number): Promise<string> {
  const response = await fetch(`http://127.0.0.1:${port}/sessions`, { method: "POST" });
  expect(response.status).toBe(201);
  return ((await response.json()) as { code: string }).code;
}

function join(port: number, code: string): Promise<{ transport: Transport; first: ServerMessage }> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/s/${code}?role=client`);
  const transport = webSocketTransport(socket, "client");
  transport.sendReliable(encodeMessage(joinMessage("")));
  return new Promise((resolve, reject) => {
    socket.on("error", reject);
    transport.onReliable((text) => {
      const first = decodeServerMessage(text);
      if (first && first.type !== "roster") resolve({ transport, first });
    });
  });
}

async function until(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 2000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe("game server", () => {
  it("creates a session, seats players, runs their input and frees the slot again", async () => {
    server = await startGameServer({ port: 0 });
    const code = await createSession(server.port);
    const a = await join(server.port, code);
    const b = await join(server.port, code);
    expect(a.first).toMatchObject({ type: "welcome", code, slot: 0 });
    expect(b.first).toMatchObject({ type: "welcome", code, slot: 1 });

    const world = server.sessions.get(code)!.world;
    const startX = world.heroes[0]!.x;
    const otherX = world.heroes[1]!.x;
    a.transport.sendUnreliable(
      new Uint8Array(encodeInput({ seq: 1, stickX: 1, stickY: 0, buttons: 0 })),
    );
    await until(() => world.heroes[0]!.x > startX + 10);
    expect(world.heroes[1]!.x).toBe(otherX);

    a.transport.close();
    await until(() => server!.sessions.get(code)!.players.size === 1);
    expect(world.heroes[0]).toBeDefined();
    b.transport.close();
  });

  it("tells the eleventh player that the session is full", async () => {
    server = await startGameServer({ port: 0 });
    const code = await createSession(server.port);
    const peers = [];
    for (let i = 0; i <= MAX_PLAYERS; i++) peers.push(await join(server.port, code));
    expect(peers[MAX_PLAYERS]!.first).toEqual({ type: "full" });
  });

  it("refuses unknown codes and drops empty sessions", async () => {
    server = await startGameServer({ port: 0, emptySessionMs: 20 });
    await expect(join(server.port, "NOSUCHCD")).rejects.toThrow();
    const code = await createSession(server.port);
    await until(() => !server!.sessions.has(code));
  });

  it("survives malformed and abandoned upgrade requests and oversized frames", async () => {
    server = await startGameServer({ port: 0 });
    const upgrade = (target: string): Promise<void> =>
      new Promise((resolve) => {
        const raw = connect(server!.port, "127.0.0.1", () => {
          raw.write(
            `GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`,
          );
        });
        raw.on("error", () => {});
        raw.on("close", () => resolve());
        raw.resume();
      });
    for (const target of ["//[", "//a:999999", "http://[", "/s/NOSUCHCD?role=client"]) {
      await upgrade(target);
    }
    const code = await createSession(server.port);
    await expect(upgrade(`/s/${code}?role=boss`)).resolves.toBeUndefined();

    const peer = await join(server.port, code);
    peer.transport.sendReliable("x".repeat(10_000));
    await until(() => server!.sessions.get(code)!.players.size === 0);
  });

  it("drops a peer that stops answering pings", async () => {
    server = await startGameServer({ port: 0, heartbeatMs: 20 });
    const code = await createSession(server.port);
    const socket = new WebSocket(`ws://127.0.0.1:${server.port}/s/${code}?role=client`, {
      autoPong: false,
    });
    socket.on("error", () => {});
    socket.on("open", () => socket.send(encodeMessage(joinMessage(""))));
    const session = server.sessions.get(code)!;
    await until(() => session.players.size === 1);
    await until(() => session.players.size === 0);
  });
});

describe("admin over WebSocket", () => {
  it("obeys the key from the session's creation", async () => {
    server = await startGameServer({ port: 0 });
    const response = await fetch(`http://127.0.0.1:${server.port}/sessions`, { method: "POST" });
    const { code, adminKey } = (await response.json()) as { code: string; adminKey: string };
    const socket = new WebSocket(`ws://127.0.0.1:${server.port}/s/${code}?role=admin`);
    socket.on("open", () => {
      socket.send(encodeMessage({ type: "auth", key: adminKey }));
      socket.send(encodeMessage({ type: "admin", command: "lock" }));
    });
    await until(() => server!.sessions.get(code)!.locked);
    socket.close();
  });
});

describe("create key", () => {
  const create = (port: number, key?: string): Promise<Response> =>
    fetch(`http://127.0.0.1:${port}/sessions`, {
      method: "POST",
      headers: key === undefined ? {} : { "X-Create-Key": key },
    });

  it("gives a team session with the key and nothing without it or with a wrong one", async () => {
    server = await startGameServer({ port: 0, createKey: "secret", plan: "team" });
    for (const key of [undefined, "", "wrong"]) {
      expect((await create(server.port, key)).status).toBe(403);
    }
    expect(server.sessions.size).toBe(0);
    const response = await create(server.port, "secret");
    expect(response.status).toBe(201);
    const { code } = (await response.json()) as { code: string };
    expect(server.sessions.get(code)!.plan).toBe("team");
  });

  it("is not asked for on a server that has none, as on one's own computer", async () => {
    server = await startGameServer({ port: 0, plan: "team" });
    const { code } = (await (await create(server.port)).json()) as { code: string };
    expect(server.sessions.get(code)!.plan).toBe("team");
  });

  it("lets the team lead's app in from the origins its pages have on a phone", async () => {
    server = await startGameServer({ port: 0 });
    for (const origin of ["https://localhost", "capacitor://localhost"]) {
      const headers = { Origin: origin };
      const asked = await fetch(`http://127.0.0.1:${server.port}/sessions/none`, { headers });
      expect(asked.headers.get("access-control-allow-origin")).toBe("*");
      const code = await createSession(server.port);
      const url = `ws://127.0.0.1:${server.port}/s/${code}?role=admin`;
      const socket = new WebSocket(url, { headers });
      await new Promise((resolve, reject) => socket.on("open", resolve).on("error", reject));
      socket.close();
    }
  });

  it("lets a web page on another origin send the key", async () => {
    server = await startGameServer({ port: 0, createKey: "secret" });
    const response = await fetch(`http://127.0.0.1:${server.port}/sessions`, { method: "OPTIONS" });
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-headers")).toBe(
      "X-Create-Key, X-Admin-Key, X-Ticket, Content-Type",
    );
  });
});

describe("health", () => {
  it("says whether a restart would disturb nobody, and which program this is", async () => {
    server = await startGameServer({ port: 0, emptySessionMs: 300 });
    const { port } = server;
    const health = async (): Promise<unknown> =>
      (await fetch(`http://127.0.0.1:${port}/health`)).json();
    expect(await health()).toMatchObject({
      ...{ empty: true, release: "", protocol: PROTOCOL_VERSION },
    });
    const made = await fetch(`http://127.0.0.1:${port}/sessions`, { method: "POST" });
    const { code } = (await made.json()) as { code: string };
    const peer = await join(port, code);
    expect(await health()).toMatchObject({ empty: false });
    peer.transport.close();
    // The session is gone some time after its last player.
    await until(() => server!.sessions.size === 0);
    expect(await health()).toMatchObject({ empty: true });
  });

  it("says how long no player has been connected", async () => {
    let clock = 0;
    server = await startGameServer({ port: 0, createKey: "secret", now: () => clock });
    const port = server.port;
    const health = async (): Promise<unknown> =>
      (await fetch(`http://127.0.0.1:${port}/health`)).json();
    clock = 100_000;
    expect(await health()).toMatchObject({ idleSeconds: 100, players: 0 });

    // Who asks without the key does not keep the server awake.
    expect((await fetch(`http://127.0.0.1:${port}/sessions`, { method: "POST" })).status).toBe(403);
    expect(await health()).toMatchObject({ idleSeconds: 100, players: 0 });
    const keyed = await fetch(`http://127.0.0.1:${port}/sessions`, {
      method: "POST",
      headers: { "X-Create-Key": "secret" },
    });
    const { code } = (await keyed.json()) as { code: string };
    expect(await health()).toMatchObject({ idleSeconds: 0, players: 0 });

    const peer = await join(port, code);
    clock = 500_000;
    expect(await health()).toMatchObject({ idleSeconds: 0, players: 1 });
    // The loop notes that somebody is here before they leave.
    await new Promise((r) => setTimeout(r, 30));
    peer.transport.close();
    await until(() => server!.sessions.get(code)!.players.size === 0);
    clock = 560_000;
    expect(await health()).toMatchObject({ idleSeconds: 60, players: 0 });
  });

  it("counts players all through a run, but not for ever in a lobby nobody starts", async () => {
    let clock = 0;
    server = await startGameServer({ port: 0, createKey: "secret", now: () => clock });
    const port = server.port;
    const players = async (): Promise<number> => {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      return ((await response.json()) as { players: number }).players;
    };
    const keyed = await fetch(`http://127.0.0.1:${port}/sessions`, {
      method: "POST",
      headers: { "X-Create-Key": "secret" },
    });
    const { code, adminKey } = (await keyed.json()) as { code: string; adminKey: string };
    await join(port, code);
    expect(await players()).toBe(1);
    clock = LOBBY_AWAKE_MS - 1;
    expect(await players()).toBe(1);
    clock = LOBBY_AWAKE_MS;
    expect(await players()).toBe(0);
    // The team comes late: it counts from then on.
    await join(port, code);
    expect(await players()).toBe(2);
    clock += LOBBY_AWAKE_MS;
    expect(await players()).toBe(0);
    const admin = new WebSocket(`ws://127.0.0.1:${port}/s/${code}?role=admin`);
    admin.on("open", () => {
      admin.send(encodeMessage({ type: "auth", key: adminKey }));
      admin.send(encodeMessage({ type: "admin", command: "start" }));
    });
    await until(() => server!.sessions.get(code)!.phase === "running");
    expect(await players()).toBe(2);
  });
});

describe("the date of a session", () => {
  const dayOf = async (devFloors: boolean): Promise<string> => {
    server = await startGameServer({ port: 0, devFloors });
    const address = `http://127.0.0.1:${server.port}/sessions?day=2027-02-06`;
    const response = await fetch(address, { method: "POST" });
    const { code } = (await response.json()) as { code: string };
    return server.sessions.get(code)!.today();
  };

  it("can be chosen for a test", async () => {
    expect(await dayOf(true)).toBe("2027-02-06");
  });

  it("is today's otherwise", async () => {
    const before = new Date().toISOString().slice(0, 10);
    const day = await dayOf(false);
    expect([before, new Date().toISOString().slice(0, 10)]).toContain(day);
  });
});
