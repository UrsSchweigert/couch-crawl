/**
 * The game server: creates sessions by code, accepts peers over WebSocket and runs every
 * session at the simulation's tick rate.
 *
 *   POST /sessions            -> 201 {"code": "...", "adminKey": "..."}
 *   WS   /s/<code>?role=client
 *   WS   /s/<code>?role=admin    then the admin key as the first message
 */
import { randomBytes, randomInt } from "node:crypto";
import { createServer } from "node:http";
import { TICK_RATE } from "@couch-crawl/sim";
import { WebSocketServer } from "ws";
import type { Plan } from "./limits";
import { Session } from "./session";
import { SessionSockets } from "./socketServer";

/** No 0/O or 1/I, so a code can be read out loud. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 8;
const MAX_SESSIONS = 100;
/** Ten players, two sets of admin controls (phone and panel) and two spares for reconnects. */
const MAX_PEERS = 14;
const MAX_MESSAGE_BYTES = 4096;
/** After a stall, at most this many ticks are caught up at once. */
const MAX_CATCH_UP_TICKS = 6;

export interface GameServerOptions {
  port?: number;
  host?: string;
  /** How long a session with nobody in it is kept. */
  emptySessionMs?: number;
  /** Time between pings; a peer that misses one is dropped. */
  heartbeatMs?: number;
  /** The plan of the sessions created here; a trial until there are credits to check. */
  plan?: Plan;
}

export interface GameServer {
  port: number;
  sessions: ReadonlyMap<string, Session>;
  close(): Promise<void>;
}

export async function startGameServer(options: GameServerOptions = {}): Promise<GameServer> {
  const emptySessionMs = options.emptySessionMs ?? 10 * 60 * 1000;
  const sessions = new Map<string, Session>();
  const sockets = new Map<string, SessionSockets>();
  const emptySince = new Map<string, number>();

  const createSession = (): { code: string; adminKey: string } => {
    let code: string;
    do {
      code = Array.from(
        { length: CODE_LENGTH },
        () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
      ).join("");
    } while (sessions.has(code));
    const transport = new SessionSockets();
    sockets.set(code, transport);
    const makeToken = (): string => randomBytes(16).toString("hex");
    const adminKey = makeToken();
    const session = new Session(code, transport, randomInt(2 ** 32), makeToken, adminKey);
    session.spawnPacks = true;
    session.plan = options.plan ?? "trial";
    session.now = () => performance.now();
    sessions.set(code, session);
    emptySince.set(code, performance.now());
    return { code, adminKey };
  };

  const http = createServer((request, response) => {
    // The game app is served from another origin. Nothing here uses cookies.
    response.setHeader("Access-Control-Allow-Origin", "*");
    if (request.method === "POST" && request.url === "/sessions") {
      if (sessions.size >= MAX_SESSIONS) {
        response.writeHead(503).end();
        return;
      }
      response.writeHead(201, { "Content-Type": "application/json" });
      response.end(JSON.stringify(createSession()));
    } else {
      response.writeHead(404).end();
    }
  });

  const upgrades = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  http.on("upgrade", (request, socket, head) => {
    // Without a listener a reset connection would end the process.
    socket.on("error", () => socket.destroy());
    // Split by hand: `new URL` throws on some targets a client can send.
    const [path = "", query] = (request.url ?? "").split("?", 2);
    const code = path.startsWith("/s/") ? path.slice(3) : "";
    const role = new URLSearchParams(query).get("role");
    const transport = sockets.get(code);
    if (!transport || (role !== "client" && role !== "admin") || transport.peerCount >= MAX_PEERS) {
      socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n", () => socket.destroy());
      return;
    }
    upgrades.handleUpgrade(request, socket, head, (webSocket) => {
      emptySince.delete(code);
      transport.attach(webSocket, role);
    });
  });

  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(options.port ?? 8787, options.host ?? "127.0.0.1", resolve);
  });
  const closeSession = (code: string): void => {
    sockets.get(code)?.close();
    sockets.delete(code);
    sessions.delete(code);
    emptySince.delete(code);
  };

  const tickMs = 1000 / TICK_RATE;
  let last = performance.now();
  let owed = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    owed = Math.min(owed + now - last, tickMs * MAX_CATCH_UP_TICKS);
    last = now;
    for (; owed >= tickMs; owed -= tickMs) {
      for (const [code, session] of sessions) {
        session.checkTime();
        if (!session.active) continue;
        try {
          session.tick();
        } catch (error) {
          // One broken world must not take the other sessions down.
          console.error("session closed after an error", error);
          closeSession(code);
        }
      }
    }
    for (const [code, transport] of sockets) {
      if (transport.peerCount > 0) continue;
      const since = emptySince.get(code);
      if (since === undefined) emptySince.set(code, now);
      else if (now - since >= emptySessionMs) closeSession(code);
    }
  }, 4);
  const pings = setInterval(() => {
    for (const transport of sockets.values()) transport.heartbeat();
  }, options.heartbeatMs ?? 5000);

  const address = http.address();

  return {
    port: typeof address === "object" && address ? address.port : 0,
    sessions,
    close: () =>
      new Promise<void>((resolve) => {
        clearInterval(loop);
        clearInterval(pings);
        for (const transport of sockets.values()) transport.close();
        http.close(() => resolve());
        http.closeAllConnections();
      }),
  };
}
