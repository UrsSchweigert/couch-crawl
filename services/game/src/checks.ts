/**
 * The game server's side of the connection test (#124): sends pings back and opens the way into an
 * empty voice room. Nobody gets from here into a session, and it does not keep the server awake.
 * Nothing about it is kept or logged.
 */
import { randomBytes } from "node:crypto";
import {
  CHECK_BUSY,
  CHECK_REFUSED,
  decodeCheckRequest,
  type CheckAnswer,
} from "@couch-crawl/protocol";
import type { WebSocket } from "ws";
import type { MediaServer } from "./voice";

/** At once; a test takes a minute or two. */
export const MAX_CHECKS = 5;
/** Voice may come minutes after the game when the server has just started. */
export const CHECK_MS = 5 * 60_000;
const TICKET_WAIT_MS = 5000;
/** Three ways, and asking again while voice is not there yet. */
export const MAX_VOICE_ASKED = 40;
/** Far more than a test needs. */
export const MAX_PINGS = 1000;

export interface ChecksOptions {
  isTicket: (given: string) => boolean;
  media?: MediaServer | undefined;
  /** Shorter in tests. */
  checkMs?: number;
}

export class Checks {
  private readonly open = new Set<WebSocket>();

  constructor(private readonly options: ChecksOptions) {}

  get running(): number {
    return this.open.size;
  }

  attach(socket: WebSocket): void {
    // Followed by "close".
    socket.on("error", () => {});
    if (this.open.size >= MAX_CHECKS) return socket.close(CHECK_BUSY);
    this.open.add(socket);
    const { isTicket, media, checkMs = CHECK_MS } = this.options;
    const room = `check-${randomBytes(12).toString("hex")}`;
    let admitted = false;
    let pings = 0;
    let asked = 0;
    let made: Promise<void> | undefined;
    let timer = setTimeout(() => socket.terminate(), Math.min(TICKET_WAIT_MS, checkMs));
    const say = (answer: CheckAnswer): void => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(answer));
    };
    const voice = async (server: MediaServer): Promise<void> => {
      try {
        // Every time: one that has been empty for a while is gone.
        made = server.createRoom(room);
        await made;
        // Listening only, and there is nobody to listen to.
        const token = await server.token(room, `check-${asked}`, false);
        say({ type: "voice", state: "on", url: server.url, token });
      } catch {
        say({ type: "voice", state: "later" });
      }
    };
    socket.on("message", (data, isBinary) => {
      const text = isBinary ? "" : String(data);
      if (!admitted) {
        if (!isTicket(text)) return socket.close(CHECK_REFUSED);
        admitted = true;
        clearTimeout(timer);
        timer = setTimeout(() => socket.terminate(), checkMs);
        return say({ type: "ready" });
      }
      const request = decodeCheckRequest(text);
      if (request?.type === "ping" && ++pings <= MAX_PINGS) return say(request);
      if (request?.type === "voice" && ++asked <= MAX_VOICE_ASKED) {
        return media ? void voice(media) : say({ type: "voice", state: "off" });
      }
      socket.terminate();
    });
    socket.on("close", () => {
      clearTimeout(timer);
      this.open.delete(socket);
      // Also one that is only just being made.
      void made?.then(() => media?.deleteRoom(room)).catch(() => {});
    });
  }

  close(): void {
    for (const socket of this.open) socket.terminate();
  }
}
