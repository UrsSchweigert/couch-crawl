import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { emptyData, shedHistory, type Booking } from "../src/database";
import { DynamoDatabase, MAX_STATE_BYTES, type Stored } from "../src/dynamo";
import { historyView } from "../src/history";
import { MAX_HISTORY } from "../src/limits";
import { at, DAY, HOUR, START, testService } from "./helpers";

const EMAIL = "lead@example.test";
const PLAY = { kind: "play", size: "small" };

describe("the history of a booking", () => {
  const service = testService();

  async function lead(email = EMAIL) {
    const token = await service.signIn(email);
    const ask = (method: string, path: string, body?: unknown) =>
      service.ask(method, path, body, token);
    const booking = async () => (await ask("GET", "/account")).body.bookings[0];
    return {
      ask,
      booking,
      book: async (asked: object) => (await ask("POST", "/bookings", asked)).body,
    };
  }
  const answer = (what: string, booking: string) =>
    service.asOperator("POST", `/operator/${what}`, { booking });
  const now = () => new Date(service.time).toISOString();
  /** Some time goes by between two steps. */
  const later = () => ((service.time += HOUR), now());

  it("says who did what and when, to the lead and the operator alike", async () => {
    await service.open();
    const a = await lead();
    const asked = now();
    const { id, history } = await a.book({ ...PLAY, start: at(4 * DAY) });
    const steps: object[] = [{ at: asked, what: "requested", start: at(4 * DAY) }];
    expect(history).toEqual(steps);

    steps.push({ at: later(), what: "confirmed", start: at(4 * DAY), due: 99 });
    await answer("confirm", id);
    steps.push({ at: later(), what: "paid" });
    await answer("paid", id);
    steps.push({ at: later(), what: "moved", by: "lead", start: at(5 * DAY) });
    await a.ask("PUT", `/bookings/${id}`, { start: at(5 * DAY) });
    steps.push({ at: later(), what: "confirmed", start: at(5 * DAY) });
    await answer("confirm", id);
    const moved = { what: "moved", by: "us", start: at(6 * DAY), money: 100 };
    const at48 = () => new Date(service.time + 48 * HOUR).toISOString();
    steps.push({ at: later(), ...moved, freeUntil: at48() });
    await service.asOperator("PUT", `/operator/bookings/${id}`, { start: at(6 * DAY) });
    steps.push({ at: later(), what: "cancelled", by: "lead", start: at(6 * DAY), credit: true });
    await a.ask("DELETE", `/bookings/${id}`);

    expect((await a.booking()).history).toEqual(steps);
    const theirs = await service.asOperator("GET", "/operator/bookings");
    expect(theirs.body.bookings[0].history).toEqual(steps);
  });

  it("tells a payment by credit, a refusal and a cancellation by us", async () => {
    await service.open(3);
    const a = await lead();
    await service.grant(EMAIL, "small");
    const covered = await a.book({ ...PLAY, start: at(DAY) });
    const confirmed = await answer("confirm", covered.id);
    expect(confirmed.body.history.at(-1)).toMatchObject({ what: "confirmed", credit: true });
    expect(confirmed.body.history.at(-1)).not.toHaveProperty("due");
    const gone = await service.asOperator("DELETE", `/operator/bookings/${covered.id}`);
    expect(gone.body.history.at(-1)).toMatchObject({ what: "cancelled", by: "us", credit: true });
    const { id } = await a.book({ kind: "trial", start: at(2 * DAY) });
    const refused = (await answer("decline", id)).body.history;
    expect(refused.at(-1)).toEqual({ at: now(), what: "declined", start: at(2 * DAY) });
  });

  it("lets a request lapse at its start, whenever somebody looks", async () => {
    await service.open();
    const a = await lead();
    await a.book({ kind: "trial", start: at(DAY) });
    service.time = START + DAY + 5 * HOUR;
    const { state, history } = await a.booking();
    expect(state).toBe("lapsed");
    expect(history.at(-1)).toEqual({ at: at(DAY), what: "lapsed", start: at(DAY) });
  });

  it("keeps the request and the newest of many steps", async () => {
    await service.open();
    const a = await lead();
    const { id } = await a.book({ kind: "trial", start: at(DAY) });
    for (let i = 0; i < MAX_HISTORY + 5; i++) {
      const start = at(DAY + (i % 2) * HOUR);
      expect((await service.asOperator("PUT", `/operator/bookings/${id}`, { start })).status).toBe(
        200,
      );
      service.time += 1000;
    }
    const { history } = await a.booking();
    expect(history).toHaveLength(MAX_HISTORY);
    expect(history[0].what).toBe("requested");
    expect(history.at(-1).at).toBe(new Date(service.time - 1000).toISOString());
  });

  it("goes with the account", async () => {
    await service.open();
    const a = await lead();
    await a.book({ kind: "trial", start: at(DAY) });
    expect(service.database.dump()).toContain('"history"');
    await a.ask("DELETE", "/account");
    expect(service.database.dump()).not.toContain('"history"');
  });

  it("goes on from what is known of a booking from before", async () => {
    await service.open();
    const a = await lead();
    const asked = service.time;
    const { id } = await a.book({ kind: "trial", start: at(DAY) });
    // As it was stored before there were histories.
    await service.database.atomically((tx) => {
      const old = tx.bookings()[0]!;
      delete old.history;
      tx.putBooking(old);
    });
    const requested = { at: new Date(asked).toISOString(), what: "requested", start: at(DAY) };
    expect((await a.booking()).history).toEqual([requested]);
    // The word that it is about to lapse does not lose the time of the request.
    service.time = START + 12 * HOUR;
    await service.sweep();
    expect((await a.booking()).history).toEqual([requested]);
    await answer("confirm", id);
    expect((await a.booking()).history).toEqual([
      requested,
      { at: now(), what: "confirmed", start: at(DAY) },
    ]);
  });
});

