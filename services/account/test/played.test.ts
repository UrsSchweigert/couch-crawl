/** How sessions were played: from the game server into the operator's reports. */
import { nothingPlayed, totalsOf, type Report } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { accountPlayed } from "../../game/src/bookings";
import type { BookingView } from "../src/bookings";
import { emptyData, shedPlayed } from "../src/database";
import { DAY, HOUR, SERVER_KEY, at, testService } from "./helpers";

const EMAIL = "lead@example.test";
const RUN = "0123456789abcdef";
const played = {
  ...nothingPlayed(),
  ...{ players: 4, minutes: 130, floor: 6, runs: 2, won: 0, reconnects: 3 },
  ...{ measured: 3, loadSeconds: 30, slowLoads: 1, slowFrames: 1 },
  ...{ fell: { 4: 1, 6: 1 }, browsers: { chrome: 3, edge: 1 } },
};

describe("sessions as played", () => {
  const service = testService();
  async function booked() {
    await service.open(3);
    const token = await service.signIn(EMAIL);
    await service.grant(EMAIL, "small");
    const { body } = await service.confirmed(token, {
      kind: "play",
      size: "small",
      start: at(DAY),
    });
    const code = new URL(body.link as string).searchParams.get("code")!;
    const tell = (given: object, key = SERVER_KEY) =>
      service.ask("POST", `/session/${code}/played`, given, undefined, { "X-Server-Key": key });
    service.time = Date.parse(at(DAY)) + HOUR;
    return { token, code, tell };
  }
  const report = async (): Promise<Report> =>
    (await service.asOperator("GET", "/operator/reports")).body;

  it("are counted once each, also when they are told again and in parts", async () => {
    const { tell } = await booked();
    expect((await tell({ id: RUN, ...played, minutes: 10 })).status).toBe(204);
    expect((await tell({ id: RUN, ...played })).status).toBe(204);
    expect((await tell({ id: "fedcba9876543210", ...played, players: 5, minutes: 20 })).status).toBe(204); // prettier-ignore
    // It goes on: not in the report yet.
    expect((await report()).sessions).toEqual([]);
    service.time += 4 * HOUR;
    const { sessions, months } = await report();
    expect(sessions).toEqual([
      {
        ...{ start: at(DAY), month: at(DAY).slice(0, 7), kind: "play", seats: 5 },
        ...{ players: 5, minutes: 150, floor: 6, runs: 4, won: 0 },
      },
    ]);
    const totals = totalsOf(months, "2027");
    expect(totals).toMatchObject({
      ...{ "played.n": 1, "played.players": 5, "played.seats": 5, "played.minutes": 150 },
      ...{ "reached.6": 1, "fell.4": 2, "browser.chrome": 6, "played.slowFrames": 2 },
    });
    expect(totals["played.wonOnce"]).toBeUndefined();
    // As much is known once the booking is forgotten, but for the single session.
    await service.database.atomically((tx) => {
      for (const { id } of tx.bookings()) tx.deleteBooking(id, service.time);
    });
    const later = await report();
    expect(later.sessions).toEqual([]);
    expect(totalsOf(later.months, "2027")).toEqual(totals);
  });

  it("are taken from the first who join early on, and not before", async () => {
    const { tell } = await booked();
    service.time = Date.parse(at(DAY)) - 11 * 60_000;
    expect((await tell({ id: RUN, ...played, minutes: 0 })).status).toBe(404);
    service.time = Date.parse(at(DAY)) - 10 * 60_000;
    expect((await tell({ id: RUN, ...nothingPlayed(), players: 2 })).status).toBe(204);
    // Nothing of that counts against the session: the run is played in its booked time.
    service.time = Date.parse(at(DAY)) + 2 * HOUR;
    expect((await tell({ id: RUN, ...played, minutes: 110 })).status).toBe(204);
    service.time += 4 * HOUR;
    expect((await report()).sessions).toMatchObject([{ players: 4, minutes: 110 }]);
  });

  it("come from the game server only, in order, and for a session that there is", async () => {
    const { code, token, tell } = await booked();
    const good = { id: RUN, ...played };
    expect((await tell(good, "another")).status).toBe(404);
    expect((await service.ask("POST", `/session/${code}/played`, good, token)).status).toBe(404);
    expect((await tell({ ...good, id: "x" })).status).toBe(400);
    expect((await tell({ ...good, players: 99 })).status).toBe(400);
    const other = await service.ask("POST", "/session/ABCDEFGH/played", good, undefined, {
      "X-Server-Key": SERVER_KEY,
    });
    expect(other).toEqual({ status: 404, body: { error: "no-booking" } });
    // No more than a few runs of the server, and nothing long after the end.
    for (let i = 0; i < 9; i++) await tell({ ...good, id: `${i}${RUN}` });
    const [kept] = await service.database.atomically((tx) => tx.bookings());
    expect(Object.keys(kept!.played!)).toHaveLength(4);
    service.time += 2 * DAY;
    expect((await tell(good)).status).toBe(404);
  });

  it("of a run are kept, however often the server was started again in the lobby", async () => {
    const { tell } = await booked();
    const lobby = { ...nothingPlayed(), players: 2 };
    const kept = async () => {
      const [booking] = await service.database.atomically((tx) => tx.bookings());
      return Object.keys(booking!.played!);
    };
    const id = (i: number) => `${i}${RUN}`;
    for (let i = 0; i < 4; i++) await tell({ id: id(i), ...lobby });
    await tell({ id: RUN, ...played });
    expect(await kept()).toHaveLength(4);
    expect(await kept()).toContain(RUN);
    // Neither the lobbies after it nor other runs push it out.
    for (let i = 4; i < 9; i++) await tell({ id: id(i), ...lobby });
    expect(await kept()).toContain(RUN);
    for (let i = 1; i < 9; i++) await tell({ id: id(i), ...played });
    expect(await kept()).toHaveLength(4);
    expect(await kept()).toContain(RUN);
  });

  it("leave out how the computer did where one player was alone", async () => {
    const { tell } = await booked();
    expect((await tell({ id: RUN, ...played, players: 1 })).status).toBe(204);
    const [booking] = await service.database.atomically((tx) => tx.bookings());
    expect(booking!.played![RUN]).toMatchObject({
      ...{ players: 1, minutes: 130, measured: 0, loadSeconds: 0, slowLoads: 0, slowFrames: 0 },
      browsers: {},
    });
  });

  it("arrive as the game server sends them", async () => {
    const { code } = await booked();
    const store = accountPlayed(`${service.url}/`, SERVER_KEY);
    expect(await store(code, RUN, played)).toBe(true);
    expect(await store("ABCDEFGH", RUN, played)).toBe(false);
    const [booking] = await service.database.atomically((tx) => tx.bookings());
    expect(booking!.played).toEqual({ [RUN]: played });
  });

  it("give the lead the result once the time is over, until the account is deleted", async () => {
    const { token, tell } = await booked();
    const own = async () =>
      (await service.ask("GET", "/account", undefined, token)).body.bookings[0] as BookingView;
    // An older game server tells no bosses, quests and secrets.
    await tell({ id: RUN, ...played });
    expect(await own()).not.toHaveProperty("result");
    service.time += 4 * HOUR;
    expect((await own()).result).toEqual({ floor: 6, won: false, minutes: 130, players: 4 });
    // After a restart that has lost the counts so far.
    const later = { ...played, floor: 9, won: 1, bosses: 3, quests: 1, secrets: 5, minutes: 20 };
    await tell({ id: "fedcba9876543210", ...later });
    const result = { floor: 9, won: true, minutes: 150, players: 4 };
    expect((await own()).result).toEqual({ ...result, bosses: 3, quests: 1, secrets: 5 });
    // The operator's sums have nothing new in them.
    const totals = totalsOf((await report()).months, "2027");
    expect(Object.keys(totals).filter((key) => /boss|quests$|secret/.test(key))).toEqual([]);
    expect((await service.ask("DELETE", "/account?credit=none", undefined, token)).status).toBe(
      204,
    );
    const data = await service.database.atomically((tx) => [tx.bookings(), tx.reports()]);
    expect(JSON.stringify(data)).not.toContain("secrets");
  });

  it("are no result where nobody played, or for a session that did not take place", async () => {
    const { token } = await booked();
    const own = async () => {
      const { body } = await service.ask("GET", "/account", undefined, token);
      return body.bookings as BookingView[];
    };
    service.time += 4 * HOUR;
    expect((await own())[0]).toMatchObject({ state: "over", result: null });
    const asked = { kind: "trial", start: at(3 * DAY) };
    const { body } = await service.ask("POST", "/bookings", asked, token);
    await service.ask("DELETE", `/bookings/${body.id}?credit=back`, undefined, token);
    const cancelled = (await own()).find(({ state }) => state === "cancelled");
    expect(cancelled).toBeDefined();
    expect(cancelled).not.toHaveProperty("result");
  });

  it("are not in what the lead sees, and given up first for want of room", async () => {
    const { token, tell } = await booked();
    await tell({ id: RUN, ...played });
    const own = await service.ask("GET", "/account", undefined, token);
    expect(JSON.stringify(own.body)).not.toContain("played");
    const [booking] = await service.database.atomically((tx) => tx.bookings());
    const data = emptyData();
    data.bookings.set(booking!.id, booking!);
    expect(shedPlayed(data)).toBe(true);
    expect(data.bookings.get(booking!.id)!.played).toBeUndefined();
    expect(shedPlayed(data)).toBe(false);
  });
});
