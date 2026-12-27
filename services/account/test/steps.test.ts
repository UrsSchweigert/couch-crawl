/** What comes back when a paid session is cancelled, step by step (#115). */
import { MONEY_BACK, cancelSteps, noCredits, timesFor, totalsOf } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { spendCredit } from "../src/prices";
import { dueDay } from "../src/refunds";
import { endOfDay } from "../src/times";
import { DAY, HOUR, START, at, testService } from "./helpers";

const service = testService({ shop: false });
const EMAIL = "lead@example.test";
const refused = (error: string) => ({ status: 409, body: { error } });
const FAR = 40 * DAY;
/** Confirmed on 4 January 2027 in Germany: the 18th counts as a whole. */
const DAYS_END = Date.parse("2027-01-18T22:59:59Z");

const operator = (method: string, path: string, body?: unknown) =>
  service.asOperator(method, `/operator/${path}`, body);
const refunds = async () => (await operator("GET", "bookings")).body.refunds;
const last = () => service.mails.filter((m) => m.address === EMAIL).at(-1)!.mail.text;
const totals = async () => totalsOf((await operator("GET", "reports")).body.months, "2027");

async function lead() {
  await service.open(9);
  let token = await service.signIn(EMAIL);
  const ask = (method: string, path: string, body?: unknown) =>
    service.ask(method, path, body, token);
  const account = async () => (await ask("GET", "/account")).body;
  const booking = async (id: string) =>
    (await account()).bookings.find((b: { id: string }) => b.id === id);
  const confirm = (id: string) => operator("POST", "confirm", { booking: id });
  const request = async (start: number, more: object = {}): Promise<string> =>
    (await ask("POST", "/bookings", { kind: "play", size: "small", start: at(start), ...more }))
      .body.id;
  return {
    ...{ ask, account, booking, confirm, request },
    paid: async (start: number, more: object = {}): Promise<string> => {
      const id = await request(start, more);
      await confirm(id);
      await operator("POST", "paid", { booking: id });
      return id;
    },
    step: async (id: string) => (await booking(id)).back?.step,
    cancel: (id: string, told?: string) =>
      ask("DELETE", `/bookings/${id}${told ? `?credit=${told}` : ""}`),
    credits: async () => (await account()).credits,
    /** Moves the clock; a sign-in lasts 30 days. */
    at: async (time: number) => {
      service.time = time - 2 * 61_000;
      service.operator = await service.signIn("boss@example.test");
      token = await service.signIn(EMAIL);
      service.time = time;
    },
  };
}

describe("the steps", () => {
  it("are everything, 80%, a credit, nothing, each to its last moment", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    const start = START + FAR;
    const steps: [until: number, step: string][] = [
      [DAYS_END, "full"],
      [start - 48 * HOUR, "part"],
      [start - 24 * HOUR, "credit"],
    ];
    expect((await a.booking(id)).cancelTimes).toEqual({
      full: new Date(DAYS_END).toISOString(),
      money: at(FAR - 48 * HOUR),
      credit: at(FAR - 24 * HOUR),
    });
    const after = ["part", "credit", "none"];
    for (const [index, [until, step]] of steps.entries()) {
      await a.at(until);
      expect(await a.step(id)).toBe(step);
      service.time += 1;
      expect(await a.step(id)).toBe(after[index]);
    }
    expect(await a.booking(id)).toMatchObject({ late: true, back: { step: "none" } });
  });

  it("have no 80% when the start comes before the 14 days are over", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY);
    service.time = START + 5 * DAY - 48 * HOUR;
    expect(await a.step(id)).toBe("full");
    service.time += 1;
    expect(await a.step(id)).toBe("credit");
  });

  it("know the end of a day in Germany, in winter and in summer", () => {
    expect(endOfDay("2027-01-18")).toBe(DAYS_END);
    expect(endOfDay("2027-07-01")).toBe(Date.parse("2027-07-01T21:59:59Z"));
    expect(endOfDay("2027-03-28")).toBe(Date.parse("2027-03-28T21:59:59Z"));
    expect(endOfDay("2027-10-31")).toBe(Date.parse("2027-10-31T22:59:59Z"));
  });

  it("count days of the calendar, also when the clocks change", async () => {
    const a = await lead();
    // 23:30 in Germany, a week before the summer time.
    await a.at(Date.parse("2027-03-20T22:30:00Z"));
    const id = await a.paid(120 * DAY);
    expect((await a.booking(id)).cancelTimes.full).toBe("2027-04-03T21:59:59.000Z");
    await a.cancel(id, "money");
    expect((await a.booking(id)).refund.by).toBe("2027-04-03");
    // 00:30, a week before the winter time.
    expect(dueDay(Date.parse("2027-10-24T22:30:00Z"))).toBe("2027-11-08");
  });

  it("count the days from the first confirmation: a new time does not start them anew", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.at(DAYS_END - DAY);
    await a.ask("PUT", `/bookings/${id}`, { start: at(FAR + DAY) });
    expect(await a.step(id)).toBe("full");
    await a.confirm(id);
    service.time = DAYS_END + 1;
    expect(await a.step(id)).toBe("part");
    expect((await a.booking(id)).cancelTimes.full).toBe(new Date(DAYS_END).toISOString());
  });
});

