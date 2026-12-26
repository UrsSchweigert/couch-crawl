import { describe, expect, it } from "vitest";
import type { Refund } from "../src/operator/api";
import { isOverdue, leftOf, refundLines } from "../src/operator/refunds";

const refund: Refund = {
  ...{ booking: "b", email: "lead@example.test", company: "Muster Testfirma GmbH" },
  ...{ start: "2027-02-20T09:00:00Z", cents: 7920, percent: 80 },
  ...{ since: "2027-01-19T12:00:00Z", by: "2027-02-02", number: "TEST-0001" },
};
const NOW = Date.parse("2027-01-20T12:00:00Z");
const lines = (more: Partial<Refund> = {}, now = NOW) =>
  refundLines({ ...refund, ...more }, now).join("\n");

describe("money to pay back", () => {
  it("says how much, to whom, for which invoice and until when", () => {
    const text = lines();
    for (const part of ["Muster Testfirma GmbH, lead@example.test", "by 2 Feb 2027", "80%"]) {
      expect(text).toContain(part);
    }
    expect(text).toMatch(/invoice TEST-0001 in Stripe.*enter 79\.20 EUR/);
    expect(text).not.toMatch(/Overdue|yourself|disputes/);
  });

  it("asks only for what has not gone back yet", () => {
    expect(leftOf({ ...refund, sent: 2000 })).toBe(5920);
    expect(leftOf({ ...refund, sent: 9900 })).toBe(0);
    expect(lines({ sent: 2000 })).toMatch(/20\.00 EUR of 79\.20 EUR .*\n.*enter 59\.20 EUR/);
  });

  it("is overdue once its last day in Germany is over", () => {
    expect(isOverdue(refund, Date.parse("2027-02-02T22:59:59Z"))).toBe(false);
    expect(isOverdue(refund, Date.parse("2027-02-02T23:00:00Z"))).toBe(true);
    expect(lines({}, Date.parse("2027-02-03T12:00:00Z"))).toContain("Overdue");
  });

  it("is sent by hand where it was not paid through Stripe, and waits for a dispute", () => {
    expect(lines({ byHand: true })).toMatch(/send 79\.20 EUR yourself.*mark it as sent/);
    expect(lines({ disputed: true })).toContain("Send nothing before that is decided");
  });
});
