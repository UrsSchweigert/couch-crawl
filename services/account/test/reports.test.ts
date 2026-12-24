import { gzipSync } from "node:zlib";
import {
  HOSTS,
  HOST_HOURS,
  averageOf,
  decodeReportSettings,
  hostingOf,
  periodBefore,
  periodName,
  requestsOf,
  sessionsOf,
  soldOf,
  totalsOf,
  turnoverOf,
  type Report,
} from "@couch-crawl/protocol";
import { describe, expect, it, vi } from "vitest";
import { emptyData, encodeData, over, type Booking } from "../src/database";
import { DynamoDatabase, MAX_STATE_BYTES, type Stored } from "../src/dynamo";
import { germanHour, hostMs } from "../src/times";
import { capMonths, countBooking, countInto, noReports, retire } from "../src/totals";
import { at, DAY, HOUR, OPERATOR, START, testService } from "./helpers";

const EMAIL = "lead@example.test";
const NOW = "2027-01";

describe("reports", () => {
  const service = testService();
  const answer = (what: string, booking: string) =>
    service.asOperator("POST", `/operator/${what}`, { booking });
  const report = async (): Promise<Report> => {
    const found = await service.asOperator("GET", "/operator/reports");
    if (found.status === 200) return found.body;
    // Signed out after 30 days.
    service.operator = "";
    return (await service.asOperator("GET", "/operator/reports")).body;
  };
  const month = async (name = NOW) => totalsOf((await report()).months, name);

  async function lead(email = EMAIL) {
    const token = await service.signIn(email);
    return {
      token,
      ask: (method: string, path: string, body?: unknown) => service.ask(method, path, body, token),
      async paid(asked: object): Promise<string> {
        const { id } = (await service.confirmed(token, { kind: "play", ...asked })).body;
        await answer("paid", id);
        return id;
      },
    };
  }

  it("are for operators only and say little where there is nothing", async () => {
    const { ask } = await lead();
    expect((await ask("GET", "/operator/reports")).status).toBe(403);
    expect((await service.ask("GET", "/operator/reports")).status).toBe(401);
    const empty = await report();
    expect(empty).toMatchObject({ month: NOW, months: {}, waiting: [] });
    expect(empty.credits.small).toEqual({ n: 0, eur: 0, gifts: 0, unknown: 0 });
    expect(averageOf({})).toBeUndefined();
  });

  it("count money when it came, and a session on its day", async () => {
    await service.open(3);
    const a = await lead();
    // Paid in January for a day in February.
    await a.paid({ size: "medium", host: "session", start: at(40 * DAY) });
    const id = await a.paid({ size: "small", start: at(5 * DAY) });
    const { months } = await report();
    expect(totalsOf(months, NOW)).toMatchObject({
      "received.n": 2,
      "received.eur": 149 + 150 + 99,
      "sold.ahead.small.eur": 99,
      "sessions.eur": 99,
    });
    const february = totalsOf(months, "2027-02");
    expect(february["received.eur"]).toBeUndefined();
    expect(soldOf(february)).toEqual({ n: 2, eur: 299, unknown: 0 });
    expect(sessionsOf(february)).toBe(1);
    expect(averageOf(february)).toBe(299);
    expect(averageOf(totalsOf(months, "2027"))).toBe((299 + 99) / 2);

    service.time = START + 6 * DAY;
    expect(await month()).toMatchObject({ "sold.done.small.n": 1, "requests.play.done": 1 });
    expect((await month())["sold.ahead.small.n"]).toBeUndefined();
    // Too late to cancel by then: it stays as it is.
    expect((await a.ask("DELETE", `/bookings/${id}?credit=none`)).status).toBe(409);
  });

  it("do not count money twice when a credit pays, and know what is owed", async () => {
    await service.open(3);
    const a = await lead();
    const first = await a.paid({ size: "small", start: at(10 * DAY) });
    await a.ask("DELETE", `/bookings/${first}?credit=back`);
    let now = await report();
    expect(now.credits.small).toEqual({ n: 1, eur: 99, gifts: 0, unknown: 0 });
    expect(totalsOf(now.months, NOW)).toMatchObject({
      "received.eur": 99,
      "returned.n": 1,
      "returned.eur": 99,
      "requests.play.cancelled": 1,
      "requests.play.paid": 1,
    });
    expect(sessionsOf(totalsOf(now.months, NOW))).toBe(0);
    await service.confirmed(a.token, { kind: "play", size: "small", start: at(12 * DAY) });
    now = await report();
    expect(now.credits.small.n).toBe(0);
    const totals = totalsOf(now.months, NOW);
    expect(totals["received.eur"]).toBe(99);
    expect(soldOf(totals)).toEqual({ n: 1, eur: 99, unknown: 0 });
    expect(totals["requests.play.paid"]).toBe(2);
  });

  it("keep what was cancelled too late apart, and gifts as sessions for 0 EUR", async () => {
    await service.open(3);
    const a = await lead();
    const id = await a.paid({ size: "full", start: at(3 * DAY) });
    service.time = START + 2 * DAY;
    expect((await a.ask("DELETE", `/bookings/${id}?credit=none`)).status).toBe(200);
    expect(await month()).toMatchObject({
      "kept.n": 1,
      "kept.eur": 199,
      "received.eur": 199,
      "requests.play.late": 1,
    });
    await service.grant(EMAIL, "small", 2);
    await service.grant(EMAIL, "small", -1);
    await service.confirmed(a.token, { kind: "play", size: "small", start: at(5 * DAY) });
    const totals = await month();
    expect(totals).toMatchObject({ "credits.given": 2, "credits.taken": 1 });
    expect(soldOf(totals)).toEqual({ n: 1, eur: 0, unknown: 0 });
    expect(averageOf(totals)).toBe(0);
  });

  it("tell what waits, and what is open", async () => {
    await service.open(3);
    const a = await lead();
    await a.ask("POST", "/bookings", { kind: "trial", start: at(3 * DAY) });
    const asked = new Date(service.time).toISOString();
    service.time += HOUR;
    await service.confirmed(a.token, { kind: "play", size: "full", start: at(4 * DAY) });
    const { waiting, months } = await report();
    expect(waiting).toEqual([
      { kind: "trial", for: "answer", start: at(3 * DAY), since: asked },
      { kind: "play", for: "payment", start: at(4 * DAY), since: expect.any(String) },
    ]);
    expect(totalsOf(months, NOW)).toMatchObject({ "open.n": 1, "open.eur": 199 });
    expect(requestsOf(totalsOf(months, NOW), "open")).toBe(2);
  });

  it("stay the same when bookings are forgotten, and hold nothing personal", async () => {
    await service.open(3);
    const a = await lead();
    await a.paid({ size: "small", host: "kickoff", start: at(5 * DAY) });
    const trial = await service.confirmed(a.token, { kind: "trial", start: at(4 * DAY) });
    expect(trial.status).toBe(200);
    await a.ask("POST", "/bookings", { kind: "trial", start: at(6 * DAY) });
    service.time = START + 8 * DAY;
    await a.paid({ size: "small", start: at(60 * DAY) });
    service.time = START + 80 * DAY;
    await service.sweep();
    const before = (await report()).months;
    expect(before[NOW]).toMatchObject({
      "trials.done": 1,
      "trials.converted": 1,
      "customers.new": 1,
      "requests.trial.lapsed": 1,
    });
    expect(before["2027-03"]).toMatchObject({ "customers.returning": 1 });
    // The first three are deleted, the last one stays: it still was not the first.
    service.time = START + 97 * DAY;
    await service.sweep();
    const kept = await service.database.atomically((tx) => tx.bookings().length);
    expect(kept).toBe(1);
    expect((await report()).months).toEqual(before);
    service.time = START + 200 * DAY;
    await service.sweep();
    expect((await report()).months).toEqual(before);
    const stored = await service.database.atomically((tx) => tx.reports());
    expect(JSON.stringify(stored)).not.toMatch(/example|Muster/);
    expect(stored.since).toBeGreaterThan(START);
  });

  it("keep the totals of a deleted account: to come is cancelled, money stays", async () => {
    await service.open(3);
    const a = await lead();
    await a.paid({ size: "small", start: at(10 * DAY) });
    await a.paid({ size: "small", start: at(DAY) });
    expect((await a.ask("DELETE", "/account?credit=none")).status).toBe(204);
    expect(service.database.dump()).not.toContain(EMAIL);
    expect(await month()).toMatchObject({
      "received.eur": 198,
      "requests.play.cancelled": 1,
      "requests.play.late": 1,
      "kept.eur": 99,
    });
  });

  it("mail a month that is over once, if that is switched on", async () => {
    await service.open(3);
    const a = await lead();
    await a.paid({ size: "small", start: at(5 * DAY) });
    const settings = { prepareMinutes: 45, mail: true, otherTurnover: { 2027: 1000 } };
    const put = (body: object) => service.asOperator("PUT", "/operator/reports", body);
    expect((await put({ ...settings, prepareMinutes: -1 })).status).toBe(400);
    expect((await put(settings)).status).toBe(204);
    expect((await report()).settings).toEqual(settings);
    expect(turnoverOf(await report(), "2027")).toBe(1099);
    const reports = () => service.mails.filter(({ mail }) => mail.subject.includes("report for"));
    await service.sweep();
    expect(reports()).toEqual([]);
    // Midnight in Germany, an hour before that in UTC.
    service.time = Date.parse("2027-01-31T23:00:00Z");
    await service.sweep();
    await service.sweep();
    expect(reports()).toHaveLength(1);
    const { address, mail } = reports()[0]!;
    expect(address).toBe(OPERATOR);
    expect(mail.subject).toBe("Wickwardens: report for January 2027");
    expect(mail.text).toContain("Money received in the month: 99.00 EUR (payments: 1)");
    expect(mail.text).toContain("1,099.00 EUR");
    expect(mail.text).toContain("check with your tax adviser");
    expect(mail.text).not.toMatch(/lead@|Muster/);
    service.time = Date.parse("2027-03-01T08:00:00Z");
    service.mailDown = true;
    await service.sweep();
    service.mailDown = false;
    await service.sweep();
    expect(reports()).toHaveLength(1);
    expect((await report()).mailed).toEqual({ month: "2027-02", failed: true });
  });
});

