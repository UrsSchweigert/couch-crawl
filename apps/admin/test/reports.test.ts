import type { Report, Totals } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import type { Invoice } from "../src/operator/api";
import { ticksFor } from "../src/operator/charts";
import { toCsv } from "../src/operator/csv";
import {
  askedTable,
  floorTable,
  healthTable,
  hoursText,
  playedTable,
  cellText,
  correctionTable,
  crashFree,
  failureKinds,
  failureTable,
  gapsOf,
  invoiceTable,
  leadNames,
  limitsOf,
  moneyByMonth,
  moneyTable,
  productTable,
  requestTable,
  shareText,
  stayMonths,
  stayVersions,
  waitingTable,
  yearsOf,
} from "../src/operator/figures";

const none = { n: 0, eur: 0, gifts: 0, unknown: 0 };
const report = (months: Record<string, Totals> = {}, more: Partial<Report> = {}): Report => ({
  now: "2027-03-10T09:00:00Z",
  month: "2027-03",
  months,
  waiting: [],
  credits: {
    ...{ small: none, medium: none, full: none, "host-kickoff": none, "host-session": none },
  },
  settings: { prepareMinutes: 30, mail: false, otherTurnover: {} },
  ...more,
});

describe("files for a spreadsheet", () => {
  it("have German numbers and quote what needs it", () => {
    expect(toCsv([["a;b", 'say "x"', { eur: 1234.5 }, 2.5, undefined]])).toBe(
      '\uFEFF"a;b";"say ""x""";1234,50;2,5;\r\n',
    );
  });

  it("run nothing that somebody typed, and leave negative sums alone", () => {
    expect(toCsv([["=1+1", "@x", " -a", { eur: -99 }]])).toBe(
      '\uFEFF"\'=1+1";"\'@x";"\' -a";-99,00\r\n',
    );
  });
});

describe("crash-free stays", () => {
  it("are never shown as more than they are", () => {
    expect(crashFree(0, 0)).toBeUndefined();
    expect(crashFree(100, 1)).toBe(99);
    expect(crashFree(2000, 21)).toBe(98.9);
    expect(crashFree(3000, 1)).toBe(99.9);
  });

  it("stand by month, by version and by kind, and the latest failure first", () => {
    const months: Record<string, Totals> = {
      "2027-02": { "stays.n": 10, "version.v0.1.9.n": 10 },
      "2027-03": {
        ...{ "stays.n": 20, "stays.failed": 1, "failures.error": 1 },
        ...{ "version.v0.1.9.n": 8, "version.v0.1.10.n": 12, "version.v0.1.10.failed": 1 },
      },
    };
    const table = stayMonths({ months }, "2027");
    expect(table.rows[2]).toEqual(["March", 20, 1, 95]);
    expect(table.rows[3]).toEqual(["April", 0, 0, undefined]);
    expect(table.foot).toEqual(["2027", 30, 1, 96.6]);
    expect(stayVersions(months["2027-03"]!, "2027-03").rows).toEqual([
      ["v0.1.10", 12, 1, 91.6],
      ["v0.1.9", 8, 0, 100],
    ]);
    expect(failureKinds(months["2027-03"]!, "2027-03").rows).toContainEqual([
      ...["An error stopped the game", 1],
    ]);
    const one = { kind: "crash", version: "v0.1.10", n: 4 } as const;
    const failures = [
      { ...one, at: "2027-03-09T10:00:00.000Z" },
      { ...one, at: "2027-02-09T10:00:00.000Z" },
    ];
    expect(failureTable({ failures }, "2027-03", (iso) => iso).rows).toEqual([
      [failures[0]!.at, "Our server or the session fell over", "v0.1.10", undefined, 4],
    ]);
    expect(failureTable({}, "2027", (iso) => iso).rows).toEqual([]);
  });
});

