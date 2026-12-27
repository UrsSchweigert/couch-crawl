/** What was paid for a session that failed through our fault comes back once, and never twice (#129). */
import { nothingPlayed, totalsOf, type Report } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import type { Booking } from "../src/database";
import { DAY, HOUR, OPERATOR, SERVER_KEY, at, testService } from "./helpers";

const LEAD = "lead@example.test";
const MINUTE = 60_000;
const SORRY = "We are sorry: your Wickwardens session failed";
const PLAY = { kind: "play", size: "small", start: at(DAY) };

function kit(service: ReturnType<typeof testService>) {
  const ofLead = (token: string, method: string, path: string, body?: unknown) =>
    service.ask(method, path, body, token);
  const k = {
    /** Booked, and paid by hand. */
    async paid(asked: object = PLAY) {
      await service.open(3);
      const token = await service.signIn(LEAD);
      const { body } = await service.confirmed(token, asked);
      if (body.state === "awaiting-payment")
        await service.asOperator("POST", "/operator/paid", { booking: body.id });
      const kept = await k.kept(body.id as string);
      return { token, id: kept.id, code: kept.code };
    },
    kept: async (id: string): Promise<Booking> =>
      (await service.database.atomically((tx) => tx.bookings())).find((b) => b.id === id)!,
    /** Its booked time goes by, with the timer every 5 minutes. */
    async goBy({ id, code }: { id: string; code: string }, away: [number, number], came = true) {
      const { start, kind } = await k.kept(id);
      for (let minute = -10; minute < (kind === "trial" ? 60 : 240); minute += 5) {
        service.time = start + minute * MINUTE;
        const up = !(minute >= away[0] && minute <= away[1]);
        await service.watch(up);
        // The game server asks for the session as soon as somebody opens it there.
        if (came && up && minute >= 0) {
          const key = { "X-Server-Key": SERVER_KEY };
          await service.ask("GET", `/session/${code}`, undefined, undefined, key);
        }
        if (came && minute === away[0] + 5) await service.ask("GET", `/link/${code}`);
      }
    },
    /** Half an hour after its end. */
    async over(id: string) {
      const { start, kind } = await k.kept(id);
      service.time = start + (kind === "trial" ? 1 : 4) * HOUR + 30 * MINUTE;
      await service.watch(undefined);
    },
    account: async (token: string) => (await ofLead(token, "GET", "/account")).body,
    mails: () => service.mails.filter((m) => m.address === LEAD).map((m) => m.mail),
    sorry: () => k.mails().filter(({ subject }) => subject === SORRY),
    look: async () =>
      (await service.asOperator("GET", "/operator/bookings")).body.bookings[0].look as unknown,
    settle: (booking: unknown, back: unknown, given?: unknown) =>
      service.asOperator("POST", "/operator/failed", { booking, back, given }),
  };
  return k;
}

