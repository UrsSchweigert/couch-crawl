import { describe, expect, it } from "vitest";
import { OperatorApi } from "../src/operator/api";
import {
  automaticNotes,
  closedDaySpan,
  fromRows,
  operatorProblem,
  shiftWindows,
  toRows,
} from "../src/operator/hours";

const WEEK = [0, 1, 2, 3, 4, 5, 6];
const allDay = WEEK.map((day) => ({ day, from: 0, to: 1440 }));

describe("the switch for automatic confirmation", () => {
  it("warns while Stripe is in test mode, and says what still waits", () => {
    const test = automaticNotes({ on: false, stripe: "test", ready: true });
    expect(test.warning).toContain("test mode");
    expect(test.warning).toContain("Untick this if you do not want that.");
    expect(test.note).toBe("");
    expect(automaticNotes({ on: true, stripe: "test", ready: false }).note).toContain("missing");
    const live = automaticNotes({ on: true, stripe: "live", ready: true });
    expect(live).toEqual({ warning: "", note: "" });
    expect(automaticNotes({ on: true, stripe: "live", ready: false }).note).toContain("missing");
    const none = automaticNotes({ on: true });
    expect(none.warning).toBe("");
    expect(none.note).toContain("do not go through Stripe");
  });
});

describe("opening times in the operator's zone", () => {
  it("move by the offset and come back as they were", () => {
    const utc = [{ day: 1, from: 8 * 60, to: 16 * 60 }];
    expect(toRows(utc, 60)).toEqual([{ day: 1, from: "09:00", to: "17:00" }]);
    expect(fromRows(toRows(utc, 60), 60)).toEqual(utc);
    expect(fromRows(toRows(utc, -300), -300)).toEqual(utc);
  });

  it("split at midnight, also over the end of the week", () => {
    // Saturday 23:00 to 24:00 UTC is Sunday morning an hour east.
    expect(shiftWindows([{ day: 6, from: 1380, to: 1440 }], 60)).toEqual([
      { day: 0, from: 0, to: 60 },
    ]);
    expect(shiftWindows([{ day: 0, from: 0, to: 120 }], -60)).toEqual([
      { day: 0, from: 0, to: 60 },
      { day: 6, from: 1380, to: 1440 },
    ]);
  });

  it("stay open around the clock in any zone", () => {
    for (const offset of [-720, -60, 0, 60, 330, 840]) {
      expect(shiftWindows(allDay, offset)).toEqual(allDay);
    }
  });

  it("show midnight as 00:00 and Monday first", () => {
    const rows = toRows(
      [
        { day: 0, from: 1200, to: 1440 },
        { day: 1, from: 0, to: 1440 },
      ],
      0,
    );
    expect(rows).toEqual([
      { day: 1, from: "00:00", to: "00:00" },
      { day: 0, from: "20:00", to: "00:00" },
    ]);
    expect(fromRows(rows, 0)).toEqual([
      { day: 0, from: 1200, to: 1440 },
      { day: 1, from: 0, to: 1440 },
    ]);
  });

  it("take an end before the start as the next day", () => {
    expect(fromRows([{ day: 2, from: "22:00", to: "02:00" }], 0)).toEqual([
      { day: 2, from: 1320, to: 1440 },
      { day: 3, from: 0, to: 120 },
    ]);
  });

  it("refuse rows that say nothing", () => {
    expect(fromRows([{ day: 1, from: "", to: "17:00" }], 0)).toContain("start and an end");
    expect(fromRows([{ day: 1, from: "09:00", to: "09:00" }], 0)).toContain("same time");
    expect(fromRows([], 0)).toEqual([]);
  });

  it("say when a closed date begins here", () => {
    expect(closedDaySpan(60)).toBe("01:00 to 01:00 the day after, your time");
    expect(closedDaySpan(-300)).toBe("19:00 the day before to 19:00, your time");
    expect(closedDaySpan(0)).toContain("midnight");
  });
});

describe("operator calls", () => {
  it("go to the operator routes with the token", async () => {
    const asked: string[] = [];
    const request = (async (url: string, init: RequestInit) => {
      asked.push(`${init.method} ${url} ${String(init.body ?? "")}`);
      expect(init.headers).toEqual({ Authorization: "Bearer abc" });
      return new Response(JSON.stringify({ bookings: [], mails: [], credits: 3 }), { status: 200 });
    }) as typeof fetch;
    const api = new OperatorApi("http://a.test", () => "abc", request);
    await api.opening();
    await api.setAutomatic(true);
    await api.setOpening({ windows: [], hosting: [], closed: [], capacity: 1 });
    expect(await api.bookings()).toMatchObject({ bookings: [] });
    expect(await api.mails("a/b")).toEqual([]);
    await api.moveAny("a/b", "x");
    await api.cancelAny("c");
    await api.confirm("c");
    await api.decline("d");
    await api.markPaid("e", "2027-01-04");
    await api.correct({ id: "ab", day: "2027-01-04", cents: -9900, why: "paid-back" });
    expect(await api.grant("lead@example.test", "medium", -1)).toMatchObject({ credits: 3 });
    expect(asked).toEqual([
      "GET http://a.test/operator/opening ",
      'PUT http://a.test/operator/automatic {"on":true}',
      'PUT http://a.test/operator/opening {"windows":[],"hosting":[],"closed":[],"capacity":1}',
      "GET http://a.test/operator/bookings ",
      "GET http://a.test/operator/mails/a%2Fb ",
      'PUT http://a.test/operator/bookings/a%2Fb {"start":"x"}',
      "DELETE http://a.test/operator/bookings/c ",
      'POST http://a.test/operator/confirm {"booking":"c"}',
      'POST http://a.test/operator/decline {"booking":"d"}',
      'POST http://a.test/operator/paid {"booking":"e","day":"2027-01-04"}',
      'POST http://a.test/operator/corrections {"id":"ab","day":"2027-01-04","cents":-9900,"why":"paid-back"}',
      'POST http://a.test/operator/credits {"email":"lead@example.test","product":"medium","change":-1}',
    ]);
  });

  it("have the operator's words for refusals", () => {
    expect(operatorProblem("no-account")).toContain("sign in once");
    expect(operatorProblem("offline")).toContain("No answer");
  });
});
