/**
 * What goes on right now, for the operator's overview (docs/specs/accounts-booking.md, "The
 * overview"). It only looks: the game server is asked how it is by its public address, which
 * reaches nobody while the machine is off. Nothing here may start it, keep it awake or write.
 */
import type { Phase } from "@couch-crawl/protocol";
import { makeTicket } from "../../game/src/checkTicket";
import type { Booking, Database, TestSession } from "./database";
import { ANSWER_MS, TEST_SESSION_MS, WAKE_MS } from "./limits";
import { wakesFor } from "./testSessions";
import { endOf } from "./times";
import type { ServerHealth } from "./watch";

export interface NowSession {
  /** Of the booking or the test session. */
  id: string;
  phase: Phase;
  /** Connected, without the host. */
  players: number;
  host: boolean;
}

export type ServerNow =
  | {
      state: "awake";
      /** Since when, if it says so. */
      since?: string;
      /** Missing from a game server that does not name them yet. */
      sessions?: NowSession[];
      /** Open there, and neither a booking nor a test session of ours that is on. */
      others?: { n: number; players: number };
      /** All who are connected and keep it awake, hosts included. */
      players: number;
    }
  /**
   * No answer. `asleep`: nobody needs it, so it is off as usual. `starting`: it is being woken about
   * now. `silent`: a booked session is on or about to begin, so it should answer.
   */
  | { state: "asleep" | "starting" | "silent" };

export interface NowView {
  at: string;
  /** Missing: this service cannot ask the game server. */
  server?: ServerNow;
}

/** What no answer means at this time. */
export function withoutAnswer(
  bookings: readonly Booking[],
  tests: readonly TestSession[],
  now: number,
): "asleep" | "starting" | "silent" {
  const within = (ms: number): boolean =>
    bookings.some((b) => b.state === "booked" && now >= b.start - ms && now < endOf(b));
  if (within(ANSWER_MS)) return "silent";
  return within(WAKE_MS) || tests.some((test) => wakesFor(test, now)) ? "starting" : "asleep";
}

/** What it says, with our own names for the sessions: their codes stay here. */
export function awake(
  { players, upSeconds, sessions }: ServerHealth,
  bookings: readonly Booking[],
  tests: readonly TestSession[],
  now: number,
): ServerNow {
  const since =
    upSeconds === undefined ? {} : { since: new Date(now - upSeconds * 1000).toISOString() };
  const about = { state: "awake" as const, players, ...since };
  if (!sessions) return about;
  const ids = new Map([
    ...bookings
      .filter((b) => b.state === "booked" && now >= b.start && now < endOf(b))
      .map((b) => [b.code, b.id] as const),
    ...tests.filter((t) => now < t.start + TEST_SESSION_MS).map((t) => [t.code, t.id] as const),
  ]);
  const known: NowSession[] = [];
  const others = { n: 0, players: 0 };
  for (const { code, phase, players, host } of sessions) {
    const id = ids.get(code);
    if (id !== undefined) known.push({ id, phase, players, host });
    // One that is over is kept for a while, to show how it ended.
    else if (phase !== "ended" || players > 0) {
      others.n++;
      others.players += players;
    }
  }
  return { ...about, sessions: known, ...(others.n > 0 ? { others } : {}) };
}

export interface NowOptions {
  database: Database;
  /** Shared with the game server; without it that names no sessions. */
  serverKey?: string | undefined;
  now: () => number;
  glance?: ((told?: string) => Promise<ServerHealth | null>) | undefined;
}

export class Now {
  constructor(private readonly options: NowOptions) {}

  async view(): Promise<NowView> {
    const { database, serverKey, now, glance } = this.options;
    const at = new Date(now()).toISOString();
    if (!glance) return { at };
    const [health, { bookings, tests }] = await Promise.all([
      glance(serverKey && makeTicket(serverKey, "look", now())),
      database.atomically((tx) => ({ bookings: tx.bookings(), tests: tx.tests() })),
    ]);
    const server = health
      ? awake(health, bookings, tests, now())
      : { state: withoutAnswer(bookings, tests, now()) };
    return { at, server };
  }
}