describe("a session that failed through our fault", () => {
  const service = testService({ shop: false });
  const k = kit(service);

  it("brings everything back as credit once, with a mail that offers the money", async () => {
    const one = await k.paid();
    await k.goBy(one, [0, 240]);
    // Not before it is over: they could still win.
    expect((await k.account(one.token)).credits.small).toBe(0);
    await k.over(one.id);
    const { credits, bookings } = await k.account(one.token);
    expect(credits.small).toBe(1);
    expect(bookings[0]).toMatchObject({ state: "failed", exchange: 9900 });
    expect(bookings[0].history.at(-1)).toMatchObject({ what: "failed", credit: true });
    expect(bookings[0].history.at(-1)).not.toHaveProperty("by");
    const [mail] = k.sorry();
    expect(mail!.text).toContain("could not be reached for at least 235 minutes");
    expect(mail!.text).toContain("What was paid is back in your account as credit.");
    expect(mail!.text).toContain("You can have 99.00 EUR as money instead");
    // Again and again, and with a second timer at the same moment.
    await Promise.all([service.watch(false), service.watch(undefined)]);
    service.time += DAY;
    await service.watch(true);
    expect((await k.account(one.token)).credits.small).toBe(1);
    expect(k.sorry()).toHaveLength(1);
    expect(await k.look()).toBeUndefined();
  });

  it("can be had as money instead, then without the credit", async () => {
    const one = await k.paid();
    await k.goBy(one, [0, 240]);
    await k.over(one.id);
    const take = () => service.ask("POST", `/bookings/${one.id}/money`, undefined, one.token);
    expect((await take()).status).toBe(200);
    expect((await take()).status).toBe(409);
    const { credits, bookings } = await k.account(one.token);
    expect(credits.small).toBe(0);
    expect(bookings[0].refund).toMatchObject({ cents: 9900, percent: 100 });
    expect(k.sorry().at(-1)!.text).toContain("You get back 99.00 EUR, the way you paid");
  });

  it("brings a credit back as a credit, and no offer of money", async () => {
    await service.open(3);
    const token = await service.signIn(LEAD);
    await service.grant(LEAD, "small");
    const { body } = await service.confirmed(token, PLAY);
    const { id, code } = await k.kept(body.id);
    const before = (await k.account(token)).credits.small as number;
    await k.goBy({ id, code }, [0, 240]);
    await k.over(id);
    const { credits, bookings } = await k.account(token);
    expect(credits.small).toBe(before + 1);
    expect(bookings[0]).not.toHaveProperty("exchange");
    expect(k.sorry()[0]!.text).not.toContain("as money instead");
  });

  it("is in the reports: not sold, given back, and with what failed", async () => {
    const one = await k.paid();
    await k.goBy(one, [60, 240]);
    await k.over(one.id);
    const totals = async () => {
      const { months } = (await service.asOperator("GET", "/operator/reports")).body as Report;
      return totalsOf(months, "2027");
    };
    const all = await totals();
    expect(all).toMatchObject({ "requests.play.failed": 1, "returned.n": 1, "returned.eur": 99 });
    expect(all["sessions.n"]).toBeUndefined();
    expect(all["requests.play.done"]).toBeUndefined();
    await service.database.atomically((tx) => tx.deleteBooking(one.id, service.time));
    expect(await totals()).toEqual(all);
  });

  it("is over for whoever opens its link later", async () => {
    const one = await k.paid();
    await k.goBy(one, [0, 240]);
    await k.over(one.id);
    expect((await service.ask("GET", `/link/${one.code}`)).body).toEqual({ error: "link-over" });
  });

  it("invites to another trial if it was one", async () => {
    const one = await k.paid({ kind: "trial", start: at(DAY) });
    await k.goBy(one, [0, 60]);
    await k.over(one.id);
    await service.watch(undefined);
    const { credits, bookings } = await k.account(one.token);
    expect(bookings[0].state).toBe("failed");
    expect(Object.values(credits as Record<string, number>).every((n) => n === 0)).toBe(true);
    const sorry = k.mails().filter(({ subject }) => subject.includes("free trial"));
    expect(sorry).toHaveLength(1);
    expect(sorry[0]!.text).toContain("ask for another free trial");
    expect(sorry[0]!.text).not.toMatch(/credit|EUR/);
  });
});

describe("while the game server does not answer us but tells of the game", () => {
  const service = testService({ shop: false });
  const k = kit(service);

  it("nothing comes back by itself: the team has played", async () => {
    const one = await k.paid();
    const { start } = await k.kept(one.id);
    for (let minute = -10; minute < 240; minute += 5) {
      service.time = start + minute * MINUTE;
      await service.watch(minute < 60 || minute > 100);
      if (minute === 70) await service.ask("GET", `/link/${one.code}`);
      if (minute < 0 || minute % 10 !== 0) continue;
      const told = { id: "0123456789abcdef", ...nothingPlayed(), players: 4, runs: 1, floor: 2 };
      const { status } = await service.ask(
        "POST",
        `/session/${one.code}/played`,
        { ...told, minutes: minute, ended: false },
        undefined,
        { "X-Server-Key": SERVER_KEY },
      );
      expect(status).toBe(204);
    }
    await k.over(one.id);
    expect((await k.account(one.token)).credits.small).toBe(0);
    expect(k.sorry()).toEqual([]);
    expect(await k.look()).toMatchObject({ doubts: ["maybe", "spoke"] });
  });

  it("a picture says so too", async () => {
    const one = await k.paid();
    service.time = Date.parse(at(DAY)) + 5 * MINUTE;
    await service.watch(false);
    const key = { "X-Server-Key": SERVER_KEY };
    await service.ask("POST", `/session/${one.code}/pictures`, {}, undefined, key);
    expect((await k.kept(one.id)).looks).toMatchObject({ up: false, heard: true });
  });
});

