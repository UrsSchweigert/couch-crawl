/**
 * Tickets of the connection test (#124). The account service makes them with the key that it shares
 * with the game server, so the game server need not ask anybody. They hold nothing about a person.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** Long enough for a server that has to start first. */
export const CHECK_TICKET_MS = 10 * 60_000;

/**
 * `check`: opens the test. `rest`: the account service says that the server is up for a test only, so
 * that it may stop sooner (`server.ts`). `stay`: a booked session is near or on, so it must not stop
 * for want of players. `look`: the operator asks what goes on (`/health`), which changes nothing. One
 * is never taken for the other.
 */
export type TicketKind = "check" | "rest" | "stay" | "look";

const sign = (key: string, kind: TicketKind, said: string): string =>
  createHmac("sha256", key).update(`connection test\n${kind}\n${said}`).digest("hex");

export function makeTicket(key: string, kind: TicketKind, now: number): string {
  const said = `${now + CHECK_TICKET_MS}.${randomBytes(8).toString("hex")}`;
  return `${said}.${sign(key, kind, said)}`;
}

export function isTicket(key: string, kind: TicketKind, given: unknown, now: number): boolean {
  if (typeof given !== "string" || given.length > 200) return false;
  const [until = "", nonce = "", mac = ""] = given.split(".");
  const digest = (text: string): Buffer => createHash("sha256").update(text).digest();
  if (!timingSafeEqual(digest(mac), digest(sign(key, kind, `${until}.${nonce}`)))) return false;
  return Number(until) > now;
}
