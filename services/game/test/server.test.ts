import { connect } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import {
  MAX_PLAYERS,
  decodeServerMessage,
  encodeInput,
  encodeMessage,
  joinMessage,
  webSocketTransport,
  type ServerMessage,
  type Transport,
} from "@couch-crawl/protocol";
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