describe("a mail that was cut off", () => {
  const service = testService({ shop: false });
  const k = kit(service);

  it("goes out with the timer, once", async () => {
    const one = await k.paid();
    await k.goBy(one, [0, 240]);
    await k.over(one.id);
    expect(await k.kept(one.id)).not.toHaveProperty("toTell");
    expect(k.sorry()).toHaveLength(1);
    // As if the function had ended between the credit and the mail.
    await service.database.atomically((tx) => {
      const found = tx.bookings().find(({ id }) => id === one.id)!;
      tx.putBooking({ ...found, toTell: { id: "failed", at: service.time, held: ["small"] } });
    });
    // Another call may be sending it just now.
    service.time += MINUTE - 1;
    await service.watch(undefined);
    expect(k.sorry()).toHaveLength(1);
    service.time += 1;
    await service.watch(undefined);
    await service.watch(undefined);
    expect(k.sorry()).toHaveLength(2);
    expect(k.sorry()[1]!.text).toContain("You can have 99.00 EUR as money instead");
    expect((await k.account(one.token)).credits.small).toBe(1);
  });
});

describe("nothing comes back by itself", () => {
  const service = testService({ shop: false });
  const k = kit(service);
  const quiet = async (token: string) => {
    expect((await k.account(token)).credits.small).toBe(0);
    expect(k.sorry()).toEqual([]);
  };

  it("when nobody came, or all went well", async () => {
    const one = await k.paid();
    await k.goBy(one, [999, 999], false);
    await k.over(one.id);
    await quiet(one.token);
    expect(await k.look()).toBeUndefined();
    expect((await k.account(one.token)).bookings[0].state).toBe("over");
  });

  it("when the lead or we cancelled it: that has brought it back already", async () => {
    const one = await k.paid();
    await k.goBy(one, [0, 240]);
    const cancelled = await service.asOperator("DELETE", `/operator/bookings/${one.id}`);
    expect(cancelled.status).toBe(200);
    await k.over(one.id);
    expect((await k.account(one.token)).credits.small).toBe(1);
    expect((await k.account(one.token)).bookings[0].state).toBe("cancelled");
    expect(k.sorry()).toEqual([]);
    expect((await k.settle(one.id, true)).status).toBe(409);
    expect((await k.account(one.token)).credits.small).toBe(1);
  });

  it("when the team won before the server went, or the lead ended it", async () => {
    const one = await k.paid();
    const tell = (more: object) =>
      service.ask(
        "POST",
        `/session/${one.code}/played`,
        { id: "0123456789abcdef", ...nothingPlayed(), players: 4, runs: 1, floor: 10, ...more },
        undefined,
        { "X-Server-Key": SERVER_KEY },
      );
    service.time = Date.parse(at(DAY)) + HOUR;
    expect((await tell({ ended: true })).status).toBe(204);
    await k.goBy(one, [120, 200]);
    await k.over(one.id);
    await quiet(one.token);
    expect(await k.look()).toEqual({ doubts: ["ended"], away: [80, 90] });
    // Told late, but in time for a word about it.
    expect((await tell({ won: 1 })).status).toBe(204);
    expect((await k.kept(one.id)).signs).toMatchObject({ won: true, ended: true });
  });

  it("when the operator has given a credit for it by hand", async () => {
    const one = await k.paid();
    await k.goBy(one, [0, 240]);
    await service.grant(LEAD, "small");
    await k.over(one.id);
    expect((await k.account(one.token)).credits.small).toBe(1);
    expect(await k.look()).toMatchObject({ doubts: ["given", "not-opened"] });
  });

  it("when it is given a new time: what was seen of the old one is forgotten", async () => {
    const one = await k.paid();
    service.time = Date.parse(at(DAY)) - 5 * MINUTE;
    await service.watch(false);
    expect((await k.kept(one.id)).looks).toBeDefined();
    await service.asOperator("PUT", `/operator/bookings/${one.id}`, { start: at(2 * DAY) });
    expect(await k.kept(one.id)).not.toHaveProperty("looks");
  });
});

