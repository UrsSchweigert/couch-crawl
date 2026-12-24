import { noCredits } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { AccountApi } from "../src/account/api";
import { dropProof, keepMissingProof, keepProof, knownProofs } from "../src/account/known";
import {
  PRODUCT_NAMES,
  bookingName,
  bookingOf,
  dayRange,
  dayValue,
  mailOf,
  problemText,
  requestText,
  spareCredits,
  stateText,
  timeRange,
  totalOf,
} from "../src/account/words";

const BASE = "http://account.example.test";

function api(status: number, answer: unknown, token?: string) {
  const asked: { url: string; init: RequestInit }[] = [];
  const request = (async (url: string, init: RequestInit) => {
    asked.push({ url, init });
    return new Response(status === 204 ? null : JSON.stringify(answer), { status });
  }) as typeof fetch;
  return { asked, client: new AccountApi(BASE, () => token, request) };
}

describe("account calls", () => {
  it("carry the token only where somebody is signed in", async () => {
    const out = api(202, {});
    await out.client.sendCode("lead@example.test");
    expect(out.asked[0]!.init.headers).toEqual({});
    const signed = api(200, { starts: ["x"] }, "abc");
    const from = new Date("2027-01-05T00:00:00Z");
    expect(await signed.client.starts("play", from, from, "b1")).toEqual(["x"]);
    expect(signed.asked[0]!.init.headers).toEqual({ Authorization: "Bearer abc" });
    expect(signed.asked[0]!.url).toContain("kind=play");
    expect(signed.asked[0]!.url).toContain("booking=b1");
  });

  it("take an answer without a body", async () => {
    await expect(api(204, undefined, "abc").client.delete()).resolves.toEqual({});
  });

  it("fail with the service's word", async () => {
    await expect(api(409, { error: "full" }).client.book("play", "x")).rejects.toMatchObject({
      reason: "full",
    });
    const down = new AccountApi(BASE, () => undefined, (async () => {
      throw new TypeError("no network");
    }) as typeof fetch);
    await expect(down.account()).rejects.toMatchObject({ reason: "offline" });
  });
});

describe("the proofs of a known browser", () => {
  const storage = () => {
    const kept = new Map<string, string>();
    return {
      kept,
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    };
  };

  it("are kept for five addresses, one each, the newest first", () => {
    const own = storage();
    for (const address of ["a", "b", "c", "d", "e", "f"]) keepProof(`${address}.1.x`, own);
    expect(knownProofs(own)).toEqual(["f.1.x", "e.1.x", "d.1.x", "c.1.x", "b.1.x"]);
    keepProof("d.2.x", own);
    expect(knownProofs(own)[0]).toBe("d.2.x");
    expect(knownProofs(own)).toHaveLength(5);
  });

  it("are not replaced while there is one, and go with the account", () => {
    const own = storage();
    keepMissingProof("a.1.x", own);
    keepMissingProof("a.2.x", own);
    expect(knownProofs(own)).toEqual(["a.1.x"]);
    dropProof("a.9.x", own);
    expect(own.kept.size).toBe(0);
  });

  it("are none where something else is stored", () => {
    const own = storage();
    for (const text of ["", "{", "3", '{"a":1}']) {
      own.setItem("cc.account.known", text);
      expect(knownProofs(own)).toEqual([]);
    }
  });
});

describe("days and times", () => {
  it("cover a whole day of this computer", () => {
    const [from, to] = dayRange("2027-03-28")!;
    expect(dayValue(from)).toBe("2027-03-28");
    expect(dayValue(to)).toBe("2027-03-28");
    expect(dayValue(new Date(to.getTime() + 1))).toBe("2027-03-29");
    expect(dayRange("")).toBeUndefined();
  });

  it("are written with the time zone", () => {
    const start = new Date(2027, 0, 5, 14, 0).toISOString();
    const end = new Date(2027, 0, 5, 18, 0).toISOString();
    expect(timeRange({ start, end })).toMatch(/Tue.*5 January 2027.*14:00 to 18:00/);
  });

  it("name a booking with its size and host, and add up the price", () => {
    expect(bookingName({ kind: "trial" })).toBe("Free trial (1 hour, 2 players)");
    expect(bookingName({ kind: "play", size: "medium", host: "session" })).toBe(
      "Play session (4 hours), 6 to 7 players, host for the whole session",
    );
    expect(totalOf(["small", "host-kickoff"])).toBe(149);
    expect(totalOf(["full", "host-session"])).toBe(349);
    expect(totalOf(["medium"])).toBe(149);
    expect(Object.values(PRODUCT_NAMES).every(Boolean)).toBe(true);
  });

  it("name on the button what is asked for and what it costs", () => {
    expect(requestText({ kind: "trial" }, [])).toBe("Request a free trial: 0 EUR");
    const play = { kind: "play", size: "small", host: "kickoff" } as const;
    const price = totalOf(["small", "host-kickoff"]);
    expect(requestText(play, ["small", "host-kickoff"])).toBe(
      `Request a play session, 4 to 5 players, host for the kick-off: ${price} EUR`,
    );
    expect(requestText({ kind: "play", size: "small" }, [])).toBe(
      "Request a play session, 4 to 5 players: covered by your credit",
    );
  });

  it("promise a credit to one open request only", () => {
    const asked = {
      id: "a",
      kind: "play" as const,
      start: "",
      end: "",
      unpaid: ["small" as const],
    };
    const credits = { ...noCredits(), small: 1, medium: 1 };
    const requested = { ...asked, state: "requested" as const };
    expect(spareCredits(credits, [requested])).toEqual({ ...credits, small: 0 });
    // One that is over, dropped or confirmed no longer waits for a credit.
    expect(spareCredits(credits, [{ ...asked, state: "cancelled" }])).toEqual(credits);
    expect(spareCredits(credits, [{ ...requested, unpaid: [] }])).toEqual(credits);
    expect(credits.small).toBe(1);
  });

  it("say what a request waits for", () => {
    const booking = { id: "a", kind: "play" as const, start: "", end: "" };
    expect(stateText({ ...booking, state: "requested" }, false)).toContain("confirmation");
    expect(stateText({ ...booking, state: "requested", due: 99 }, false)).toContain("99 EUR");
    const waiting = { ...booking, state: "awaiting-payment" as const, due: 99 };
    expect(stateText(waiting, false)).toContain("99 EUR. Payment details follow");
    expect(stateText(waiting, true)).not.toContain("organiser");
    expect(stateText({ ...booking, state: "booked" }, true)).toBe("");
    expect(stateText({ ...booking, kind: "trial", state: "lapsed" }, true)).not.toContain("paid");
  });

  it("has words for every refusal", () => {
    expect(problemText("too-many-requests")).toContain("3 requests");
    expect(problemText("something-new")).toBe("That did not work. Try again.");
  });
});

describe("the link of a booking", () => {
  const link = "https://game.test/play/?code=ABCD2345";
  const times = { start: "2027-01-05T13:00:00.000Z", end: "2027-01-05T17:00:00.000Z" };

  it("goes into a mail of the lead's own, with the time and what is needed", () => {
    const body = new URL(mailOf(link, times)).searchParams.get("body")!;
    expect(body).toContain(link);
    expect(body).toContain(timeRange(times));
    expect(body).toContain("mouse and a keyboard");
  });

  it("finds the booking it belongs to", () => {
    const bookings = [{ id: "a" }, { id: "b", link }] as Parameters<typeof bookingOf>[0];
    expect(bookingOf(bookings, "ABCD2345")?.id).toBe("b");
    expect(bookingOf(bookings, "ZZZZ2345")).toBeUndefined();
  });
});