describe("cancelling", () => {
  it("gives all of it as money within the 14 days", async () => {
    const a = await lead();
    const id = await a.paid(FAR, { host: "kickoff" });
    expect((await a.booking(id)).back).toEqual({ step: "full", cents: 14900, percent: 100 });
    await a.at(DAYS_END);
    const gone = await a.cancel(id, "money");
    expect(gone.body.state).toBe("cancelled");
    expect(gone.body.history.at(-1)).toMatchObject({ by: "lead", money: 100 });
    expect(gone.body.history.at(-1)).not.toHaveProperty("credit");
    expect(await a.credits()).toEqual(noCredits());
    expect(last()).toContain("You get back 149.00 EUR, the way you paid, within 14 days.");
    expect(last()).not.toContain("We keep");
    // 14 days from 18 January.
    expect((await a.booking(id)).refund).toEqual({ cents: 14900, percent: 100, by: "2027-02-01" });
    expect(await a.booking(id)).not.toHaveProperty("exchange");
    expect(await refunds()).toMatchObject([{ email: EMAIL, cents: 14900, byHand: true }]);
  });

  it("gives all of it as credit instead, if that is what the lead takes", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.cancel(id, "back");
    expect((await a.credits()).small).toBe(1);
    expect(last()).toContain("What was paid is back in your account as credit.");
    expect(last()).not.toContain("instead");
    expect(await refunds()).toEqual([]);
    // The choice is made.
    expect(await a.booking(id)).not.toHaveProperty("exchange");
    expect(await a.ask("POST", `/bookings/${id}/money`, {})).toEqual(refused("changed"));
  });

  it("gives 80% as money or 100% as credit after them", async () => {
    const a = await lead();
    const [money, credit] = [await a.paid(FAR), await a.paid(FAR)];
    await a.at(START + FAR - 48 * HOUR);
    expect((await a.booking(money)).back).toEqual({ step: "part", cents: 7920, percent: 80 });
    // A page from when it was still everything.
    expect(await a.cancel(money, "money")).toEqual(refused("late"));
    const gone = await a.cancel(money, "part");
    expect(gone.body.history.at(-1)).toMatchObject({ money: 80 });
    expect(last()).toContain("You get back 79.20 EUR, 80% of what you paid with money");
    expect(last()).toContain(
      "We keep 19.80 EUR. What we keep is a flat-rate compensation. You may",
    );
    expect((await a.credits()).small).toBe(0);
    await a.cancel(credit, "back");
    expect((await a.credits()).small).toBe(1);
    expect(await refunds()).toHaveLength(1);
    expect(await totals()).toMatchObject({
      ...{ "received.eur": 198, "kept.n": 1, "kept.eur": 19.8, "returned.eur": 99 },
      "requests.play.cancelled": 2,
    });
  });

  it("gives a credit and no money from 48 to 24 hours before the start", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY);
    service.time = START + 5 * DAY - 48 * HOUR + 1;
    expect((await a.booking(id)).back).toEqual({ step: "credit" });
    for (const told of ["money", "part"]) expect(await a.cancel(id, told)).toEqual(refused("late"));
    expect((await a.booking(id)).state).toBe("booked");
    service.time = START + 5 * DAY - 24 * HOUR;
    await a.cancel(id, "back");
    expect((await a.credits()).small).toBe(1);
    expect(await refunds()).toEqual([]);
  });

  it("gives nothing after that, and only if the page said so", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY);
    service.time = START + 5 * DAY - 24 * HOUR + 1;
    for (const told of ["money", "part", "back"]) {
      expect(await a.cancel(id, told)).toEqual(refused("late"));
    }
    expect(await a.cancel(id)).toEqual(refused("old-page"));
    const gone = await a.cancel(id, "none");
    expect(gone.body).toMatchObject({ late: true });
    expect(gone.body.history.at(-1)).toMatchObject({ late: 24 });
    expect(last()).toContain(
      "less than 24 hours before the start, so nothing comes back: the full",
    );
    expect(last()).toContain("You may show that our loss was lower");
    expect(await a.credits()).toEqual(noCredits());
    expect(await refunds()).toEqual([]);
    expect(await totals()).toMatchObject({ "kept.eur": 99, "requests.play.late": 1 });
  });

  it("gives more than the page said, never less", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.cancel(id, "part");
    expect((await refunds())[0]).toMatchObject({ cents: 9900, percent: 100 });
    const other = await a.paid(FAR);
    await a.cancel(other, "none");
    expect((await a.credits()).small).toBe(1);
  });

  it("gives back as credit what was paid by credit", async () => {
    const a = await lead();
    await service.grant(EMAIL, "small", 2);
    const all = await a.request(FAR);
    await a.confirm(all);
    expect((await a.booking(all)).back).toEqual({ step: "full", credit: true });
    expect(last()).toContain("everything, as credit");
    expect(last()).not.toContain("money");
    await a.cancel(all, "money");
    expect((await a.credits()).small).toBe(2);
    expect(await refunds()).toEqual([]);

    // The host was paid with money.
    const mixed = await a.paid(FAR, { host: "session" });
    expect(last()).toContain("What was paid by credit comes back as credit.");
    await a.at(DAYS_END + 1);
    expect((await a.booking(mixed)).back).toEqual({
      ...{ step: "part", cents: 12000, percent: 80, credit: true },
    });
    await a.cancel(mixed, "part");
    expect(await a.credits()).toEqual({ ...noCredits(), small: 2 });
    expect(await refunds()).toMatchObject([{ cents: 12000, percent: 80 }]);
    expect(last()).toContain("What was paid by credit is back in your account as credit.");
  });

  it("costs nothing before it is paid, up to the start, and for a trial", async () => {
    const a = await lead();
    const asked = await a.request(2 * DAY);
    expect(last()).toContain("Until you have paid you can withdraw it at no cost at any time");
    const unpaid = await a.request(2 * DAY);
    await a.confirm(unpaid);
    const trial = (await a.ask("POST", "/bookings", { kind: "trial", start: at(2 * DAY) })).body.id;
    await a.confirm(trial);
    expect(last()).not.toMatch(/get back|hours before/);
    service.time = START + 2 * DAY - 1;
    for (const id of [asked, unpaid, trial]) {
      const booking = await a.booking(id);
      expect(booking).not.toHaveProperty("back");
      expect(booking).not.toHaveProperty("late");
      expect((await a.cancel(id)).body.state).toBe("cancelled");
    }
    expect(await refunds()).toEqual([]);
    expect(await a.credits()).toEqual(noCredits());
  });
});

