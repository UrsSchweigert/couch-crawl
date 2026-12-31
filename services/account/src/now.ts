/**
 * What goes on right now, for the operator's overview (docs/specs/accounts-booking.md, "The
 * overview"). It only looks: the game server is asked how it is by its public address, which
 * reaches nobody while the machine is off. Nothing here may start it, keep it awake or write.
 */
import type { Phase } from "@couch-crawl/protocol";
import { makeTicket } from "../../game/src/checkTicket";
import type { Booking, Database, TestSession } from "./database";
import { EARLY_MS, TEST_SESSION_MS, WAKE_MS } from "./limits";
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
   * No answer. `asleep`: nobody needs it, so it is most likely off. `starting`: a session is near, and
   * it is being woken. `unsure`: a test session is on, and it may have gone to sleep for want of
   * players or be broken. `silent`: a booked session needs it, so it should answer.
   */
  | { state: "asleep" | "starting" | "unsure" | "silent" };

export interface NowView {
  at: string;
  /** Missing: this service cannot ask the game server. */
  server?: ServerNow;
}

const isOn = (booking: Booking, now: number, before = 0): boolean =>
  booking.state === "booked" && now >= booking.start - before && now < endOf(booking);

/** What no answer means at this time. `missed`: the timer has found it missing for a session. */
export function withoutAnswer(
  bookings: readonly Booking[],
  tests: readonly TestSession[],
  now: number,
  missed = false,
): "asleep" | "starting" | "unsure" | "silent" {
  if (bookings.some((b) => isOn(b, now))) return "silent";
  // One that was confirmed late has the server started late: that alone is no trouble.
  if (bookings.some((b) => isOn(b, now, WAKE_MS))) return missed ? "silent" : "starting";
  if (tests.some((test) => wakesFor(test, now))) return "starting";
  return tests.some(({ start }) => now < start + TEST_SESSION_MS) ? "unsure" : "asleep";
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
    ...bookings.filter((b) => isOn(b, now, EARLY_MS)).map((b) => [b.code, b.id] as const),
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
  /** Whether the timer has found the game server missing for a session, and that is not over. */
  missed: () => Promise<boolean>;
}

export class Now {
  constructor(private readonly options: NowOptions) {}

  async view(): Promise<NowView> {
    const { database, serverKey, now, glance, missed } = this.options;
    const at = new Date(now()).toISOString();
    if (!glance) return { at };
    const ask = () => glance(serverKey && makeTicket(serverKey, "look", now()));
    const [first, { bookings, tests }] = await Promise.all([
      ask(),
      database.atomically((tx) => ({ bookings: tx.bookings(), tests: tx.tests() })),
    ]);
    // Once more while people may be playing: one short question that is lost is no trouble yet.
    const health = first ?? (bookings.some((b) => isOn(b, now(), EARLY_MS)) ? await ask() : null);
    if (health) return { at, server: awake(health, bookings, tests, now()) };
    const known = await missed().catch(() => false);
    const server = { state: withoutAnswer(bookings, tests, now(), known) };
    return { at, server };
  }
}
