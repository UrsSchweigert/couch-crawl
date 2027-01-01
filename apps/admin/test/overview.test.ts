import { DEFAULT_REPORT_SETTINGS, type Report } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import type { Bill, Invoice, OperatorBooking, Refund, ServerNow } from "../src/operator/api";
import {
  ageText,
  cardsOf,
  nextOf,
  runningOf,
  serverText,
  untilText,
  type Found,
} from "../src/operator/overview/summary";

const NOW = Date.parse("2027-01-05T12:00:00Z");
const HOUR = 3_600_000;
const iso = (hours: number): string => new Date(NOW + hours * HOUR).toISOString();

const booking = (
  id: string,
  hours: number,
  more: Partial<OperatorBooking> = {},
): OperatorBooking => ({
  ...{ id, kind: "play", size: "medium", state: "booked", email: `${id}@example.test` },
  ...{ start: iso(hours), end: iso(hours + 4), ...more },
});
const unused = { n: 0, eur: 0, gifts: 0, unknown: 0 };
const report: Report = {
  ...{ now: iso(0), month: "2027-01", waiting: [], settings: DEFAULT_REPORT_SETTINGS },
  months: {
    "2027-01": { "requests.play.all": 3, "received.eur": 298, "corrected.cents": -9900 },
    "2026-12": { "requests.play.all": 9, "received.eur": 1000 },
  },
  credits: {
    ...{ small: { ...unused, n: 2 }, medium: unused, full: unused },
    ...{ "host-kickoff": unused, "host-session": unused },
  },
};
const found = (more: Partial<Found> = {}): Found => ({
  ...{ bookings: [], invoices: [], report, ...more },
});
const awake = (more: object = {}): ServerNow => ({ state: "awake", players: 0, ...more });
const card = (id: string, more: Partial<Found>) =>
  cardsOf(found(more), NOW).find((one) => one.id === id);

describe("mails to the public address", () => {
  it("have a card that leads to them, and none with a service that knows of none", () => {
    expect(card("talks", {})).toBeUndefined();
    expect(card("talks", { talks: { waiting: 0 } })).toMatchObject({ main: "All answered" });
    const some = card("talks", { talks: { waiting: 2 } });
    expect(some).toMatchObject({ main: "2", warn: "Wait for your answer" });
    expect(some!.href).toBe("operator.html#mails");
  });
});

describe("what goes on now", () => {
  it("says how old the figures are", () => {
    expect([0, 25_000, 60_000, 150_000, 2 * HOUR].map(ageText)).toEqual([
      ...["just now", "20 seconds ago", "1 minute ago", "2 minutes ago", "2 hours ago"],
    ]);
  });

  it("tells sleep from trouble, and what is not known from both", () => {
    expect(serverText({ state: "asleep" }, NOW)).toMatchObject({ title: "Asleep", tone: "quiet" });
    expect(serverText({ state: "asleep" }, NOW).text).toContain("most likely off");
    expect(serverText({ state: "starting" }, NOW)).toMatchObject({ title: "Starting" });
    expect(serverText({ state: "silent" }, NOW).tone).toBe("bad");
    const unsure = serverText({ state: "unsure" }, NOW);
    expect(unsure).toMatchObject({ title: "Does not answer", tone: "quiet" });
    expect(unsure.text).toContain("may have gone to sleep");
    expect(serverText(undefined, NOW).title).toBe("Not known");
  });

  it("counts the players of all sessions, without hosts", () => {
    const sessions = [
      { id: "a", phase: "running" as const, players: 5, host: true },
      { id: "b", phase: "lobby" as const, players: 2, host: false },
    ];
    const text = serverText(awake({ players: 8, sessions }), NOW).text;
    expect(text).toBe("7 players are connected.");
    expect(serverText(awake({ players: 1 }), NOW).text).toBe("1 player is connected.");
    expect(serverText(awake(), NOW).text).toBe("No player is connected.");
  });

  it("lists the sessions that are on, with who is in them", () => {
    const bookings = [
      booking("asked", -1, { state: "requested" }),
      booking("on", -1),
      booking("empty", -0.5, { kind: "trial" }),
      booking("later", 2),
    ];
    delete bookings[2]!.size;
    const sessions = [{ id: "on", phase: "paused" as const, players: 5, host: true }];
    const running = runningOf(found({ bookings, server: awake({ sessions }) }), NOW);
    expect(running.map(({ who, players, phase }) => [who, players, phase])).toEqual([
      ["on@example.test", "5 of 7", "Paused. The host is there"],
      ["empty@example.test", "0 of 2", "Not open on the game server right now"],
    ]);
  });

  it("lists one that is joined before its booked time, once somebody is there", () => {
    const bookings = [booking("soon", 0.1), booking("other", 0.1)];
    const sessions = [{ id: "soon", phase: "lobby" as const, players: 3, host: false }];
    const running = runningOf(found({ bookings, server: awake({ sessions }) }), NOW);
    expect(running).toMatchObject([{ who: "soon@example.test", players: "3 of 7" }]);
    expect(running[0]!.time).toMatch(/^begins at \d\d:\d\d$/);
  });

  it("drops a session that has ended since the figures were loaded", () => {
    const bookings = [booking("ended", -4), booking("on", -3.9)];
    expect(runningOf(found({ bookings }), NOW).map(({ who }) => who)).toEqual(["on@example.test"]);
    expect(card("ongoing", { bookings })!.main).toBe("1");
  });

  it("makes up no number of players where none is known", () => {
    const bookings = [booking("on", -1)];
    for (const server of [undefined, { state: "silent" } as const, awake({ players: 4 })]) {
      expect(runningOf(found({ bookings, server }), NOW)[0]).not.toHaveProperty("players");
    }
  });

  it("names the operator's own test sessions until they end", () => {
    const test = (id: string, end: number) => ({
      id,
      start: iso(end - 4),
      end: iso(end),
      link: "",
    });
    const tests = [test("t", 1), test("old", -1)];
    const running = runningOf(found({ tests, server: awake({ sessions: [] }) }), NOW);
    expect(running.map(({ title, players }) => [title, players])).toEqual([
      ["Test session", "0 of 10"],
    ]);
  });

  it("says which confirmed session starts next", () => {
    const bookings = [
      booking("third", 72),
      booking("asked", 1, { state: "requested" }),
      booking("second", 2.5),
      booking("on", -1),
    ];
    expect(nextOf(bookings, NOW)).toMatchObject({
      ...{ who: "second@example.test", until: "in 2 hours", more: 1 },
    });
    expect(nextOf([], NOW)).toBeUndefined();
    expect([20_000, 90_000, 27 * HOUR, 49 * HOUR].map(untilText)).toEqual([
      ...["about to begin", "in 1 minute", "in 27 hours", "in 2 days"],
    ]);
  });
});

