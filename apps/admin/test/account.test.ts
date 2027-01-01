import { ACCOUNT_CALLS, REFUSED_AGAIN_MS, noCredits } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { AccountApi, type Booking, type Step } from "../src/account/api";
import { OperatorApi } from "../src/operator/api";
import { dropProof, keepMissingProof, keepProof, knownProofs } from "../src/account/known";
import {
  PRODUCT_NAMES,
  bookingName,
  bookingOf,
  cancelDetails,
  cancelText,
  cancelWays,
  conditionsText,
  controlsText,
  dayRange,
  dayValue,
  isFixed,
  isPaid,
  mailOf,
  askedText,
  isOpen,
  isRunning,
  nextText,
  oldConditionsText,
  problemText,
  refundText,
  requestText,
  spareCredits,
  stateName,
  stepText,
  stepTime,
  timeOfDay,
  timeRange,
  totalOf,
} from "../src/account/words";
import { bestSoFar, resultRows, resultShort, timeWords } from "../src/account/results";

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

/** The function on AWS: more than two calls at once are refused before it sees them. */
function limited(others = 0) {
  const seen = { running: others, most: 0, refused: 0, done: 0 };
  const refusal = {
    Reason: "ReservedFunctionConcurrentInvocationLimitExceeded",
    message: "Rate Exceeded.",
  };
  const request = (async () => {
    if (seen.running >= 2) {
      seen.refused++;
      return new Response(JSON.stringify(refusal), { status: 429 });
    }
    seen.most = Math.max(seen.most, ++seen.running);
    await new Promise((done) => setTimeout(done, 5));
    seen.running--;
    seen.done++;
    return new Response(JSON.stringify({ bookings: [], invoices: [], templates: [] }));
  }) as typeof fetch;
  return { seen, request };
}