describe("another time", () => {
  it("can be asked for until 48 hours before the start", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY);
    const move = () => a.ask("PUT", `/bookings/${id}`, { start: at(9 * DAY) });
    service.time = START + 5 * DAY - 48 * HOUR + 1;
    expect(await move()).toEqual(refused("too-late"));
    service.time -= 1;
    expect((await move()).status).toBe(200);
  });

  it("leaves the money where it was while we have not confirmed it", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.at(DAYS_END + 1);
    await a.ask("PUT", `/bookings/${id}`, { start: at(FAR + DAY) });
    // No way round the 20%.
    expect(await a.step(id)).toBe("part");
    // Nor does it get worse because we do not answer.
    await a.at(START + FAR + DAY - 1);
    expect(await a.step(id)).toBe("part");
    // We could not run it: everything.
    service.time += 1;
    expect(await a.booking(id)).toMatchObject({ state: "lapsed", exchange: 9900 });
  });

  it("is told as what counts until we confirm it, however near it is", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.at(DAYS_END - DAY);
    await a.ask("PUT", `/bookings/${id}`, { start: at(FAR + DAY) });
    expect(last()).toContain(
      "Until we have confirmed the new time, what you get back if you cancel",
    );
    expect(last()).toMatch(/until Mon, 18 January 2027.*: everything you paid, as money or as/);
    expect(last()).toContain("after that: 80% of what you paid as money, or 100% as credit");
    expect((await a.booking(id)).back).toMatchObject({
      ...{ step: "full", until: new Date(DAYS_END).toISOString() },
    });
    await a.cancel(id, "money");
    // Less than a day ahead.
    await a.at(START + FAR + 49 * HOUR);
    const far = await a.paid(FAR + 6 * DAY);
    await a.ask("PUT", `/bookings/${far}`, { start: at(FAR + 50 * HOUR) });
    const [until, then] = last().split("Once we have confirmed it");
    expect(until).toContain("everything you paid, as money or as credit");
    expect(until).not.toContain("nothing");
    expect(then).toContain("nothing comes back any more");
  });

  it("does not take away the 48 hours that we promised", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.at(START + 30 * DAY);
    await operator("PUT", `bookings/${id}`, { start: at(41 * DAY) });
    await a.ask("PUT", `/bookings/${id}`, { start: at(42 * DAY) });
    expect(await a.step(id)).toBe("full");
    await a.confirm(id);
    service.time += 48 * HOUR;
    expect(await a.step(id)).toBe("full");
    service.time += 1;
    expect(await a.step(id)).toBe("part");
    // Over: a new time does not bring it back.
    await a.ask("PUT", `/bookings/${id}`, { start: at(43 * DAY) });
    expect(await a.step(id)).toBe("part");
  });

  it("from us lets them cancel for everything within 48 hours, before the new start", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.at(START + 30 * DAY);
    expect(await a.step(id)).toBe("part");
    await operator("PUT", `bookings/${id}`, { start: at(41 * DAY) });
    expect(last()).toContain("you can cancel for everything back until Fri, 5 February 2027");
    expect(await a.step(id)).toBe("full");
    service.time += 48 * HOUR;
    expect(await a.step(id)).toBe("full");
    service.time += 1;
    expect(await a.step(id)).toBe("part");
  });

  it("from us does so also for one that was too late, up to its new start", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY);
    service.time = START + 5 * DAY - HOUR;
    expect(await a.step(id)).toBe("none");
    await operator("PUT", `bookings/${id}`, { start: at(5 * DAY + HOUR) });
    service.time = START + 5 * DAY + HOUR - 1;
    expect(await a.step(id)).toBe("full");
    await a.cancel(id, "money");
    expect(await refunds()).toMatchObject([{ cents: 9900 }]);
  });

  it("from us takes back nothing that an earlier one promised", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.at(START + 30 * DAY);
    await operator("PUT", `bookings/${id}`, { start: at(33 * DAY) });
    service.time += 40 * HOUR;
    await operator("PUT", `bookings/${id}`, { start: at(32 * DAY) });
    // Eight hours are left until the new start.
    expect((await a.booking(id)).cancelTimes).toEqual({
      ...{ full: at(32 * DAY), money: at(32 * DAY), credit: at(32 * DAY) },
    });
  });
});