describe("the tables in short", () => {
  const bookings = [
    booking("asked", 24, { state: "requested" }),
    booking("unpaid", 30, { state: "awaiting-payment", due: 149 }),
    booking("sure", 48),
    booking("on", -1),
    booking("over", -30, { state: "over" }),
    booking("gone", -40, { state: "cancelled" }),
  ];

  it("counts what is ahead, on and archived", () => {
    expect(card("future", { bookings })).toMatchObject({
      ...{ main: "3", warn: "1 waits for your answer", href: "operator.html#future" },
      lines: ["1 confirmed", "1 awaiting payment, 149 EUR open"],
    });
    expect(card("ongoing", { bookings })!.main).toBe("1");
    expect(card("archived", { bookings })).toMatchObject({
      ...{ main: "2", lines: ["1 over, 1 cancelled"] },
    });
  });

  it("sums what is still to be paid back, and warns of what is late", () => {
    const refund = (cents: number, by: string, more: Partial<Refund> = {}): Refund => ({
      ...{ booking: by, email: "a@example.test", start: iso(0), percent: 80, since: iso(-9) },
      ...{ cents, by, ...more },
    });
    const refunds = [
      refund(11920, "2027-01-10"),
      refund(7920, "2027-01-02", { sent: 1000 }),
      refund(5000, "2027-01-01", { done: iso(-2) }),
    ];
    expect(card("refunds", { refunds })).toMatchObject({
      ...{ main: "188.40 EUR", warn: "1 overdue", href: "operator.html#refunds" },
    });
    expect(card("refunds", {})).toMatchObject({ main: "Nothing", href: "operator.html" });
  });

  it("shows payments, the test time and our own invoices only where there are some", () => {
    const always = ["future", "ongoing", "archived", "refunds", "reports"];
    expect(cardsOf(found(), NOW).map(({ id }) => id)).toEqual(always);
    const sum = { n: 2, cents: 29800 };
    const month = { month: "2027-01", issued: sum, open: { n: 0, cents: 0 }, paid: sum };
    const months = [{ ...month, back: 0, fee: 500, left: 29300, unknown: 0 }];
    const bill = { id: "i", booking: "x", state: "open", cents: 1, due: iso(1) } as Bill;
    const stripe = { mode: "live" as const, months, bills: [{ ...bill, problem: "no-answer" }] };
    const paid = card("stripe", { stripe })!;
    expect(paid.main).toBe("298.00 EUR paid in January 2027");
    expect(paid.warn).toBe("1 invoice needs a look");
    expect(paid.groups![0]!.facts).toContainEqual(["Left", "293.00 EUR"]);
    const refunds = [{ email: "a@example.test", cents: 100 }];
    expect(card("aside", { aside: { credits: [], refunds } })).toMatchObject({
      ...{ title: "From the test time, not real money", main: "1 refund" },
    });
    const invoices = [{ sent: 1, needsCancellation: true }, { needsCancellation: false }];
    expect(card("invoices", { invoices: invoices as Invoice[] })).toMatchObject({
      ...{ main: "2", warn: "1 to be cancelled, 1 not sent" },
    });
  });

  it("counts month and year as the reports do", () => {
    const { main, lines, groups } = card("reports", {})!;
    expect(main).toBe("199 EUR received this month");
    expect(lines).toEqual(["2 credits not used yet"]);
    expect(groups!.map(({ title, facts }) => [title, facts[0]![1], facts[3]![1]])).toEqual([
      ["January 2027", "3", "199 EUR"],
      ["2027", "3", "199 EUR"],
    ]);
  });
});