describe("totals", () => {
  const old: Booking = {
    ...{ id: "b", email: EMAIL, kind: "play", size: "small", start: START, code: "ABC" },
    ...{ state: "booked", held: ["small"] },
  };
  const counted = (booking: Booking, now = START + DAY) => {
    const months = {};
    countBooking(booking, [booking], now, countInto(months));
    return totalsOf(months, NOW);
  };

  it("say of old bookings what is not known instead of guessing", () => {
    expect(counted(old)).toMatchObject({
      "requests.undated": 1,
      "received.unknown": 1,
      "sessions.unknown": 1,
      "sold.done.small.unknown": 1,
    });
    expect(counted(old)["received.eur"]).toBeUndefined();
    expect(averageOf(counted(old))).toBeUndefined();
    // With a history from before money was kept with the booking, it is what was due.
    const history: Booking["history"] = [
      { at: START - DAY, what: "requested", start: START },
      { at: START - HOUR, what: "confirmed", due: 90 },
      { at: START, what: "paid" },
    ];
    expect(counted({ ...old, history })).toMatchObject({ "received.eur": 90, "lead.0": 1 });
  });

  it("use German months, weekdays and hours", () => {
    // New Year's Eve in UTC, New Year's Day in Germany, a Friday.
    const start = Date.parse("2026-12-31T23:30:00Z");
    expect(germanHour(start)).toBe(5 * 24);
    expect(counted({ ...old, start })).toMatchObject({ "asked.120": 1 });
    expect(germanHour(Date.parse("2027-07-04T10:00:00Z"))).toBe(12);
    expect(periodBefore("2027-01")).toBe("2026-12");
    expect(periodBefore("2027")).toBe("2026");
    expect(periodName("2027-03")).toBe("March 2027");
  });

  it("work out the fee for an hour of the host with the time to prepare", () => {
    const totals = { "sold.done.host-session.n": 2, "sold.done.host-session.eur": 300 };
    expect(hostingOf(totals, "session", 60)).toMatchObject({ hoursDone: 8, perHour: 30 });
    for (const host of HOSTS) expect(HOST_HOURS[host] * HOUR).toBeCloseTo(hostMs(host));
    expect(hostingOf({}, "session", 60).perHour).toBeUndefined();
  });

  it("take no settings that make no sense", () => {
    const good = { prepareMinutes: 0, mail: false, otherTurnover: {} };
    expect(decodeReportSettings(good)).toEqual(good);
    for (const bad of [
      { mail: 1 },
      { prepareMinutes: 1.5 },
      { otherTurnover: { x: 1 } },
      { otherTurnover: { 2027: -1 } },
    ]) {
      expect(decodeReportSettings({ ...good, ...bad })).toBeUndefined();
    }
  });

  it("never keep a booking from being deleted", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const bookings = new Map([["b", { ...old, start: NaN }]]);
    const reports = noReports();
    retire(bookings, reports, "b", START);
    expect(bookings.size).toBe(0);
    expect(reports.months).toEqual({});
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("keep the newest months, and say from when on", () => {
    const reports = noReports();
    for (const name of ["2027-02", "2027-01", "2027-03"]) reports.months[name] = {};
    expect(capMonths(reports, 2)).toBe(true);
    expect(Object.keys(reports.months).sort()).toEqual(["2027-02", "2027-03"]);
    expect(reports.from).toBe("2027-02");
    expect(capMonths(reports, 2)).toBe(false);
  });

  it("go before a booking is refused for want of room", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const data = emptyData();
    // More than fits, and hard to pack.
    let x = 1;
    const noise = () => (x = (x * 48271) % 2147483647);
    for (let month = 0; month < 40; month++) {
      const totals: Record<string, number> = {};
      for (let i = 0; i < 1500; i++) totals[`asked.${noise()}`] = noise();
      data.reports.months[`20${10 + month}-01`] = totals;
    }
    let stored: Stored = { version: 1, data: gzipSync(encodeData(data)) };
    expect(stored.data.length).toBeGreaterThan(MAX_STATE_BYTES);
    const database = new DynamoDatabase({
      get: async () => stored,
      write: async (state) => ((stored = state), true),
    });
    await database.atomically((tx) => tx.putBooking(old));
    expect(stored.data.length).toBeLessThanOrEqual(MAX_STATE_BYTES);
    const kept = await database.atomically((tx) => [tx.bookings().length, tx.reports().from]);
    expect(kept).toEqual([1, expect.stringMatching(/^20[345]\d-01$/)]);
    vi.restoreAllMocks();
  });

  it("are small: ten full years beside everything else", () => {
    const data = emptyData();
    const tx = over(data, new Map());
    for (let i = 0; i < 120; i++) {
      for (let j = 0; j < 30; j++) {
        const start = START + (i * 30.4 + j) * DAY + ((i * j) % 12) * HOUR;
        const booking: Booking = { ...old, id: `${i}-${j}`, email: `${i % 7}`, start };
        tx.putBooking({
          ...booking,
          size: (["small", "medium", "full"] as const)[(i + j) % 3]!,
          prices: { small: 99, medium: 149, full: 199 },
          history: [{ at: start - (j + 1) * DAY, what: "requested", start }],
          played: {
            run: {
              ...{ players: 3 + (j % 5), minutes: 60 + j * 7, floor: j % 11, runs: 2, won: j % 2 },
              ...{
                reconnects: j % 4,
                measured: 3,
                loadSeconds: 20 + j,
                slowLoads: 1,
                slowFrames: 1,
              },
              ...{ fell: { [j % 11]: 1 }, browsers: { chrome: 2, edge: 2, firefox: j % 2 } },
            },
          },
        });
        tx.deleteBooking(booking.id, start + DAY);
      }
    }
    expect(gzipSync(encodeData(data)).length).toBeLessThan(25_000);
  });
});
