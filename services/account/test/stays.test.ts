/** Crash-free stays: from the game server into the operator's reports. */
import {
  nothingPlayed,
  totalsOf,
  type Failure,
  type Report,
  type StayCounts,
} from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { accountPlayed } from "../../game/src/bookings";
import { MAX_KEPT_FAILURES } from "../src/limits";
import { countInto, noReports, retireStays } from "../src/totals";
import { DAY, HOUR, SERVER_KEY, START, at, testService } from "./helpers";

const RUN = "0123456789abcdef";
const one = (hour: number, kind: Failure["kind"] = "error"): Failure => ({
  ...{ at: at(hour * HOUR), kind, version: "v0.1.33", browser: "edge", n: 1 },
});
const stays = (more: Partial<StayCounts> = {}): StayCounts => ({
  ...{ version: "v0.1.33", n: 4, failed: 1, crashes: 0, stalls: 0, kinds: { error: 1 } },
  ...{ latest: [one(25)], ...more },
});
const played = (counts = stays(), players = 4) => ({ ...nothingPlayed(), players, stays: counts });

describe("crash-free stays", () => {
  const service = testService();
  const report = async (): Promise<Report> =>
    (await service.asOperator("GET", "/operator/reports")).body;
  const codeOf = (link: string) => new URL(link).searchParams.get("code")!;
  async function booked(): Promise<string> {
    await service.open(3);
    const token = await service.signIn("lead@example.test");
    const { body } = await service.confirmed(token, { kind: "trial", start: at(DAY) });
    service.time = START + DAY;
    return codeOf(body.link as string);
  }

  it("of a booked session are counted once, by month and by version", async () => {
    const tell = accountPlayed(service.url, SERVER_KEY);
    const code = await booked();
    await tell(code, RUN, played(stays({ n: 2, failed: 0, kinds: {}, latest: [] })));
    await tell(code, RUN, played());
    await tell(code, RUN, played());
    // A failure is seen at once, the rate once the session is over.
    expect((await report()).failures).toEqual([one(25)]);
    expect(totalsOf((await report()).months, "2027")["stays.n"]).toBeUndefined();
    service.time += 5 * HOUR;
    const expected = {
      ...{ "stays.n": 4, "stays.failed": 1, "failures.error": 1 },
      ...{ "version.v0.1.33.n": 4, "version.v0.1.33.failed": 1 },
    };
    const before = await report();
    expect(before.months["2027-01"]).toMatchObject(expected);
    await service.database.atomically((tx) => {
      for (const { id } of tx.bookings()) tx.deleteBooking(id, service.time);
    });
    const after = await report();
    expect(after.months["2027-01"]).toEqual(before.months["2027-01"]);
    expect(after.failures).toEqual(before.failures);
  });

  it("count where nobody got in, without a session that was played", async () => {
    const code = await booked();
    const failed = stays({ n: 1, kinds: { start: 1 }, latest: [one(25, "start")] });
    await accountPlayed(service.url, SERVER_KEY)(code, RUN, played(failed, 0));
    service.time += 5 * HOUR;
    const { months, sessions } = await report();
    expect(months["2027-01"]).toMatchObject({ "stays.n": 1, "failures.start": 1 });
    expect(months["2027-01"]).not.toHaveProperty(["played.n"]);
    expect(sessions).toEqual([]);
    // One player alone: nothing about their browser.
    expect((await report()).failures![0]).not.toHaveProperty("browser");
  });

  it("of a test session are counted too, also if it is ended early", async () => {
    const tell = accountPlayed(service.url, SERVER_KEY);
    const { body } = await service.asOperator("POST", "/operator/tests");
    const code = codeOf(body.link as string);
    await service.asOperator("DELETE", `/operator/tests/${body.id}`);
    // The game server hears of the end afterwards, and says its last.
    expect(await tell(code, RUN, played())).toBe(true);
    for (let i = 0; i < 9; i++) await tell(code, `${i}${RUN}`, played());
    expect((await report()).months).toEqual({});
    service.time += 4 * HOUR;
    const { months } = await report();
    expect(months["2027-01"]).toMatchObject({ "stays.n": 16, "stays.failed": 4 });
    expect(months["2027-01"]).not.toHaveProperty(["played.n"]);
    service.time += 25 * HOUR;
    expect(await tell(code, RUN, played())).toBe(false);
    await service.sweep();
    expect(service.database.dump()).not.toContain(code);
    expect((await report()).months).toEqual(months);
    expect((await report()).failures).toHaveLength(4);
  });

  it("of a test session with one player do not say which browser", async () => {
    const { body } = await service.asOperator("POST", "/operator/tests");
    await accountPlayed(service.url, SERVER_KEY)(
      codeOf(body.link as string),
      RUN,
      played(stays(), 1),
    );
    const { failures } = await report();
    expect(failures).toHaveLength(1);
    expect(failures![0]).not.toHaveProperty("browser");
  });

  it("that are not right are refused", async () => {
    const code = await booked();
    const wrong = played({ ...stays(), failed: 9 });
    const answer = await service.ask(
      "POST",
      `/session/${code}/played`,
      { id: RUN, ...wrong },
      undefined,
      { "X-Server-Key": SERVER_KEY },
    );
    expect(answer.status).toBe(400);
  });
});

describe("what is kept for good", () => {
  it("is the latest hundred failures, and versions for a year", () => {
    const reports = noReports();
    countInto(reports.months)(START, "version.v0.1.33.n", 4);
    countInto(reports.months)(START, "stays.n", 4);
    const many = Array.from({ length: 40 }, (_, hour) => one(hour));
    reports.tests = {};
    for (const code of ["A", "B", "C"]) {
      reports.tests[code] = { start: START, parts: { [RUN]: stays({ latest: many }) } };
    }
    retireStays(reports, START + 2 * DAY);
    expect(reports.tests).toEqual({});
    expect(reports.failures).toHaveLength(MAX_KEPT_FAILURES);
    expect(reports.failures!.at(-1)).toEqual(one(39));
    expect(reports.months["2027-01"]).toMatchObject({ "stays.n": 16, "version.v0.1.33.n": 16 });
    retireStays(reports, START + 400 * DAY);
    expect(reports.months["2027-01"]).toMatchObject({ "stays.n": 16 });
    expect(reports.months["2027-01"]).not.toHaveProperty(["version.v0.1.33.n"]);
  });
});