describe("the figures of the reports", () => {
  it("read sensibly with nothing in them", () => {
    const empty = report();
    expect(yearsOf(empty)).toEqual(["2027"]);
    const table = moneyTable(moneyByMonth(empty, "2027"), "2027");
    expect(table.rows).toHaveLength(12);
    expect(table.foot!.map(cellText)).toEqual([
      "2027",
      "0 EUR",
      "0",
      "0 EUR",
      "0 EUR",
      "0 EUR",
      "0 EUR",
    ]);
    expect(cellText(productTable({}, "2027").rows[0]![3])).toBe("–");
    expect(shareText(0, 0)).toBe("none yet");
    expect(shareText(2, 5)).toBe("2 of 5 (40%)");
    expect(gapsOf(empty, "2027", String)).toEqual([]);
    expect(askedTable({}, "2027").head).toEqual(["", "In all"]);
  });

  it("add months up to the year", () => {
    const months: Record<string, Totals> = {
      "2027-01": { "received.eur": 298, "sold.done.small.n": 1, "sold.done.small.eur": 99 },
      "2027-04": { "sold.ahead.full.n": 1, "sold.ahead.full.eur": 199, "open.eur": 149 },
      "2026-12": { "received.eur": 1000 },
    };
    expect(yearsOf(report(months))).toEqual(["2027", "2026"]);
    const table = moneyTable(moneyByMonth(report(months), "2027"), "2027");
    expect(table.foot).toEqual([
      ...["2027", { eur: 298 }, 2, { eur: 99 }, { eur: 199 }, { eur: 149 }, { eur: 0 }],
    ]);
  });

  it("hold the turnover of a year against § 19, with what else there is", () => {
    const months: Record<string, Totals> = {
      "2026-12": { "received.eur": 20_000 },
      "2027-01": { "received.eur": 500 },
    };
    const settings = { prepareMinutes: 0, mail: false, otherTurnover: { 2026: 6000 } };
    const limits = limitsOf(report(months, { settings }));
    expect(limits.map(({ value, limit }) => [value, limit])).toEqual([
      [26_000, 25_000],
      [500, 25_000],
      [500, 100_000],
    ]);
  });

  it("show corrections beside the money received, and count them for § 19", () => {
    const months: Record<string, Totals> = {
      "2027-01": { "received.eur": 298, "corrected.n": 1, "corrected.cents": -9950 },
    };
    const entered = "2027-02-28T23:30:00Z";
    const corrections = [
      { id: "a", day: "2027-01-05", cents: -9950, why: "paid-back" as const, entered },
    ];
    const found = report(months, { corrections });
    const table = moneyTable(moneyByMonth(found, "2027"), "2027");
    expect(table.head.slice(0, 3)).toEqual(["Month", "Received", "Corrections"]);
    expect(table.rows[0]!.slice(1, 3)).toEqual([{ eur: 298 }, { eur: -99.5 }]);
    expect(limitsOf(found)[1]!.value).toBe(198.5);
    expect(correctionTable(found, "2027-01").rows).toEqual([
      ["5 Jan 2027", "Money paid back", "1 Mar 2027", { eur: -99.5 }],
    ]);
    expect(correctionTable(found, "2027-02").rows).toEqual([]);
    // From a service that knows of none.
    expect(correctionTable(report(), "2027").rows).toEqual([]);
  });

  it("say what is missing", () => {
    const months: Record<string, Totals> = {
      "2027-03": { "received.unknown": 1, "sessions.unknown": 2, "requests.undated": 3 },
    };
    const gaps = gapsOf(report(months, { since: "x", from: "2027-02" }), "2027", () => "Mon");
    expect(gaps).toHaveLength(5);
    expect(gaps[0]).toContain("began on Mon");
    expect(gaps[1]).toContain("February 2027");
    expect(gaps[2]).toContain("1 paid session ");
  });

  it("show the hours that are asked for, from Monday on", () => {
    const table = askedTable({ "asked.33": 2, "asked.12": 1 }, "2027");
    expect(table.head).toEqual(["", "9:00", "10:00", "11:00", "12:00", "In all"]);
    expect(table.rows[0]).toEqual(["Monday", 2, 0, 0, 0, 2]);
    expect(table.rows[6]).toEqual(["Sunday", 0, 0, 0, 1, 1]);
  });

  it("list the invoices of a period with their cancellations", () => {
    const invoice = (number: string, issued: string, total: number): Invoice => ({
      ...{ number, issued, total, company: "Muster", email: "a@example.test", booking: "b" },
      needsCancellation: false,
    });
    const all = [
      invoice("CC-2027-0001", "2027-01-31", 9900),
      invoice("CC-2027-0002", "2027-02-01", 14_900),
      invoice("CC-2027-0003", "2027-02-02", -9900),
    ];
    const table = invoiceTable(all, "2027-02");
    expect(table.rows.map((row) => row[0])).toEqual(["CC-2027-0002", "CC-2027-0003"]);
    expect(table.foot![4]).toEqual({ eur: 50 });
    expect(invoiceTable(all, "2026").rows).toEqual([]);
    expect(toCsv(table.rows)).not.toContain("@");
  });

  it("tell how long a request has waited", () => {
    const of = (since?: string) =>
      waitingTable(
        report({}, { waiting: [{ kind: "play", for: "answer", start: "s", ...(since ? { since } : {}) }] }), // prettier-ignore
        String,
      ).rows[0]![3];
    expect(of()).toBe("not recorded");
    expect(of("2027-03-10T08:30:00Z")).toBe("under an hour");
    expect(of("2027-03-09T08:00:00Z")).toBe("25 hours");
    expect(of("2027-03-01T08:00:00Z")).toBe("9 days");
  });

  it("name every step and every outcome once", () => {
    const totals: Totals = { "requests.trial.all": 2, "requests.play.all": 3 };
    expect(requestTable(totals, "2027").rows[0]).toEqual(["Requested", 2, 3, 5]);
    expect(leadNames).toEqual([
      "Under 3",
      "3 to 6",
      "7 to 13",
      "14 to 29",
      "30 to 59",
      "60 or more",
    ]);
  });

  it("tell how sessions were played, also from a service that says nothing of it", () => {
    const session = {
      ...{ start: "s", month: "2027-02", kind: "trial" as const, seats: 2, players: 1 },
      ...{ minutes: 0, floor: 0, runs: 0, won: 0 },
    };
    expect(playedTable(report(), "2027", String).rows).toEqual([]);
    const some = report({}, { sessions: [session] });
    expect(playedTable(some, "2027-03", String).rows).toEqual([]);
    expect(playedTable(some, "2027", String).rows[0]!.slice(2, 6)).toEqual([1, 2, 0, undefined]);
    const { rows } = floorTable(
      { "fell.10": 2, "fell.12": 1, "reached.13": 3, "fell.13": 1 },
      "2027",
    );
    expect(rows.slice(-4)).toEqual([
      ["Floor 10", 0, 2],
      ["Floor 11", 0, 0],
      ["Floor 12", 0, 1],
      ["Casting Hall", 3, 1],
    ]);
    expect(rows).toHaveLength(14);
    expect(healthTable({ "browser.edge": 3 }, "2027").rows).toContainEqual(["Browser: Edge", 3]);
    expect(hoursText(125.5)).toBe("2:05 h");
  });

  it("have an axis with clean numbers", () => {
    expect(ticksFor(1)).toEqual([0, 1]);
    expect(ticksFor(398)).toEqual([0, 100, 200, 300, 400]);
    expect(ticksFor(3)).toEqual([0, 1, 2, 3]);
  });
});
