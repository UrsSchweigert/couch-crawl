import { describe, expect, it } from "vitest";
import { asideTitle, creditLine, refundLine, sessionLines, triedOf } from "../src/operator/aside";
import type { OperatorBooking } from "../src/operator/api";

const booking = (more: Partial<OperatorBooking>) =>
  ({ id: "a", start: "2027-02-01T09:00:00Z", state: "booked", ...more }) as OperatorBooking;

describe("what the test mode left behind", () => {
  it("lists the sessions to come that nobody has really paid for", () => {
    const later = booking({ id: "later", tried: ["card"] });
    const sooner = booking({ id: "sooner", tried: [], state: "requested", start: "2027-01-09" });
    const others = [
      booking({ id: "real" }),
      booking({ id: "over", tried: ["card"], state: "over" }),
      booking({ id: "gone", tried: ["card"], state: "cancelled" }),
    ];
    expect(triedOf([later, ...others, sooner]).map(({ id }) => id)).toEqual(["sooner", "later"]);
  });

  it("says how each was paid, and what can be done", () => {
    expect(sessionLines(booking({ tried: ["card"] }))).toEqual([
      "Not really paid: test card.",
      expect.stringMatching(/stays confirmed.*Cancel it.*nothing comes back/),
    ]);
    expect(sessionLines(booking({ tried: ["hand"] })).at(-1)).toMatch(/If real money did come/);
    expect(sessionLines(booking({ state: "requested", tried: [] }))).toEqual([
      "It waits for you. Once you confirm it, a real invoice goes out.",
    ]);
    expect(sessionLines(booking({ state: "awaiting-payment", tried: ["card"] }))).toEqual([
      "What was paid for it does not count: test card.",
      "A real invoice is out for it, and it is not paid yet.",
    ]);
  });

  it("asks nobody to send money, but for what was marked by hand", () => {
    const due = { email: "a@example.test", cents: 19900 };
    expect(refundLine(due)).toMatch(/199\.00 EUR\. Nothing is to be sent/);
    expect(refundLine({ ...due, hand: true })).toMatch(/Only if real money came/);
  });

  it("names gifts, and sums up in one line", () => {
    const credit = { email: "a@example.test", product: "full", n: 3, gifts: 2 } as const;
    expect(creditLine(credit)).toMatch(/3 × Session.*, 2 of them given by you\.$/);
    expect(creditLine({ ...credit, gifts: 3 })).toMatch(/, given by you\.$/);
    expect(creditLine({ ...credit, gifts: 0 })).not.toContain("given");
    expect(asideTitle(1, 3, 0)).toBe("From the test time, not real money: 1 session, 3 credits");
    expect(asideTitle(0, 0, 0)).toBe("");
  });
});