describe("a service that takes two calls at once", () => {
  it("gets no more from a page, which still has all its answers", async () => {
    const { seen, request } = limited();
    const api = new OperatorApi(BASE, () => "abc", request);
    // What the operator panel asks for when it opens.
    const { opening, bookings, stripe, settings, invoices, templates } = {
      opening: api.opening(),
      bookings: api.bookings(),
      stripe: api.stripe(),
      settings: api.settings(),
      invoices: api.invoices(),
      templates: api.templates(),
    };
    await Promise.all([opening, bookings, stripe, settings, invoices, templates]);
    expect(seen).toEqual({ running: 0, most: ACCOUNT_CALLS, refused: 0, done: 6 });
  });

  it("is asked again when others have taken its places, also to do something", async () => {
    const { seen, request } = limited(2);
    const slept: number[] = [];
    const api = new OperatorApi(
      BASE,
      () => "abc",
      request,
      async (ms) => {
        slept.push(ms);
        if (slept.length === 3) seen.running = 0;
      },
    );
    await api.makeTest();
    expect(seen).toMatchObject({ refused: 3, done: 1 });
    expect(slept.every((ms, i) => ms <= REFUSED_AGAIN_MS[i]!)).toBe(true);
  });

  it("is not asked for ever, and the page says that it is busy", async () => {
    const { seen, request } = limited(2);
    const api = new AccountApi(
      BASE,
      () => "abc",
      request,
      async () => {},
    );
    await expect(api.account()).rejects.toMatchObject({ reason: "busy" });
    expect(seen.refused).toBe(REFUSED_AGAIN_MS.length + 1);
    // The next call has its turn all the same.
    seen.running = 0;
    await expect(api.account()).resolves.toBeDefined();
  });

  it("is not asked again after its own word", async () => {
    const out = api(429, { error: "too-many" });
    await expect(out.client.sendCode("lead@example.test")).rejects.toMatchObject({
      reason: "too-many",
    });
    expect(out.asked).toHaveLength(1);
  });

  it("does not pass for an answer that was cut off", async () => {
    const cut = (async () => new Response('{"bookings": [')) as typeof fetch;
    const api = new AccountApi(BASE, () => "abc", cut);
    await expect(api.account()).rejects.toMatchObject({ reason: "offline" });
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
    const early = { ...booked, adminKey: "x", early: true as const };
    expect(stateName(early)).toBe("Open for joining");
    expect([
      isOpen(early),
      isRunning(early),
      isOpen({ ...booked, adminKey: undefined } as object),
    ]).toEqual([true, false, false]);
    const at = timeOfDay(booked.start);
    expect(nextText(early, true)).toBe(
      `You and your players can join now. The run can start at ${at}.`,
    );
    expect(nextText({ ...booking, kind: "trial", state: "lapsed" }, true)).not.toContain("paid");
  });

  it("say at once what an automatic confirmation did", () => {
    const [start, end] = ["2027-01-05T13:00:00Z", "2027-01-05T17:00:00Z"];
    const booking = { id: "a", kind: "play" as const, start, end };
    const waits = { ...booking, state: "requested" as const };
    expect(askedText(waits, false)).toBe("Requested. We mail you when it is confirmed.");
    expect(askedText(waits, true)).toBe("New time requested. We mail you when it is confirmed.");
    const trial = { ...booking, kind: "trial" as const, state: "booked" as const };
    expect(askedText(trial, false)).toBe(
      "Confirmed. We mailed you two links: one for your players, and your own.",
    );
    expect(askedText({ ...booking, state: "booked" }, false)).toContain("Nothing is left to pay.");
    expect(askedText(trial, true)).toContain("The new time is confirmed.");
    const payBy = new Date(2027, 0, 2, 14, 5).toISOString();
    const due = { ...booking, state: "awaiting-payment" as const, due: 99, payBy };
    expect(askedText(due, false)).toBe("Confirmed. 99 EUR are to be paid; we mail you how.");
    expect(nextText(due, false, true)).toMatch(/not paid by Sat.*2 Jan 2027, 14:05\.$/);
    expect(nextText({ ...due, state: "lapsed" }, false)).toMatch(/not paid by Sat.*14:05\.$/);
    const auto = { what: "confirmed", at: start, auto: true } as const;
    expect(stepText(auto, "trial", "lead")).toBe(
      "It was confirmed automatically and the link was released.",
    );
    expect(stepText({ ...auto, due: 99 }, "play", "operator")).toBe(
      "It was confirmed automatically. 99 EUR left to pay.",
    );
    expect(
      stepText({ what: "lapsed", at: start, unpaid: true, credit: true }, "play", "lead"),
    ).toBe("It lapsed: not paid in time. What was paid is back as credit.");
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

  it("say what holds for a booking from before 2026-12-26 (#100)", () => {
    const start = new Date(2027, 0, 8, 10, 0);
    const hours = (n: number): Date => new Date(start.getTime() - n * 3_600_000);
    const asked = (n: number) => oldConditionsText(start.toISOString(), hours(n).getTime(), 48);
    const outcomes = (b: Booking) =>
      cancelWays(b, true).map(({ told, outcome }) => [told, outcome]);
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
    expect(outcomes(booked)).toEqual([["back", "what was paid comes back as credit"]]);
    const late = { ...booked, late: true };
    expect(cancelText(late, close)).toContain("nothing comes back");
    expect(outcomes(late)).toEqual([["none", "nothing comes back"]]);
    const requested: Booking = { ...booked, state: "requested" };
    expect(cancelText(requested, close)).toContain("binding once it is confirmed and paid");
    expect(outcomes(requested)).toEqual([["back", "free of charge"]]);
    // Paid, with a new time that waits.
    expect(outcomes({ ...requested, paid: true })).toEqual([
      ["back", "anything already paid comes back as credit"],
    ]);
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

  describe("on the conditions of today (#115)", () => {
    const start = new Date(2027, 0, 30, 10, 0);
    const before = (hours: number): number => start.getTime() - hours * 3_600_000;
    const iso = (time: number): string => new Date(time).toISOString();
    const booked = (more: Partial<Booking>): Booking => ({
      ...{ id: "a", kind: "play", size: "small", state: "booked", paid: true },
      ...{ start: iso(start.getTime()), end: iso(start.getTime()), freeUntil: iso(before(24)) },
      cancelTimes: { full: iso(before(200)), money: iso(before(48)), credit: iso(before(24)) },
      ...more,
    });
    const full = booked({ back: { step: "full", cents: 9900, percent: 100 } });
    const part = booked({ back: { step: "part", cents: 7920, percent: 80 } });
    const credit = booked({ back: { step: "credit" } });
    const none = booked({ back: { step: "none" }, late: true });

    it("offer money or credit where there is the choice, and say what comes back", () => {
      expect(cancelWays(full, true)).toEqual([
        {
          ...{ told: "money", label: "Cancel for the money" },
          outcome: "all of what you paid (99.00 EUR) comes back as money within 14 days",
        },
        {
          ...{ told: "back", label: "Cancel for a credit" },
          outcome: "all of it comes back as credit, no money",
        },
      ]);
      expect(cancelWays(part, true)[0]).toEqual({
        ...{ told: "part", label: "Cancel for 80% as money" },
        outcome: "80% of what you paid (79.20 EUR) comes back as money within 14 days",
      });
      const told = [part, credit, none].map((b) => cancelWays(b, true).map((way) => way.told));
      expect(told).toEqual([["part", "back"], ["back"], ["none"]]);
      const mixed = booked({ back: { ...part.back!, credit: true } });
      expect(cancelWays(mixed, true)[0]!.outcome).toMatch(
        /^80% of what you paid with money .*, and what was paid by credit as credit$/,
      );
    });

    it("say the step that applies, and the later ones only on request", () => {
      expect(cancelText(full, before(300))).toMatch(
        /^What you get back if you cancel until .*: everything you paid, as money or as credit\.$/,
      );
      const later = cancelDetails(full, before(300));
      expect(later[0]).toMatch(/^Until .*: 80% of what you paid as money, or 100% as credit\.$/);
      expect(later[1]).toMatch(/^Until .*: 100% as credit, no money\.$/);
      expect(later[2]).toBe("After that: nothing.");
      expect(later.at(-1)).toContain("You may show that our loss was lower");
      expect(cancelText(part, before(48))).toContain("80%");
      expect(cancelText(credit, before(47))).toContain("100% as credit, no money");
      expect(cancelText(none, before(23))).toContain("nothing comes back");
      expect(cancelDetails(none, before(23))).toEqual([]);
      const unpaid = booked({ state: "requested", paid: false });
      expect(cancelText(unpaid, before(1))).toContain("at no cost before the start");
      const byCredit = booked({ back: { step: "full", credit: true } });
      expect(cancelText(byCredit, before(300))).toContain("everything, as credit");
    });

    it("say what counts until we confirm a new time, whatever is near", () => {
      const waiting = { state: "requested" as const, cancelTimes: none.cancelTimes! };
      const all = booked({
        ...waiting,
        back: { step: "full", cents: 9900, percent: 100, until: iso(before(0.5)) },
      });
      expect(cancelText(all, before(1))).toMatch(
        /^Until we have confirmed the new time, .* cancel: until .*: everything you paid, as money/,
      );
      const some = booked({ ...waiting, back: part.back! });
      expect(cancelText(some, before(1))).toContain("80% of what you paid as money, or 100% as");
      const details = cancelDetails(all, before(1));
      expect(details[0]).toBe("After that: 80% of what you paid as money, or 100% as credit.");
      // How near the start is counts only once we have confirmed it, and that is said first.
      const nothing = details.findIndex((line) => line.includes("Nothing comes back any more"));
      const once = details.findIndex((line) => line.startsWith("Once we have confirmed it"));
      expect(once).toBeGreaterThan(0);
      expect(nothing).toBe(once + 1);
      const byCredit = booked({ ...waiting, back: { step: "part", credit: true } });
      expect(cancelText(byCredit, before(1))).toContain("everything, as credit");
      // Confirmed, and a part of it is still to be paid.
      const partly = booked({ ...waiting, state: "awaiting-payment", back: byCredit.back! });
      expect(cancelText(partly, before(1))).toMatch(/^Until all of it is paid, /);
    });

    it("let the time be changed until 48 hours before the start", () => {
      expect(isFixed(full, before(48))).toBe(false);
      expect(isFixed(full, before(47.99))).toBe(true);
      expect(isFixed({ ...full, state: "requested" }, before(1))).toBe(false);
    });

    it("come to this for the start that is asked for", () => {
      const asked = (hours: number) => conditionsText(iso(start.getTime()), before(hours));
      expect(asked(48)).toMatch(
        /^For this start: money or credit until Thu.*only credit until Fri/,
      );
      expect(asked(47.99)).toMatch(/less than 48 hours ahead.*as credit.*never as money/);
      expect(asked(24)).toMatch(/less than 48 hours ahead/);
      expect(asked(23.99)).toMatch(/less than 24 hours ahead.*nothing comes back/);
    });

    it("say what became of the money", () => {
      const refund = { cents: 7920, percent: 80, by: "2027-02-01" };
      const gone = booked({ state: "cancelled", refund });
      expect(refundText(gone, true)).toBe("79.20 EUR goes back the way you paid, by 1 Feb 2027.");
      const sent = "2027-01-20T12:00:00Z";
      expect(refundText({ ...gone, refund: { ...refund, sent } }, true)).toContain(
        "went back the way you paid, on 20 Jan 2027",
      );
      expect(refundText(booked({ state: "declined", exchange: 9900 }), true)).toContain(
        "you can have 99.00 EUR instead",
      );
      expect(refundText(full, true)).toBe("");
      const said = (step: object) => stepText(step as Step, "play", "lead");
      expect(said({ what: "cancelled", by: "lead", money: 80, credit: true })).toBe(
        "You cancelled it. 80% of what was paid with money goes back, what was paid by credit is back as credit.",
      );
      expect(said({ what: "exchanged", money: 100 })).toContain("took the money instead");
      expect(
        said({ what: "moved", by: "us", start: full.start, money: 100, freeUntil: full.start }),
      ).toContain("You can cancel for everything back until");
    });
  });

  it("has words for every refusal", () => {
    for (const reason of ["late", "too-late", "credit-used"]) {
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

  it("of the controls says when they open, also before it is paid or confirmed", () => {
    const said = (state: string, kind = "play") =>
      controlsText({ ...times, state, kind } as Booking);
    for (const state of ["booked", "awaiting-payment", "requested"]) {
      expect(said(state)).toContain(timeRange(times));
      expect(said(state)).toContain("The controls open 10 minutes before the start");
    }
    expect(said("booked")).not.toMatch(/paid|confirmed/);
    expect(said("awaiting-payment")).toContain("not paid yet");
    expect(said("requested")).toContain("once it is confirmed and paid");
    expect(said("requested", "trial")).not.toContain("paid");
    for (const state of ["cancelled", "declined", "lapsed", "over"]) {
      expect(said(state)).toBeUndefined();
    }
  });

  it("finds the booking it belongs to", () => {
    const bookings = [{ id: "a" }, { id: "b", link }] as Parameters<typeof bookingOf>[0];
    expect(bookingOf(bookings, "ABCD2345")?.id).toBe("b");
    expect(bookingOf(bookings, "ZZZZ2345")).toBeUndefined();
  });
});

describe("how far the team got", () => {
  const result = { floor: 7, won: false, minutes: 125, players: 8, bosses: 2, secrets: 4 };

  it("is said in figures of the team, without those that nobody has counted", () => {
    expect(resultRows({ ...result, quests: 1 })).toEqual([
      ["Won", "Not this time"],
      ["Deepest floor", "Floor 7 of 9"],
      ["Bosses beaten", "2 of 4"],
      ["Quests done", "1"],
      ["Secrets found", "4 of 9"],
      ["Time played", "2 h 5 min"],
      ["Players at the same time", "8"],
    ]);
    const below = resultRows({ ...result, floor: 13, won: true, bosses: 4, allHands: 0 });
    expect(below).toContainEqual(["Deepest floor", "The Casting Hall"]);
    expect(below).toContainEqual(["Bosses beaten", "4 of 4"]);
    expect(below).toContainEqual(["All four bosses at once", "Not this time"]);
    const foundry = resultRows({ ...result, floor: 11, won: true, bosses: 4 });
    expect(foundry).toContainEqual(["Deepest floor", "Floor 11, the Old Foundry"]);
    expect(foundry.map(([name]) => name)).not.toContain("All four bosses at once");
    const old = resultRows({ floor: 10, won: true, minutes: 0, players: 2 });
    expect(old.map(([name]) => name)).not.toContain("Bosses beaten");
    expect(old).toContainEqual(["Deepest floor", "The Last Hall"]);
    expect([0, 1, 60].map(timeWords)).toEqual(["Less than a minute", "1 min", "1 h"]);
  });

  it("is in the line of a session, and none is not zero", () => {
    expect(resultShort({ result })).toBe("Floor 7");
    expect(resultShort({ result: { ...result, won: true } })).toBe("Won");
    expect(resultShort({ result: { ...result, won: true, floor: 13 } })).toBe("Won");
    expect(resultShort({ result: null })).toBe("No result");
    // Did not take place, or the service is older than the page.
    expect(resultShort({})).toBe("");
  });

  it("has a best once there are two, each figure by itself", () => {
    expect(bestSoFar([{ result }, { result: null }, {}])).toBeUndefined();
    const other = { floor: 9, won: true, minutes: 1, players: 2, bosses: 1 };
    expect(bestSoFar([{ result }, { result: null }, { result: other }])!.rows).toEqual([
      ["Sessions won", "1 of 2"],
      ["Deepest floor", "Floor 9 of 9"],
      ["Bosses beaten", "2 of 4"],
      ["Secrets found", "4 of 9"],
    ]);
    const hall = { ...other, floor: 13, bosses: 4, allHands: 1 };
    const deepest = bestSoFar([{ result }, { result: { ...hall, allHands: 0 } }, { result: hall }]);
    expect(deepest!.rows).toEqual([
      ["Sessions won", "2 of 3"],
      ["Deepest floor", "The Casting Hall"],
      ["Bosses beaten", "4 of 4"],
      ["All four bosses at once", "Beaten"],
      ["Secrets found", "4 of 9"],
    ]);
  });
});
