/**
 * Booked sessions: asks the account service what a session link opens. The server creates such a
 * session when it is first asked for between its start and its end.
 */
import { isSize } from "@couch-crawl/protocol";
import type { Plan } from "./limits";

export interface Booked {
  plan: Plan;
  /** When it begins, as the account service writes it, and in how many ms. */
  start: string;
  startsIn: number;
  /** In how many ms it is over. */
  endsIn: number;
  adminKey: string;
}

/** Undefined for a link with no booking. Rejects when that cannot be found out. */
export type BookingLookup = (code: string) => Promise<Booked | undefined>;

const REQUEST_MS = 5000;

export function accountBookings(url: string, key: string): BookingLookup {
  return async (code) => {
    const response = await fetch(`${url.replace(/\/+$/, "")}/session/${code}`, {
      headers: { "X-Server-Key": key },
      signal: AbortSignal.timeout(REQUEST_MS),
    });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`account service: ${response.status}`);
    const { kind, size, start, startsIn, endsIn, adminKey } = (await response.json()) as Record<
      string,
      unknown
    >;
    if (
      (kind !== "trial" && (kind !== "play" || !isSize(size))) ||
      typeof start !== "string" ||
      typeof startsIn !== "number" ||
      typeof endsIn !== "number" ||
      typeof adminKey !== "string" ||
      adminKey === ""
    ) {
      throw new Error("account service: not a booking");
    }
    const plan = kind === "trial" ? "trial" : size === "full" ? "team" : (size as Plan);
    return { plan, start, startsIn, endsIn, adminKey };
  };
}
