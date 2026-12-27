import { describe, expect, it } from "vitest";
import type { Bill } from "../src/operator/api";
import {
  billOf,
  cents,
  factsOf,
  methodName,
  modeText,
  monthCells,
  shortFacts,
  stateName,
  warningsOf,
} from "../src/operator/stripe";
import { cancelText, cancelWays, isPaid, nextText, stepText, testText } from "../src/account/words";
import type { Booking } from "../src/account/api";

const bill = (more: Partial<Bill>): Bill => ({
  ...{ id: "a", booking: "b", state: "open", cents: 19900, due: "2027-01-09T09:00:00Z" },
  ...{ number: "TEST-0001", issued: "2027-01-04T09:00:00Z", ...more },
});
const paid = (more: Partial<Bill> = {}): Bill =>
  bill({
    ...{ state: "paid", paid: "2027-01-05T09:00:00Z", method: "card", fee: 324, left: 19576 },
    ...{ came: "paid", ...more },
  });

describe("what the panel says of Stripe", () => {
  it("names amounts, methods and states", () => {
    expect(cents(123456)).toBe("1,234.56 EUR");
    expect(cents(-324)).toBe("-3.24 EUR");
    expect(["card", "customer_balance", "us_bank_account"].map(methodName)).toEqual([
      ...["Card", "Bank transfer", "Us bank account"],
    ]);
    expect(stateName(bill({ state: "overdue" }))).toBe("Overdue");
    expect(stateName(paid())).toBe("Paid");
    expect(stateName(paid({ refunded: 100 }))).toBe("Partly refunded");
    expect(stateName(paid({ refunded: 19900 }))).toBe("Refunded");
    expect(stateName(paid({ dispute: "needs_response" }))).toBe("Paid, disputed");
    expect(stateName(paid({ dispute: "won" }))).toBe("Paid");
  });

  it("says whether the money is real, and which key or answer does not fit", () => {
    expect(modeText("test")).toBe("Test mode: no real money");
    expect(modeText("live")).toBe("Live: real money");
    const said = (problem: string) => warningsOf(bill({ problem }))[0];
    expect(said("not-a-live-key")).toContain("not one of Stripe's live mode");
    expect(said("test-mode")).toContain("payments are live here");
    expect(said("live-mode")).toContain("not switched on here");
  });

  it("says fee and rest, or that they are not known", () => {
    expect(shortFacts(paid())[1]).toBe("Fee 3.24 EUR, left 195.76 EUR");
    const facts = Object.fromEntries(factsOf(paid()));
    expect(facts).toMatchObject({ "Paid by": "Card", Left: "195.76 EUR" });
    const early = bill({ state: "paid", paid: "2027-01-05T09:00:00Z" });
    expect(shortFacts(early)[1]).toBe("Fee not known yet");
    expect(Object.fromEntries(factsOf(early))["Stripe's fee"]).toBe("Not known yet");
    expect(factsOf(bill({})).map(([name]) => name)).toEqual(["Amount", "State", "Issued", "Due"]);
  });

  it("warns of what needs somebody, and is quiet otherwise", () => {
    expect(warningsOf(paid())).toEqual([]);
    expect(warningsOf(bill({}))).toEqual([]);
    expect(warningsOf(paid({ came: "refund" }))[0]).toMatch(/pay it back in Stripe/);
    expect(warningsOf(paid({ came: "refund", refunded: 19900 }))).toEqual([]);
    expect(warningsOf(bill({ state: "making", problem: "no-answer" }))[0]).toBe(
      "Stripe did not answer. It is tried again by itself.",
    );
    expect(warningsOf(bill({ state: "making", problem: "some_code" }))[0]).toMatch(/some_code/);
    expect(warningsOf(paid({ otherDay: true }))[0]).toMatch(/another day/);
    const back = paid({ refunded: 19900, stillBooked: true });
    expect(warningsOf(back)).toEqual([expect.stringMatching(/still booked.*Credits/)]);
  });

  it("warns of money that went back beside a credit", () => {
    expect(warningsOf(paid({ refunded: 19900, twice: true }))).toEqual([
      expect.stringMatching(/as a credit too.*Credits/),
    ]);
  });

  it("takes the bill that counts", () => {
    const bills = [bill({ id: "new", state: "void" }), bill({ id: "old" }), bill({ id: "x", booking: "c" })]; // prettier-ignore
    expect(billOf(bills, "b")!.id).toBe("old");
    expect(billOf(bills.slice(0, 1), "b")!.id).toBe("new");
    expect(billOf(bills, "none")).toBeUndefined();
  });

  it("sums up a month", () => {
    const sums = { n: 2, cents: 39800 };
    const month = { month: "2027-01", issued: sums, open: sums, paid: sums, back: 0, fee: 324, left: 19576, unknown: 1 }; // prettier-ignore
    expect(monthCells(month)).toEqual([
      ...["January 2027", "398.00 EUR (2)", "398.00 EUR (2)", "398.00 EUR (2)", "0.00 EUR"],
      ...["3.24 EUR, 1 not known yet", "195.76 EUR"],
    ]);
  });
});

describe("what the team lead reads", () => {
  const booking = { state: "awaiting-payment", kind: "play", due: 199 } as Booking;

  it("promises nothing for what was paid in the test phase", () => {
    const start = "2027-02-01T09:00:00Z";
    const tried = { ...booking, start, state: "booked", test: true } as Booking;
    expect(isPaid(tried)).toBe(false);
    expect(isPaid({ ...tried, test: false })).toBe(true);
    expect(cancelWays(tried, true)).toEqual([
      { told: "back", label: "Cancel booking", outcome: "free of charge" },
    ]);
    expect(cancelText(tried, 0)).toBe("Cancelling is free until the start.");
    expect(testText(tried)).toMatch(/still play it as booked.*new time has to be paid/);
    expect(testText({ ...tried, state: "cancelled" })).toMatch(/does not count as a payment/);
    expect(testText(booking)).toBe("");
    expect(stepText({ what: "paid", test: true }, "play", "lead")).toMatch(/our test phase/);
    expect(stepText({ what: "paid" }, "play", "lead")).not.toMatch(/test/);
  });

  it("names Stripe only where payments are Stripe's", () => {
    expect(nextText(booking, false)).toMatch(/Payment details follow from the organiser/);
    expect(nextText(booking, true)).not.toMatch(/Stripe|organiser/);
    expect(nextText(booking, false, true)).toMatch(/invoice is being made/);
    // An invoice of our own from before Stripe was switched on.
    const old = nextText({ ...booking, byHand: true }, false, true);
    expect(old).toMatch(/Payment details follow from the organiser/);
    expect(old).not.toMatch(/Stripe|being made/);
    expect(nextText({ ...booking, payPage: "https://x.test" }, false, true)).toMatch(
      /page of Stripe/,
    );
  });
});
