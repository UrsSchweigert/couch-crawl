/**
 * The connection test of a team lead (#124): what its page and the game server say to each other over
 * a WebSocket of its own at `CHECK_PATH`. It leads into no session. The first message is the ticket
 * from the account service, everything after it is one of these.
 */
export const CHECK_PATH = "/check";
/** The round trip is measured for so long, with one message after the other in this rhythm. */
export const CHECK_ROUND_TRIPS_MS = 20_000;
export const CHECK_EVERY_MS = 250;
/**
 * The codes with which the server ends it at once: the ticket is not good, or too many test at the same
 * time. They tell the page that the network is not to blame.
 */
export const CHECK_REFUSED = 4403;
export const CHECK_BUSY = 4429;

export type CheckRequest =
  /** Comes back as it is. */
  | { type: "ping"; n: number }
  /** Asks for a way into an empty voice room; a new one for every try. */
  | { type: "voice" };

export type CheckAnswer =
  /** The ticket is good. */
  | { type: "ready" }
  | { type: "ping"; n: number }
  /**
   * `off`: this server has no voice chat. `later`: its media server does not answer yet, as just after
   * the start.
   */
  | { type: "voice"; state: "off" | "later" }
  | { type: "voice"; state: "on"; url: string; token: string };

/** Undefined for anything else. */
export function decodeCheckRequest(text: string): CheckRequest | undefined {
  try {
    const value = JSON.parse(text) as { type?: unknown; n?: unknown } | null;
    if (value?.type === "voice") return { type: "voice" };
    if (value?.type === "ping" && Number.isSafeInteger(value.n)) {
      return { type: "ping", n: value.n as number };
    }
  } catch {
    // Not ours.
  }
  return undefined;
}

/** What the account service says about the test to somebody signed in. */
export interface CheckState {
  /** Tests that this account can still make today. */
  left: number;
  /** Why there can be none now: nothing is booked or requested, or today's are used up. */
  why?: "no-session" | "checks-used";
  /** ISO time from which there can be one again, if they are used up. */
  again?: string;
}
