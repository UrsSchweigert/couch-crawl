import { describe, expect, it } from "vitest";
import type { Invoice, OperatorBooking } from "../src/operator/api";
import { arrange, lineOf, nextOrder, partOf, type Look } from "../src/operator/table";

const NOW = Date.parse("2027-01-05T12:00:00Z");
const HOUR = 3_600_000;
const iso = (hours: number): string => new Date(NOW + hours * HOUR).toISOString();

const booking = (id: string, hours: number, more: Partial<OperatorBooking>): OperatorBooking => ({
  ...{ id, kind: "play", size: "small", state: "booked", email: `${id}@example.test` },
  ...{ start: iso(hours), end: iso(hours + 4), ...more },
});
const billing = (company: string) => ({
  ...{ company, street: "Musterweg 1", zip: "00000", city: "Musterstadt", country: "DE" },
});

const bookings = [
  booking("later", 48, { billing: billing("Zebra GmbH"), host: "session" }),
  booking("asked", 24, { state: "requested", due: 50 }),
  booking("runs", -1, { billing: billing("Alpha AG"), link: "https://x.test/?code=KRMPT" }),
  booking("old", -90, { state: "over" }),
  booking("gone", -10, { state: "cancelled", billing: billing("Beta") }),
  booking("unpaid", 30, { state: "awaiting-payment", due: 100, size: "full" }),
];
const invoice = { number: "WW-2026-0007" } as Invoice;
const look: Look = {
  now: NOW,
  order: undefined,
  search: "",
  invoiceOf: (id) => (id === "later" ? invoice : undefined),
};
const ids = (change: Partial<Look>): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(arrange(bookings, { ...look, ...change })).map(([part, list]) => [
      part,
      list.map(({ id }) => id),
    ]),
  );

describe("the table of bookings", () => {
  it("puts each booking in one part: next on top, in the archive the last on top", () => {
    expect(ids({})).toEqual({
      future: ["asked", "unpaid", "later"],
      ongoing: ["runs"],
      archived: ["gone", "old"],
    });
    expect(partOf(booking("a", 0, {}), NOW)).toBe("ongoing");
    expect(partOf(booking("a", -9, { state: "lapsed" }), NOW)).toBe("archived");
  });

  it("sorts by a column either way, with empty ones last", () => {
    const company = (down: boolean) => ids({ order: { column: "company", down } }).future;
    expect(company(false)).toEqual(["later", "asked", "unpaid"]);
    expect(company(true)).toEqual(["later", "asked", "unpaid"]);
    expect(ids({ order: { column: "contact", down: true } }).future).toEqual([
      ...["unpaid", "later", "asked"],
    ]);
    expect(ids({ order: { column: "day", down: false } }).archived).toEqual(["old", "gone"]);
  });

  it("finds every word anywhere in a line, also what is only in the details", () => {
    expect(ids({ search: "ZEBRA whole" }).future).toEqual(["later"]);
    expect(ids({ search: "0007" }).future).toEqual(["later"]);
    expect(ids({ search: "krmpt" }).ongoing).toEqual(["runs"]);
    expect(ids({ search: "musterstadt beta" }).archived).toEqual(["gone"]);
    expect(ids({ search: "zebra alpha" })).toEqual({ future: [], ongoing: [], archived: [] });
  });

  it("says what is paid and what is open", () => {
    const payment = (more: Partial<OperatorBooking>) =>
      lineOf(booking("a", 5, more), undefined, NOW).payment;
    expect(payment({ kind: "trial", state: "requested" })).toBe("Free");
    expect(payment({ state: "requested", due: 50 })).toBe("50 EUR");
    expect(payment({ state: "requested" })).toBe("Paid");
    expect(payment({ state: "cancelled" })).toBe("");
    const late = lineOf(booking("a", 5, { state: "cancelled", late: true }), undefined, NOW);
    expect(late).toMatchObject({ state: "Cancelled late", payment: "Paid, kept" });
    expect(payment({ state: "awaiting-payment", due: 100 })).toBe("100 EUR open");
    expect(payment({ state: "over" })).toBe("Paid");
    expect(payment({ state: "booked", tried: ["card"] })).toBe("Not real: test card");
    expect(payment({ state: "over", tried: ["credit", "hand"] })).toBe(
      "Not real: credit from the test time and marked as paid by hand",
    );
    expect(payment({ state: "requested", due: 50, tried: [] })).toBe("50 EUR");
    expect(payment({ state: "lapsed" })).toBe("");
  });

  it("says what has to go back, and that it did", () => {
    const refund = { cents: 7920, percent: 80, by: "2027-02-01" };
    const said = (more: object) =>
      lineOf(
        booking("x", 90, { state: "cancelled", refund: { ...refund, ...more } }),
        undefined,
        NOW,
      );
    expect(said({})).toMatchObject({ state: "Cancelled", payment: "79.20 EUR to pay back" });
    expect(said({ sent: iso(0) }).payment).toBe("79.20 EUR paid back");
  });

  it("turns the order round, and back to the usual one", () => {
    const up = nextOrder(undefined, "state");
    expect(up).toEqual({ column: "state", down: false });
    expect(nextOrder(up, "host")).toEqual({ column: "host", down: false });
    const down = nextOrder(up, "state");
    expect(down).toEqual({ column: "state", down: true });
    expect(nextOrder(down, "state")).toBeUndefined();
  });
});
