import { describe, expect, it } from "vitest";
import type { Booking, Step } from "../../admin/src/account/api";
import { cancelDetails, cancelText, cancelWays, refundText } from "../../admin/src/account/words";
import { askedWords, nextText, problemWords, stepWords } from "../src/words";

const base: Booking = {
  id: "b1",
  kind: "play",
  size: "small",
  start: "2027-01-05T13:00:00.000Z",
  end: "2027-01-05T17:00:00.000Z",
  state: "requested",
  due: 99,
};
/** An amount, a currency, a shop, or words that ask to buy (D16). */
const MONEY = /\b99\b|EUR|€|price|checkout|\bbuy\b|\bpay\b|invoice|website/i;

describe("what the app says about a booking with money still to come", () => {
  const states = "requested awaiting-payment booked declined cancelled lapsed over".split(" ");
  it.each(states as Booking["state"][])("names no amount and no way to pay: %s", (state) => {
    expect(nextText({ ...base, state })).not.toMatch(MONEY);
    expect(nextText({ ...base, state, adminKey: "k" })).not.toMatch(MONEY);
    expect(nextText({ ...base, state, adminKey: "k", early: true })).not.toMatch(MONEY);
    expect(nextText({ ...base, state, payBy: base.start })).not.toMatch(MONEY);
    expect(askedWords({ ...base, state })).not.toMatch(MONEY);
  });

  const steps: Step["what"][] = ["requested", "moved", "confirmed", "paid", "declined", "lapsed"];
  it.each(steps)("nor in its history: %s", (what) => {
    for (const due of [undefined, 99]) {
      for (const credit of [false, true]) {
        const step = { what, credit, by: "us", ...(due ? { due } : {}) } as Step;
        expect(stepWords({ ...step, start: base.start }, "play")).not.toMatch(MONEY);
      }
    }
  });

  it("nor when a booking is cancelled, whatever comes back (#115)", () => {
    const now = Date.parse(base.start) - 300 * 3_600_000;
    const cancelTimes = {
      full: "2026-12-28T22:59:59.000Z",
      money: "2027-01-03T13:00:00.000Z",
      credit: "2027-01-04T13:00:00.000Z",
    };
    const refund = { cents: 9900, percent: 80, by: "2027-02-01" };
    const said = (["full", "part", "credit", "none"] as const).flatMap((step) => {
      const money = step === "full" ? 100 : 80;
      const back = {
        step,
        ...(step === "full" || step === "part" ? { cents: 9900, percent: money } : {}),
      };
      const booking: Booking = { ...base, state: "booked", paid: true, cancelTimes, back };
      if (step === "none") booking.late = true;
      return [
        ...cancelWays(booking, false).flatMap(({ label, outcome }) => [label, outcome]),
        ...[cancelText(booking, now), ...cancelDetails(booking, now)],
        refundText({ ...booking, refund }, false),
        refundText({ ...booking, refund: { ...refund, sent: base.start } }, false),
        refundText({ ...booking, exchange: 9900 }, false),
        stepWords({ what: "cancelled", by: "lead", money }, "play"),
        stepWords({ what: "exchanged", money }, "play"),
      ];
    });
    for (const cents of [undefined, 9900]) {
      const back = { step: "full" as const, ...(cents ? { cents, percent: 100 } : {}) };
      const waits: Booking = { ...base, state: "requested", paid: true, cancelTimes, back };
      said.push(cancelText(waits, now), ...cancelDetails(waits, now));
      const until = { ...waits, back: { ...back, until: cancelTimes.full } };
      said.push(cancelText(until, now), ...cancelDetails(until, now));
    }
    for (const text of said) expect(text).not.toMatch(MONEY);
    expect(said.join("\n")).toContain("80%");
    expect(cancelText({ ...base, cancelTimes }, now)).not.toMatch(MONEY);
    for (const text of cancelDetails({ ...base, cancelTimes }, now)) {
      expect(text).not.toMatch(MONEY);
    }
  });

  it("says what an automatic confirmation did, and by when it has to be released", () => {
    expect(askedWords({ ...base, state: "requested" })).toContain("We mail you when");
    expect(askedWords({ ...base, state: "booked" })).toContain("is confirmed");
    expect(askedWords({ ...base, state: "awaiting-payment" })).toContain("as soon as");
    const payBy = new Date(2027, 0, 2, 14, 5).toISOString();
    const waits: Booking = { ...base, state: "awaiting-payment" };
    expect(nextText({ ...waits, payBy })).toMatch(/2 Jan 2027, 14:05\.$/);
    expect(nextText(waits)).toContain("by its start");
    expect(nextText({ ...base, state: "lapsed", payBy })).toMatch(/open on .*2 Jan 2027, 14:05\.$/);
    const steps: Step[] = [
      { what: "confirmed", at: base.start, due: 99, auto: true },
      { what: "lapsed", at: base.start, unpaid: true },
    ];
    for (const step of steps) expect(stepWords(step, "play")).not.toMatch(MONEY);
    expect(stepWords(steps[0]!, "play")).toContain("confirmed automatically");
  });

  it("says that it is not paid, not that the link is out", () => {
    const text = stepWords({ what: "confirmed", at: base.start, due: 99 }, "play");
    expect(text).toContain("not paid yet");
    expect(text).not.toContain("released");
  });

  it("sends nobody whose app is too old to a page to reload", () => {
    expect(problemWords("old-page")).toContain("Update");
    expect(problemWords("late")).toContain("too close");
  });
});
