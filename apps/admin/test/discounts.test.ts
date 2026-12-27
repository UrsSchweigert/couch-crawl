/** The words about discounts: on the account page, in the operator's list and in the table. */
import { describe, expect, it } from "vitest";
import type { Booking } from "../src/account/api";
import {
  cancelText,
  cancelWays,
  costText,
  discountText,
  euros,
  isPaid,
  offerText,
  priceWith,
  pricesOf,
  requestText,
  totalOf,
} from "../src/account/words";
import type { Bill, OperatorBooking } from "../src/operator/api";
import { discountLine } from "../src/operator/discounts";
import { eur } from "../src/operator/figures";
import { operatorProblem } from "../src/operator/hours";
import { cardsOf } from "../src/operator/overview/summary";
import { lineOf } from "../src/operator/table";

const NOW = Date.parse("2027-01-05T12:00:00Z");
const booking = (more: Partial<Booking>): Booking => ({
  ...{ id: "b", kind: "play", size: "full", state: "requested" },
  ...{ start: "2027-01-20T10:00:00Z", end: "2027-01-20T14:00:00Z", ...more },
});
const line = (more: Partial<Booking>): string =>
  lineOf({ ...booking(more), email: "lead@example.test" } as OperatorBooking, undefined, NOW)
    .payment;

describe("amounts", () => {
  it("have cents only where there are some", () => {
    expect([199, 159.2, 0, 84.15, 336.59999999999997].map(euros)).toEqual([
      ...["199 EUR", "159.20 EUR", "0 EUR", "84.15 EUR", "336.60 EUR"],
    ]);
    expect(eur(317.99999999999994)).toBe("318 EUR");
    expect(eur(159.2)).toBe("159.20 EUR");
  });

  it("are those of the service, each product rounded for itself", () => {
    expect(pricesOf(["small", "host-kickoff"], 15)).toEqual({ small: 84.15, "host-kickoff": 42.5 });
    expect(totalOf(["small", "host-kickoff"], 15)).toBe(126.65);
    expect(totalOf(["small", "host-kickoff"])).toBe(149);
  });
});

describe("before the request", () => {
  it("names the reduced price with the normal one", () => {
    expect(offerText({ percent: 20 })).toBe(
      "You get a 20% discount on paid sessions, host included.",
    );
    expect(offerText({ percent: 20, until: "2027-01-31" })).toBe(
      "You get a 20% discount on paid sessions that you request until 31 Jan 2027, host included.",
    );
    expect(priceWith(["full"], 20)).toBe("159.20 EUR instead of 199 EUR");
    expect(priceWith(["full"])).toBe("199 EUR");
    expect(costText(["full"], 20)).toMatch(
      /^Price: 159.20 EUR instead of 199 EUR, with your 20% discount\. No VAT is charged/,
    );
    expect(costText(["full"])).toMatch(/^Price: 199 EUR\. No VAT/);
    expect(costText([], 20)).toMatch(/^Covered by your credit/);
    const choice = { kind: "play", size: "full" } as const;
    expect(requestText(choice, ["full"], 20)).toMatch(/: 159.20 EUR$/);
  });

  it("says that 100% costs nothing, and does not speak of a credit", () => {
    expect(costText([], 100)).toMatch(/^Nothing to pay: your discount covers it/);
    expect(requestText({ kind: "play", size: "full" }, [], 100)).toMatch(/: 0 EUR$/);
  });
});

describe("a booking", () => {
  const discount = { percent: 20, normal: 199, price: 159.2 };
  const free = { percent: 100, normal: 199, price: 0 };

  it("says what it costs with it, and what it would cost", () => {
    expect(discountText(booking({ discount }))).toBe(
      "20% discount: 159.20 EUR instead of 199 EUR.",
    );
    expect(discountText(booking({ discount, state: "over" }))).not.toBe("");
    expect(discountText(booking({ discount: free }))).toBe(
      "100% discount: nothing to pay instead of 199 EUR.",
    );
    expect(discountText(booking({ discount, state: "cancelled" }))).toBe("");
    expect(discountText(booking({}))).toBe("");
  });

  it("that costs nothing is not paid, and is cancelled free of charge", () => {
    const booked = booking({ state: "booked", discount: free });
    expect(isPaid(booked)).toBe(false);
    expect(isPaid(booking({ state: "booked", discount }))).toBe(true);
    expect(cancelWays(booked, true)).toMatchObject([{ told: "back", outcome: "free of charge" }]);
    expect(cancelText(booked, NOW)).toBe("Cancelling is free until the start.");
  });
});

describe("the operator", () => {
  it("reads the list", () => {
    const entry = { email: "a@example.test", percent: 20 };
    expect(discountLine(entry)).toBe("20% off, no end date");
    expect(discountLine({ ...entry, until: "2027-01-31" })).toBe("20% off, until 31 Jan 2027");
    expect(discountLine({ ...entry, until: "2027-01-31", ended: true })).toBe(
      "20% off, ended after 31 Jan 2027",
    );
    expect(discountLine({ ...entry, percent: 100 })).toBe("100% off: free of charge, no end date");
    for (const reason of ["bad-percent", "bad-until", "too-many-discounts"]) {
      expect(operatorProblem(reason)).not.toMatch(/did not work/);
    }
  });

  it("sees amounts with cents, and what costs nothing, in the table and the overview", () => {
    const free = { percent: 100, normal: 199, price: 0 };
    expect(line({ state: "awaiting-payment", due: 159.2 })).toBe("159.20 EUR open");
    expect(line({ due: 0, discount: free })).toBe("Nothing to pay");
    expect(line({ state: "booked", discount: free })).toBe("Nothing to pay");
    expect(line({ state: "cancelled", discount: free })).toBe("");
    const unpaid = [159.2, 84.15].map((due, i) => ({
      ...booking({ id: `b${i}`, state: "awaiting-payment", due }),
      email: "lead@example.test",
    }));
    const found = { bookings: unpaid, tests: [], invoices: [], bills: [] as Bill[] };
    const report = { month: "2027-01", months: {}, credits: {} };
    const [future] = cardsOf({ ...found, report } as unknown as Parameters<typeof cardsOf>[0], NOW);
    expect(future!.lines).toContain("2 awaiting payment, 243.35 EUR open");
  });
});
