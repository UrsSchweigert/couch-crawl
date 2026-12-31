/**
 * Booked sessions: asks the account service what a session link opens. The server creates such a
 * session when it is first asked for from a few minutes before its start until its end.
 */
import { PICTURE_STATES, isSize, throughLimit, type Pictures } from "@couch-crawl/protocol";
import type { Plan } from "./limits";
import type { PictureStore } from "./photographer";
import type { PlayedStore } from "./tally";

export interface Booked {
  plan: Plan;
  /**
   * When it can be joined, as the account service writes it, and in how many ms. Missing from an
   * account service that lets nobody in before the start.
   */
  opens?: string;
  opensIn?: number;
  /** When it begins: from then on the run can start. */
  start: string;
  startsIn: number;
  /** In how many ms it is over. */
  endsIn: number;
  adminKey: string;
  /** Of the host's own link; undefined where the booking has none. */
  hostKey?: string;
  /** Whether pictures are taken; "none": there is nowhere to keep them. */
  pictures: Pictures;
}

/** Undefined for a link with no booking. Rejects when that cannot be found out. */
export type BookingLookup = (code: string) => Promise<Booked | undefined>;

const REQUEST_MS = 5000;
/** A picture is larger, and is written to a store of its own. */
const PICTURE_MS = 15_000;

export function accountBookings(url: string, key: string): BookingLookup {
  const lookup: BookingLookup = async (code) => {
    const response = await throughLimit(() =>
      fetch(`${url.replace(/\/+$/, "")}/session/${code}`, {
        headers: { "X-Server-Key": key },
        signal: AbortSignal.timeout(REQUEST_MS),
      }),
    );
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`account service: ${response.status}`);
    const answer = (await response.json()) as Record<string, unknown>;
    const { kind, size, start, startsIn, endsIn, adminKey } = answer;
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
    // An account service from before there were pictures says nothing about them.
    const pictures = PICTURE_STATES.find((state) => state === answer.pictures) ?? "none";
    const { hostKey, opens, opensIn } = answer;
    const early =
      typeof opens === "string" && typeof opensIn === "number" ? { opens, opensIn } : {};
    const host = typeof hostKey === "string" && hostKey !== "" ? { hostKey } : {};
    return { plan, ...early, start, startsIn, endsIn, adminKey, pictures, ...host };
  };
  /** Being asked right now: a whole team comes at the same moment, and one answer does for all. */
  const asked = new Map<string, ReturnType<BookingLookup>>();
  return (code) => {
    const there = asked.get(code);
    if (there) return there;
    const mine = lookup(code).finally(() => asked.delete(code));
    asked.set(code, mine);
    return mine;
  };
}

/** Hands the counts of a session to the account service, for the operator's reports. */
export function accountPlayed(url: string, key: string): PlayedStore {
  return async (code, id, played) => {
    const { ok, status } = await throughLimit(() =>
      fetch(`${url.replace(/\/+$/, "")}/session/${code}/played`, {
        method: "POST",
        headers: { "X-Server-Key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...played }),
        signal: AbortSignal.timeout(REQUEST_MS),
      }),
    );
    // The booking is gone. A service from before there were such counts answers 401: tried again.
    if (!ok && status !== 404) throw new Error(`account service: ${status}`);
    return ok;
  };
}

/** Hands the pictures of a session to the account service. */
export function accountPictures(url: string, key: string): (code: string) => PictureStore {
  const ask = async (code: string, method: string, body: unknown) => {
    const response = await throughLimit(() =>
      fetch(`${url.replace(/\/+$/, "")}/session/${code}/pictures`, {
        method,
        headers: { "X-Server-Key": key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(PICTURE_MS),
      }),
    );
    const { ok, status } = response;
    return { ok, status, text: await response.text() };
  };
  return (code) => ({
    async keep({ jpeg, ...about }) {
      const data = Buffer.from(jpeg).toString("base64");
      const { ok, status } = await ask(code, "POST", { ...about, jpeg: data });
      // The booking is gone, or its pictures are switched off.
      if (!ok && status !== 404 && status !== 409) throw new Error(`account service: ${status}`);
      return ok;
    },
    async switch(on) {
      const { ok, status, text } = await ask(code, "PUT", { on });
      // An "on" for a session that is over changes nothing. An "off" is only done with where there
      // is no booking (any more): any other 404, such as for a wrong key, has deleted nothing.
      const gone = status === 404 && (on || text.includes('"no-booking"'));
      if (!ok && !gone) throw new Error(`account service: ${status}`);
    },
  });
}
