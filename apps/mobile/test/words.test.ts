import { describe, expect, it } from "vitest";
import type { Booking, Step } from "../../admin/src/account/api";
import { nextText, problemWords, stepWords } from "../src/words";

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
