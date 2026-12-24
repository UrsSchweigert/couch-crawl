import { noCredits } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { AccountApi, type Booking, type Step } from "../src/account/api";
import { dropProof, keepMissingProof, keepProof, knownProofs } from "../src/account/known";
import {
  PRODUCT_NAMES,
  bookingName,
  bookingOf,
  cancelText,
  conditionsText,
  dayRange,
  dayValue,
  isPaid,
  mailOf,
  nextText,
  outcomeText,
  problemText,
  requestText,
  spareCredits,
  stateName,
  stepText,
  stepTime,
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

  it("say what became of a request and what comes next", () => {
    const [start, end] = ["2027-01-05T13:00:00Z", "2027-01-05T17:00:00Z"];
    const booking = { id: "a", kind: "play" as const, start, end };
    const asked = { ...booking, state: "requested" as const };
    expect(stateName(asked)).toBe("Requested");
    const moved = { what: "moved", by: "lead", start } as const;
    expect(stateName({ ...asked, history: [moved] })).toBe("New time requested");
    expect(stateName({ ...asked, history: [{ ...moved, by: "us" }] })).toBe("Requested");
    expect(nextText(asked, false)).toContain("Waiting for our answer; we mail you.");
    expect(nextText({ ...asked, due: 99 }, false)).toContain("99 EUR");
    const waiting = { ...booking, state: "awaiting-payment" as const, due: 99 };
    expect(nextText(waiting, false)).toContain("99 EUR are paid. Payment details follow");
    expect(nextText(waiting, true)).not.toContain("organiser");
    const booked = { ...booking, state: "booked" as const };
    expect(stateName(booked)).toBe("Confirmed");
    expect(nextText(booked, true)).toContain("Send the link");
    expect(stateName({ ...booked, adminKey: "x" })).toBe("Running now");
    expect(nextText({ ...booking, kind: "trial", state: "lapsed" }, true)).not.toContain("paid");
  });

  it("tell each step to the lead and to the operator, in the reader's own time", () => {
    const start = new Date(2027, 0, 5, 14, 0).toISOString();
    const at = new Date(2026, 11, 24, 14, 2).toISOString();
    const said = (step: Omit<Step, "at">, reader: "lead" | "operator" = "lead") =>
      stepText({ at, ...step }, "play", reader);
    expect(stepTime({ at, what: "paid" })).toMatch(/Thu.*24 Dec 2026, 14:02$/);
    expect(stepTime({ what: "paid" })).toBe("Time not recorded");
    expect(said({ what: "requested", start })).toMatch(
      /^You requested a session for Tue.*5 Jan 2027, 14:00\.$/,
    );
    expect(said({ what: "requested", start }, "operator")).toMatch(/^The team lead requested/);
    expect(said({ what: "moved", by: "lead", start })).toMatch(/^You asked for a new time: Tue/);
    expect(said({ what: "moved", by: "us", start })).toMatch(/^We moved it to Tue/);
    expect(said({ what: "confirmed", start })).toMatch(/14:00 and released the link\.$/);
    expect(said({ what: "confirmed", start, due: 50, credit: true })).toMatch(
      /14:00\. After credit, 50 EUR left to pay\.$/,
    );
    expect(said({ what: "cancelled", by: "us", credit: true })).toBe(
      "We cancelled it. What was paid is back as credit.",
    );
    // Nothing is claimed that was not written down.
    expect(stepText({ what: "requested" }, "trial", "lead")).toBe("You requested this session.");
    expect(stepText({ what: "confirmed" }, "trial", "lead")).toBe("We confirmed it.");
    expect(stepText({ what: "cancelled" }, "trial", "lead")).toBe("It was cancelled.");
    expect(stepText({ what: "lapsed", at }, "trial", "lead")).not.toContain("paid");
  });

  it("say until when cancelling is free, and what it will do (#100)", () => {
    const start = new Date(2027, 0, 8, 10, 0);
    const hours = (n: number): Date => new Date(start.getTime() - n * 3_600_000);
    const asked = (n: number) => conditionsText(start.toISOString(), hours(n).getTime());
    // Free at exactly 48 hours, as the service has it.
    for (const n of [100, 48]) {
      expect(asked(n)).toMatch(/^Cancelling is free until Wed.*6 Jan 2027, 10:00 \(48 hours/);
      expect(asked(n)).toContain("After that a confirmed and paid session is binding");
    }
    expect(asked(47.99)).toMatch(/less than 48 hours ahead: once .* paid it is binding/);

    const booked: Booking = {
      ...{ id: "a", kind: "play", size: "small", state: "booked" },
      ...{ start: start.toISOString(), end: start.toISOString() },
      freeUntil: hours(48).toISOString(),
    };
    const [early, close] = [hours(60).getTime(), hours(10).getTime()];
    expect(cancelText(booked, early)).toMatch(/^Cancelling is free until Wed.*10:00\.$/);
    expect(outcomeText(booked)).toBe("what was paid comes back as credit");
    const late = { ...booked, late: true };
    expect(cancelText(late, close)).toContain("nothing comes back");
    expect(outcomeText(late)).toBe("nothing comes back");
    const requested: Booking = { ...booked, state: "requested" };
    expect(cancelText(requested, close)).toContain("binding once it is confirmed and paid");
    expect(outcomeText(requested)).toBe("free of charge");
    // Paid, with a new time that waits.
    expect(outcomeText({ ...requested, paid: true })).toBe(
      "anything already paid comes back as credit",
    );
    expect([booked, requested, { ...requested, paid: true }].map(isPaid)).toEqual([
      ...[true, false, true],
    ]);
    const moved = { what: "moved", by: "us", start: booked.start, freeUntil: booked.freeUntil };
    expect(stepText(moved as Step, "play", "lead")).toMatch(
      /^We moved it to Fri.*10:00\. Cancelling is free until Wed.*10:00\.$/,
    );
    // From before there was the rule.
    const { freeUntil, ...old } = booked;
    expect(freeUntil).toBeDefined();
    expect(cancelText(old, close)).toBe("Cancelling is free until the start.");
    expect(cancelText({ ...old, kind: "trial" }, close)).toBe("");
    expect(cancelText({ ...late, state: "cancelled" }, close)).toBe("");
    expect(stepText({ what: "cancelled", by: "lead", late: 48 }, "play", "lead")).toMatch(
      /^You cancelled it less than 48 hours before the start\. What was paid does not come back/,
    );
  });

  it("has words for every refusal", () => {
    for (const reason of ["late", "too-late"]) {
      expect(problemText(reason)).not.toBe(problemText("something-new"));
    }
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