describe("one that is not clear", () => {
  const service = testService({ shop: false });
  const k = kit(service);
  async function unclear() {
    const one = await k.paid();
    await k.goBy(one, [60, 80]);
    await k.over(one.id);
    return one;
  }

  it("waits for the operator, who gives it back once", async () => {
    const one = await unclear();
    expect(await k.look()).toEqual({ doubts: ["maybe"], away: [20, 30] });
    // The lead sees nothing of that.
    expect((await k.account(one.token)).bookings[0]).not.toHaveProperty("look");
    const both = await Promise.all([k.settle(one.id, true), k.settle(one.id, true)]);
    expect(both.map(({ status }) => status).sort()).toEqual([200, 409]);
    const { credits, bookings } = await k.account(one.token);
    expect(credits.small).toBe(1);
    expect(bookings[0].history.at(-1)).toMatchObject({ what: "failed", by: "us", credit: true });
    // Not a word about minutes that are not certain.
    expect(k.sorry()).toHaveLength(1);
    expect(k.sorry()[0]!.text).not.toContain("minutes");
    await service.watch(undefined);
    expect((await k.account(one.token)).credits.small).toBe(1);
  });

  it("is not given back on top of a credit that the operator has not seen there", async () => {
    const one = await unclear();
    service.time += HOUR;
    await service.grant(LEAD, "small");
    expect((await k.settle(one.id, true)).body).toEqual({ error: "given" });
    expect((await k.account(one.token)).credits.small).toBe(1);
    const look = (await k.look()) as { doubts: string[]; given: number };
    expect(look).toMatchObject({ doubts: ["maybe", "given"], given: service.time });
    // One more since the panel was drawn.
    service.time += MINUTE;
    await service.grant(LEAD, "small");
    expect((await k.settle(one.id, true, look.given)).status).toBe(409);
    expect((await k.settle(one.id, true, service.time)).status).toBe(200);
    expect((await k.account(one.token)).credits.small).toBe(3);
  });

  it("nor after money was entered as paid back", async () => {
    const one = await unclear();
    service.time += HOUR;
    const correction = { id: "0".repeat(32), day: "2027-01-05", cents: -9900, why: "paid-back" };
    const { status } = await service.asOperator("POST", "/operator/corrections", correction);
    expect(status).toBeLessThan(300);
    expect((await k.settle(one.id, true)).body).toEqual({ error: "given" });
    expect((await k.settle(one.id, false)).status).toBe(200);
  });

  it("says nothing of minutes in the mail if the game server spoke in that time", async () => {
    const one = await k.paid();
    await k.goBy(one, [0, 240]);
    await service.database.atomically((tx) => {
      const found = tx.bookings().find(({ id }) => id === one.id)!;
      tx.putBooking({ ...found, looks: { ...found.looks!, spoke: true } });
    });
    await k.over(one.id);
    expect(await k.look()).toMatchObject({ doubts: ["spoke", "not-opened"], away: [235, 240] });
    expect((await k.settle(one.id, true)).status).toBe(200);
    expect(k.sorry()).toHaveLength(1);
    expect(k.sorry()[0]!.text).not.toContain("minutes");
  });

  it("or says that nothing comes back, once", async () => {
    const one = await unclear();
    expect((await k.settle(one.id, false)).status).toBe(200);
    expect(await k.look()).toBeUndefined();
    expect((await k.settle(one.id, true)).status).toBe(409);
    await service.watch(undefined);
    expect((await k.account(one.token)).credits.small).toBe(0);
    expect(k.sorry()).toEqual([]);
  });

  it("is for the operator alone, and for right words", async () => {
    const one = await unclear();
    const body = { booking: one.id, back: true };
    expect((await service.ask("POST", "/operator/failed", body, one.token)).status).toBe(403);
    expect((await k.settle(one.id, "yes")).status).toBe(400);
    expect((await k.settle("none", true)).status).toBe(404);
    expect(service.mails.filter((m) => m.address === OPERATOR && m.mail.subject === SORRY)).toEqual(
      [],
    );
  });
});

describe("one paid through Stripe", () => {
  const service = testService({ stripe: true });
  const k = kit(service);
  const withBill = (id: string, more: object) =>
    service.database.atomically((tx) =>
      tx.putBill({
        ...{ id: "bill", booking: id, service: "2027-01-05", products: ["small"], cents: 9900 },
        ...{ made: 0, due: 0, wanted: "open", state: "paid", paid: 1, came: "paid" },
        ...more,
      }),
    );
  async function booked() {
    await service.open(3);
    const token = await service.signIn(LEAD);
    await service.grant(LEAD, "small");
    const { body } = await service.confirmed(token, PLAY);
    return { token, id: body.id as string, code: (await k.kept(body.id)).code };
  }

  it("brings nothing more back once its money went back or is disputed", async () => {
    const one = await booked();
    await withBill(one.id, { dispute: "needs_response" });
    await k.goBy(one, [0, 240]);
    await k.over(one.id);
    expect(await k.look()).toMatchObject({ doubts: ["money-back", "not-opened"], spent: true });
    expect((await k.settle(one.id, true)).body).toEqual({ error: "money-back" });
    expect((await k.account(one.token)).credits.small).toBe(0);
    await withBill(one.id, { refunded: 9900 });
    expect((await k.settle(one.id, true)).status).toBe(409);
    // The bank has decided for us: then it can be given back after all.
    await withBill(one.id, { dispute: "won" });
    expect((await k.settle(one.id, true)).status).toBe(200);
    expect((await k.account(one.token)).credits.small).toBe(1);
  });
});