describe("what falls through on our side", () => {
  it("comes back as credit, or as money if the lead prefers that, never as both", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY, { host: "kickoff" });
    service.time = START + 5 * DAY - HOUR;
    await operator("DELETE", `bookings/${id}`);
    expect(last()).toContain("You can have 149.00 EUR as money instead");
    expect(await a.credits()).toMatchObject({ small: 1, "host-kickoff": 1 });
    expect(await a.booking(id)).toMatchObject({ exchange: 14900 });
    const taken = await a.ask("POST", `/bookings/${id}/money`, {});
    expect(taken.status).toBe(200);
    expect(taken.body.history.at(-1)).toMatchObject({ what: "exchanged", money: 100 });
    expect(await a.credits()).toEqual(noCredits());
    expect(await refunds()).toMatchObject([{ cents: 14900, percent: 100 }]);
    expect(last()).toContain("You get back 149.00 EUR, the way you paid, within 14 days.");
    expect(await a.ask("POST", `/bookings/${id}/money`, {})).toEqual(refused("changed"));
    const sums = await totals();
    expect(sums).toMatchObject({ "received.eur": 149 });
    for (const key of ["returned.eur", "kept.eur"]) expect(sums).not.toHaveProperty([key]);
  });

  it("is credit for good once that is used", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY);
    await operator("DELETE", `bookings/${id}`);
    await a.confirm(await a.request(6 * DAY));
    expect(await a.booking(id)).not.toHaveProperty("exchange");
    expect(await a.ask("POST", `/bookings/${id}/money`, {})).toEqual(refused("credit-used"));
    // Nor does a gift stand in for it.
    await service.grant(EMAIL, "small");
    expect(await a.ask("POST", `/bookings/${id}/money`, {})).toEqual(refused("credit-used"));
    expect(await refunds()).toEqual([]);
  });

  it("is not swapped for the credit of another booking", async () => {
    for (const told of ["back", "late"]) {
      const a = await lead();
      const [b, c] = [await a.paid(9 * DAY), await a.paid(10 * DAY)];
      await operator("DELETE", `bookings/${b}`);
      const d = await a.request(11 * DAY);
      await a.confirm(d);
      expect((await a.booking(d)).state).toBe("booked");
      // The same thing at the same price comes back as a credit, in the first step or a later one.
      if (told === "late") service.time = START + 10 * DAY - 30 * HOUR;
      await a.cancel(c, "back");
      expect((await a.credits()).small).toBe(1);
      expect(await a.booking(b)).not.toHaveProperty("exchange");
      expect(await a.ask("POST", `/bookings/${b}/money`, {})).toEqual(refused("credit-used"));
      expect((await a.credits()).small).toBe(1);
      expect(await refunds()).toEqual([]);
      await a.cancel(d, "back");
      await a.ask("DELETE", "/account?credit=none");
      service.time = START;
    }
  });

  it("stays on offer while the lead has another credit that pays instead", async () => {
    const a = await lead();
    const [b, c] = [await a.paid(9 * DAY), await a.paid(10 * DAY)];
    await a.cancel(c, "back");
    await operator("DELETE", `bookings/${b}`);
    await a.confirm(await a.request(11 * DAY));
    expect((await a.booking(b)).exchange).toBe(9900);
    expect((await a.ask("POST", `/bookings/${b}/money`, {})).status).toBe(200);
    expect((await a.credits()).small).toBe(0);
  });

  it("stays on offer while a gift can pay instead", async () => {
    const a = await lead();
    const b = await a.paid(9 * DAY);
    await operator("DELETE", `bookings/${b}`);
    await service.grant(EMAIL, "small");
    const d = await a.request(11 * DAY);
    await a.confirm(d);
    expect((await a.booking(d)).state).toBe("booked");
    expect((await a.booking(b)).exchange).toBe(9900);
    expect((await a.ask("POST", `/bookings/${b}/money`, {})).status).toBe(200);
    expect(await a.credits()).toEqual(noCredits());
    expect(await refunds()).toMatchObject([{ cents: 9900 }]);
  });

  it("is what a credit pays with last, whatever the others cost", () => {
    const having = (small: number, worth: number[]) => ({
      ...{ email: EMAIL, created: 0, credits: { ...noCredits(), small }, worth: { small: worth } },
    });
    const spent = (small: number, worth: number[], offered: number[]) => {
      const { account, price } = spendCredit(having(small, worth), "small", offered);
      expect(account.credits.small).toBe(small - 1);
      return [price, account.worth?.small];
    };
    expect(spent(2, [90, 99], [90])).toEqual([99, [90]]);
    expect(spent(2, [99, 99], [99])).toEqual([99, [99]]);
    expect(spent(3, [99, 0, 90], [99])).toEqual([90, [99, 0]]);
    // One of which nobody knows what was paid.
    expect(spent(2, [99], [99])).toEqual([null, [99]]);
    // All are on offer, or none: the oldest that was paid for, then a gift.
    expect(spent(2, [90, 99], [99, 90])).toEqual([90, [99]]);
    expect(spent(3, [0, 90, 99], [])).toEqual([90, [0, 99]]);
  });

  it("loses the offer of one of two when one credit is used, and the rest can be had", async () => {
    const a = await lead();
    const both = [
      await a.paid(9 * DAY, { host: "kickoff" }),
      await a.paid(10 * DAY, { host: "kickoff" }),
    ];
    for (const id of both) await operator("DELETE", `bookings/${id}`);
    await a.confirm(await a.request(11 * DAY));
    const offers = [];
    for (const id of both) offers.push((await a.booking(id)).exchange);
    expect(offers.sort()).toEqual([14900, 5000]);
    for (const id of both) {
      expect((await a.ask("POST", `/bookings/${id}/money`, {})).status).toBe(200);
    }
    expect(await a.credits()).toEqual(noCredits());
  });

  it("goes when the operator takes the credit back", async () => {
    const a = await lead();
    const [b, c] = [await a.paid(9 * DAY), await a.paid(10 * DAY)];
    await operator("DELETE", `bookings/${b}`);
    await service.grant(EMAIL, "small", -1);
    await a.cancel(c, "back");
    expect(await a.ask("POST", `/bookings/${b}/money`, {})).toEqual(refused("credit-used"));
  });

  it("says in the mail about a lapse that it can be money", async () => {
    const a = await lead();
    const id = await a.paid(9 * DAY);
    await a.ask("PUT", `/bookings/${id}`, { start: at(8 * DAY) });
    service.time = START + 8 * DAY;
    await service.sweep();
    expect(await a.booking(id)).toMatchObject({ state: "lapsed", exchange: 9900 });
    expect(last()).toContain("What was paid is back in your account as credit.");
    expect(last()).toContain("You can have 99.00 EUR as money instead");
  });

  it("is nobody else's to take", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY);
    await operator("DELETE", `bookings/${id}`);
    const other = await service.signIn("other@example.test");
    expect((await service.ask("POST", `/bookings/${id}/money`, {}, other)).status).toBe(404);
  });
});