describe("a booking without a history", () => {
  const old = (more: Partial<Booking>): Booking => ({
    ...{ id: "a", email: EMAIL, kind: "trial", start: START, code: "ABCDE", held: [] },
    state: "requested",
    ...more,
  });
  const since = START - DAY;

  it("shows only what is certain, and times only where they are known", () => {
    const asked = { what: "requested", at: at(-DAY), start: at(0) };
    expect(historyView(old({ since }))).toEqual([asked]);
    expect(historyView(old({}))).toEqual([{ what: "requested" }]);
    // Moved, by whom is not known.
    expect(historyView(old({ since, noticed: false }))).toEqual([
      { what: "requested" },
      { what: "moved", at: at(-DAY), start: at(0) },
    ]);
    // Moved or not before we wrote that it is about to lapse: nobody knows.
    expect(historyView(old({ since, noticed: true }))).toEqual([{ what: "requested" }]);
    // The time is that of the confirmation, or of a move after it.
    expect(historyView(old({ since, noticed: false, state: "booked" }))).toEqual([
      { what: "requested" },
      { what: "confirmed" },
    ]);
    const unpaid = old({ kind: "play", size: "small", state: "awaiting-payment" });
    expect(historyView(unpaid)[1]).toMatchObject({ what: "confirmed", due: expect.any(Number) });
    expect(historyView(old({ since, state: "declined" }))).toEqual([asked, { what: "declined" }]);
    expect(historyView(old({ state: "lapsed" }))).toEqual([
      { what: "requested" },
      { what: "lapsed", at: at(0) },
    ]);
  });
});

describe("a store without room", () => {
  const booking = (id: string, state: Booking["state"], start = START): Booking => ({
    ...{ id, email: EMAIL, kind: "trial", start, code: id, state, held: [] },
    history: Array.from({ length: MAX_HISTORY }, (_, i) => ({
      at: START + Math.floor(Math.abs(Math.sin(i * 7919 + start)) * 1e9),
      what: "moved",
    })),
  });

  it("lets those of the past go first", () => {
    const data = emptyData();
    const all = [
      booking("next", "requested", START + DAY),
      booking("gone", "cancelled", START + 2 * DAY),
      booking("old", "declined", START - DAY),
    ];
    for (const b of all) data.bookings.set(b.id, b);
    const left = () => [...data.bookings.values()].filter((b) => b.history).map((b) => b.id);
    expect(shedHistory(data)).toBe(true);
    expect(left()).toEqual(["next"]);
    expect(shedHistory(data)).toBe(true);
    expect(left()).toEqual([]);
    expect(shedHistory(data)).toBe(false);
    expect(data.bookings.size).toBe(3);
  });

  it("writes a booking without its history rather than not at all", async () => {
    let kept: Stored | undefined;
    const database = new DynamoDatabase({
      get: () => Promise.resolve(kept),
      write: (state) => ((kept = state), Promise.resolve(true)),
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Hardly to be compressed, and full but for some hundred bytes.
    const noise = (length: number): string => {
      let text = "";
      for (let i = 1; text.length < length; i++) text += Math.sin(i).toString(36).slice(4, 10);
      return text.slice(0, length);
    };
    const some = MAX_STATE_BYTES / 2;
    const share = gzipSync(noise(some)).length / some;
    const length = Math.floor((MAX_STATE_BYTES - 1000) / share);
    await database.atomically((tx) => tx.doom(noise(length), 0));
    expect(kept!.data.length).toBeGreaterThan(MAX_STATE_BYTES - 2000);
    const ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
    await database.atomically((tx) => {
      ids.forEach((id, i) => tx.putBooking(booking(id, "requested", START + i * DAY)));
    });
    const found = await database.atomically((tx) => tx.bookings());
    expect(found.map((b) => b.id)).toEqual(ids);
    expect(found.filter((b) => b.history).length).toBeLessThan(ids.length);
    vi.restoreAllMocks();
  });
});