describe("the reminder of a new time that still waits", () => {
  const reminder = async (credit: boolean): Promise<string> => {
    const a = await lead();
    if (credit) await service.grant(EMAIL, "small");
    const id = await a.request(5 * DAY);
    await a.confirm(id);
    if (!credit) await operator("POST", "paid", { booking: id });
    await a.ask("PUT", `/bookings/${id}`, { start: at(5 * DAY + HOUR) });
    service.time = START + 4 * DAY + 2 * HOUR;
    await service.sweep();
    expect(service.mails.at(-1)!.mail.subject).toContain("lapse");
    return last();
  };

  it("offers money for what was paid with money", async () => {
    expect(await reminder(false)).toContain(
      "What was paid before comes back, as credit or as money.",
    );
  });

  it("offers no money for what a credit paid", async () => {
    const text = await reminder(true);
    expect(text).toContain("What was paid before comes back as credit.");
    expect(text).not.toContain("or as money.");
  });
});

describe("money that is due", () => {
  it("is marked as sent by the operator, once, and taken off the reports", async () => {
    const a = await lead();
    const id = await a.paid(FAR);
    await a.at(DAYS_END + 1);
    await a.cancel(id, "part");
    const say = () => operator("POST", "refunds", { booking: id });
    expect((await say()).status).toBe(204);
    expect((await say()).status).toBe(204);
    expect((await refunds())[0]).toMatchObject({ done: expect.any(String) });
    expect((await a.booking(id)).refund).toMatchObject({ sent: expect.any(String) });
    expect(await totals()).toMatchObject({ "corrected.n": 1, "corrected.cents": -7920 });
    expect((await operator("POST", "refunds", { booking: "x" })).status).toBe(404);
    expect((await a.ask("POST", "/operator/refunds", { booking: id })).status).toBe(403);
  });

  it("stays known when the booking and the account are gone, until it is sent", async () => {
    const a = await lead();
    const id = await a.paid(5 * DAY);
    await a.cancel(id, "money");
    expect((await a.ask("DELETE", "/account?credit=none")).status).toBe(204);
    service.time = START + 200 * DAY;
    await service.sweep();
    service.operator = await service.signIn("boss@example.test");
    expect(await refunds()).toMatchObject([{ email: EMAIL, cents: 9900 }]);
    await operator("POST", "refunds", { booking: id });
    await service.sweep();
    expect(await refunds()).toEqual([]);
    expect(service.database.dump()).not.toContain(EMAIL);
  });
});

describe("the words for the steps", () => {
  const when = (time: number) => `<${(time - START) / HOUR}>`;
  const said = (start: number, now = START) => cancelSteps(timesFor(start, now), now, when);

  it("name only what is still ahead", () => {
    const [days, later, near, never] = said(START + FAR);
    expect(days).toContain("within 14 days after we confirm it, but not after <912>");
    expect(later).toContain("80% of it as money, or 100% as credit");
    expect(near).toBe("until <936>: 100% as credit, no money");
    expect(never).toBe("after that: nothing");
    expect(said(START + 10 * DAY)).toEqual([
      "until <192>: everything you paid, as money or as credit",
      "until <216>: 100% as credit, no money",
      "after that: nothing",
    ]);
    expect(said(START + 48 * HOUR)).toHaveLength(3);
    expect(said(START + 48 * HOUR - 1)).toHaveLength(2);
    expect(said(START + 24 * HOUR)).toHaveLength(2);
    expect(said(START + 24 * HOUR - 1)).toEqual(["nothing comes back any more"]);
  });

  it("have the numbers of the policy", () => {
    expect(MONEY_BACK).toEqual({ days: 14, hours: 48, percent: 80 });
  });
});
