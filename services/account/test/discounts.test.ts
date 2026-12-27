/**
 * Discounts by address (docs/specs/pricing.md, "Discounts"), and the money that follows from them
 * everywhere: page, mails, invoice, credits, refunds, reports.
 */
import {
  CREDIT_HOURS,
  FIRST_PRICES,
  PRODUCTS,
  discounted,
  noCredits,
  priceOf,
  type Totals,
} from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { decodeData, encodeData, emptyData, over, type Booking } from "../src/database";
import { MAX_DISCOUNTS } from "../src/limits";
import { enter } from "../src/mode";
import { pricesNow } from "../src/prices";
import { DAY, HOUR, OPERATOR, START, at, testService } from "./helpers";

const LEAD = "lead@example.test";
const DETAILS = {
  ...{ name: "Max Muster", street: "Musterweg 2", zip: "00000", city: "Musterstadt" },
  ...{ country: "DE", email: "", taxNumber: "12/345/67890", vatId: "", iban: "", bic: "" },
  ...{ accountHolder: "", paymentDays: 14, replyTo: "", smallBusiness: true },
};
/** Far enough ahead for every step of the conditions. */
const FAR = 30 * DAY + 9 * HOUR;
/** The least that Stripe takes by card in EUR (its docs, "Minimum and maximum charge amounts"). */
const STRIPE_LEAST_CENTS = 50;

type Service = ReturnType<typeof testService>;

function helpers(service: Service) {
  let sent = 0;
  const helper = {
    put: (email: string, percent: unknown, until?: unknown) =>
      service.asOperator("PUT", "/operator/discounts", { email, percent, until }),
    remove: (email: string) =>
      service.asOperator("PUT", "/operator/discounts", { email, remove: true }),
    list: async () => (await service.asOperator("GET", "/operator/discounts")).body.discounts,
    kept: (): Promise<Booking[]> => service.database.atomically((tx) => tx.bookings()),
    invoices: () => [...service.stripe.invoices.values()],
    async ready(): Promise<void> {
      sent = 0;
      await service.open(5);
      await service.asOperator("PUT", "/operator/settings", DETAILS);
    },
    /** Pays at the stand-in and sends its messages. */
    async pays(index = 0): Promise<void> {
      await service.stripe.pay(helper.invoices()[index]!.id as string);
      await helper.sendAll();
    },
    async sendAll(): Promise<void> {
      for (; sent < service.stripe.events.length; sent++) {
        await service.stripe.deliver(service.stripe.events[sent]!, `${service.url}/stripe`);
      }
    },
    last: (address: string): string =>
      service.mails.filter((m) => m.address === address).at(-1)!.mail.text,
    async sums(): Promise<Totals> {
      const { months } = (await service.asOperator("GET", "/operator/reports")).body;
      const all: Record<string, number> = {};
      for (const month of Object.values(months as Record<string, Record<string, number>>)) {
        for (const [key, by] of Object.entries(month)) all[key] = (all[key] ?? 0) + by;
      }
      return all as Totals;
    },
    async lead(email = LEAD) {
      const token = await service.signIn(email);
      const ask = (method: string, path: string, body?: unknown) =>
        service.ask(method, path, body, token);
      const account = async () => (await ask("GET", "/account")).body;
      return {
        ask,
        account,
        /** `percent`: what the page shows, by default what the account has. */
        async play(start: number, more: object = {}, percent?: number) {
          const shown = percent ?? (await account()).discount?.percent ?? 0;
          const prices = pricesNow([...PRODUCTS], shown);
          return ask("POST", "/bookings", { kind: "play", start: at(start), size: "full", prices, ...more }); // prettier-ignore
        },
        async confirmed(start: number, more: object = {}) {
          const { body } = await this.play(start, more);
          return service.asOperator("POST", "/operator/confirm", { booking: body.id });
        },
      };
    },
  };
  return helper;
}

describe("the price with a discount", () => {
  it("is rounded to the nearest cent, half a cent up", () => {
    expect(discounted(199, 20)).toBe(159.2);
    expect(discounted(99, 15)).toBe(84.15);
    expect(discounted(99, 1)).toBe(98.01);
    expect(discounted(199, 100)).toBe(0);
    expect(discounted(199, 0)).toBe(199);
    expect(discounted(0.5, 1)).toBe(0.5);
    expect(discounted(0.5, 50)).toBe(0.25);
    expect(discounted(0.5, 51)).toBe(0.25);
    expect(discounted(0.5, 49)).toBe(0.26);
  });

  it("is a whole number of cents, and never one that Stripe refuses as too small", () => {
    for (const product of PRODUCTS) {
      for (const price of [priceOf(product), FIRST_PRICES[product]]) {
        for (let percent = 1; percent < 100; percent++) {
          const cents = discounted(price, percent) * 100;
          expect(Math.abs(cents - price * (100 - percent))).toBeLessThan(1e-6);
          // Whoever lowers a price under 50 EUR has to say here what becomes of such an amount.
          expect(Math.round(cents)).toBeGreaterThanOrEqual(STRIPE_LEAST_CENTS);
        }
      }
    }
  });
});

describe("the operator's list", () => {
  const service = testService();
  const { put, remove, list } = helpers(service);

  it("takes an address in any form, changes it and removes it", async () => {
    expect(await list()).toEqual([]);
    expect((await put("  Lead@Example.TEST ", 20, "2027-01-31")).status).toBe(204);
    expect((await put("a@example.test", 100)).status).toBe(204);
    expect(await list()).toEqual([
      { email: "a@example.test", percent: 100 },
      { email: LEAD, percent: 20, until: "2027-01-31" },
    ]);
    await put(LEAD, 30);
    expect(await list()).toContainEqual({ email: LEAD, percent: 30 });
    expect((await remove("LEAD@example.test")).status).toBe(204);
    expect(await list()).toEqual([{ email: "a@example.test", percent: 100 }]);
    // Nothing of the address is left behind.
    const lines = service.database.dump();
    expect(lines).not.toContain(LEAD);
  });

  it("takes whole percents from 1 to 100, and a last day that is not over", async () => {
    for (const percent of [0, -5, 101, 12.5, "20", null, undefined, NaN]) {
      expect((await put(LEAD, percent)).body).toEqual({ error: "bad-percent" });
    }
    for (const until of ["2027-01-03", "2027-02-30", "soon", 7, "", null]) {
      expect((await put(LEAD, 20, until)).body).toEqual({ error: "bad-until" });
    }
    expect((await put("nobody", 20)).body).toEqual({ error: "bad-email" });
    expect(await list()).toEqual([]);
    expect((await put(LEAD, 20, "2027-01-04")).status).toBe(204);
  });

  it("is the operator's alone", async () => {
    const token = await service.signIn(LEAD);
    for (const method of ["GET", "PUT"]) {
      const body = method === "PUT" ? { email: LEAD, percent: 100 } : undefined;
      expect((await service.ask(method, "/operator/discounts", body, token)).status).toBe(403);
      expect((await service.ask(method, "/operator/discounts", body)).status).toBe(401);
    }
    expect(await list()).toEqual([]);
  });

  it("has an end, but changes in a full one are still taken", async () => {
    await service.database.atomically((tx) => {
      for (let i = 0; i < MAX_DISCOUNTS; i++) tx.putDiscount({ email: `n${i}@example.test`, percent: 5 }); // prettier-ignore
    });
    expect((await put(LEAD, 20)).body).toEqual({ error: "too-many-discounts" });
    expect((await put("n7@example.test", 20)).status).toBe(204);
  });

  it("deletes an entry 30 days after its last day, and says before that it ended", async () => {
    await put(LEAD, 20, "2027-01-10");
    await put("a@example.test", 10);
    service.time = Date.parse("2027-01-11T12:00:00Z");
    await service.sweep();
    service.operator = "";
    expect(await list()).toContainEqual({ email: LEAD, percent: 20, until: "2027-01-10", ended: true }); // prettier-ignore
    service.time = Date.parse("2027-02-09T12:00:00Z");
    await service.sweep();
    service.operator = "";
    expect(await list()).toHaveLength(2);
    service.time = Date.parse("2027-02-10T12:00:00Z");
    await service.sweep();
    service.operator = "";
    expect(await list()).toEqual([{ email: "a@example.test", percent: 10 }]);
  });

  it("is read from a store that is from before there was one", () => {
    const old = JSON.parse(encodeData(emptyData())) as Record<string, unknown>;
    delete old.discounts;
    const data = decodeData(JSON.stringify(old));
    over(data, new Map()).putDiscount({ email: LEAD, percent: 5 });
    expect(over(decodeData(encodeData(data)), new Map()).discounts()).toHaveLength(1);
  });
});

describe("a request with a discount", () => {
  const service = testService({ stripe: true });
  const help = helpers(service);
  const { put, remove, ready, invoices, pays, kept, sums } = help;

  it("is shown before, and booked, mailed and billed with it, the host included", async () => {
    await ready();
    await put(" LEAD@example.test", 15, "2027-01-31");
    const lead = await help.lead();
    expect((await lead.account()).discount).toEqual({ percent: 15, until: "2027-01-31" });
    const asked = await lead.play(FAR, { host: "kickoff" });
    const discount = { percent: 15, normal: 249, price: 211.65 };
    expect(asked.body).toMatchObject({ state: "requested", due: 211.65, discount });
    const words = "211.65 EUR (15% discount on the normal price of 249.00 EUR)";
    expect(help.last(LEAD)).toContain(`Price: ${words}, to be paid once we have confirmed it.`);
    expect(help.last(OPERATOR)).toContain("with a host for the kick-off, 15% discount");
    const made = await service.asOperator("POST", "/operator/confirm", { booking: asked.body.id });
    expect(made.body).toMatchObject({ state: "awaiting-payment", due: 211.65, discount });
    expect(made.body.history.at(-1)).toMatchObject({ what: "confirmed", due: 211.65 });
    expect(help.last(LEAD)).toContain(`To pay: ${words}.`);
    const [invoice] = invoices();
    expect(invoice).toMatchObject({ status: "open", total: 21165 });
    expect(invoice!.description).toBe(
      "Wickwardens online team session on 2027-02-03, with a 15% discount on the normal price of 249.00 EUR.",
    );
    const lines = invoice!.lines.data as { amount: number; description: string }[];
    expect(lines.map(({ amount }) => amount)).toEqual([16915, 4250]);
    expect(lines[0]!.description).toMatch(/, 15% discount on the normal price of 199.00 EUR$/);
    expect(lines[1]!.description).toMatch(/, 15% discount on the normal price of 50.00 EUR$/);
    expect(invoice!.footer).toContain("§ 19 UStG");
    expect(await sums()).toMatchObject({ "open.n": 1, "open.eur": 211.65 });
    await pays();
    const { bookings } = await lead.account();
    expect(bookings[0]).toMatchObject({ state: "booked", paid: true, discount });
    expect(bookings[0].back).toMatchObject({ step: "full", cents: 21165, percent: 100 });
    expect(await sums()).toMatchObject({
      ...{ "received.n": 1, "received.eur": 211.65, "sessions.eur": 211.65 },
      ...{ "sold.ahead.full.eur": 169.15, "sold.ahead.host-kickoff.eur": 42.5 },
    });
    const { stripe } = (await service.asOperator("GET", "/operator/stripe")).body;
    expect(stripe.bills).toMatchObject([{ state: "paid", cents: 21165, came: "paid" }]);
  });

  it("gets it on its last day in Germany, and not after it", async () => {
    await ready();
    await put(LEAD, 20, "2027-01-05");
    const lead = await help.lead();
    // 23:59 in Germany.
    service.time = Date.parse("2027-01-05T22:59:00Z");
    expect((await lead.play(FAR)).body.due).toBe(159.2);
    service.time = Date.parse("2027-01-05T23:00:00Z");
    expect((await lead.account()).discount).toBeUndefined();
    expect((await lead.play(FAR + DAY)).body).toMatchObject({ due: 199 });
    expect((await lead.play(FAR + DAY)).body.discount).toBeUndefined();
  });

  it("belongs to that address alone, not to its domain", async () => {
    await ready();
    await put(LEAD, 20);
    const other = await help.lead("other@example.test");
    expect((await other.account()).discount).toBeUndefined();
    expect((await other.play(FAR)).body.due).toBe(199);
  });

  it("books at no other price than the page showed", async () => {
    await ready();
    const lead = await help.lead();
    const refused = { status: 409, body: { error: "old-page" } };
    // Prices with a discount that nobody gave, or that is over.
    expect(await lead.play(FAR, {}, 100)).toEqual(refused);
    await put(LEAD, 20);
    expect(await lead.play(FAR, {}, 0)).toEqual(refused);
    expect(await lead.play(FAR, {}, 30)).toEqual(refused);
    expect(await lead.play(FAR, { prices: undefined })).toEqual(refused);
    expect(await kept()).toEqual([]);
    expect((await lead.play(FAR, {}, 20)).status).toBe(201);
  });

  it("leaves a trial as it is", async () => {
    await ready();
    await put(LEAD, 100);
    const lead = await help.lead();
    const trial = await lead.ask("POST", "/bookings", { kind: "trial", start: at(FAR) });
    expect(trial.status).toBe(201);
    expect(trial.body.discount).toBeUndefined();
    expect((await kept())[0]!.discount).toBeUndefined();
  });

  it("keeps it whatever becomes of the entry, also with a new time", async () => {
    await ready();
    const lead = await help.lead();
    const before = (await lead.play(FAR + 5 * DAY)).body;
    await put(LEAD, 20);
    const { id } = (await lead.play(FAR)).body;
    await put(LEAD, 50);
    const confirm = (booking: string) => service.asOperator("POST", "/operator/confirm", { booking }); // prettier-ignore
    expect((await confirm(id)).body.due).toBe(159.2);
    // What was requested before there was one is not reduced later.
    expect((await confirm(before.id)).body).toMatchObject({ due: 199 });
    await remove(LEAD);
    const moved = await lead.ask("PUT", `/bookings/${id}`, { start: at(FAR + DAY) });
    expect(moved.body).toMatchObject({ state: "requested", due: 159.2, discount: { percent: 20 } });
    expect((await confirm(id)).body.due).toBe(159.2);
    const byUs = await service.asOperator("PUT", `/operator/bookings/${id}`, { start: at(FAR + 2 * DAY) }); // prettier-ignore
    expect(byUs.body).toMatchObject({ due: 159.2, discount: { percent: 20 } });
    const open = invoices().filter(({ status }) => status === "open");
    expect(open.map(({ total }) => total).sort()).toEqual([15920, 19900]);
    expect((await lead.play(FAR + 10 * DAY)).body.due).toBe(199);
  });

  it("gives back what was paid: all of it, 80% to the cent, a credit, or nothing", async () => {
    await ready();
    await put(LEAD, 15);
    let lead = await help.lead();
    const paid = async (index: number, start: number) => {
      const { body } = await lead.confirmed(start, { size: "small" });
      await pays(index);
      return body.id as string;
    };
    const back = async (id: string) =>
      (await lead.account()).bookings.find((b: { id: string }) => b.id === id);
    // 99 EUR less 15% are 84.15; 80% of that are 67.32.
    const all = await paid(0, FAR);
    await lead.ask("DELETE", `/bookings/${all}?credit=money`);
    expect((await back(all)).refund).toMatchObject({ cents: 8415, percent: 100 });
    expect(help.last(LEAD)).toContain("You get back 84.15 EUR,");

    const part = await paid(1, FAR + DAY);
    const credit = await paid(2, FAR + 2 * DAY);
    const late = await paid(3, FAR + 3 * DAY);
    service.time = START + 20 * DAY;
    service.operator = "";
    lead = await help.lead();
    expect((await back(part)).back).toMatchObject({ step: "part", cents: 6732, percent: 80 });
    await lead.ask("DELETE", `/bookings/${part}?credit=part`);
    expect((await back(part)).refund).toMatchObject({ cents: 6732, percent: 80 });
    expect(help.last(LEAD)).toContain("You get back 67.32 EUR, 80% of what you paid");
    expect(help.last(LEAD)).toContain("We keep 16.83 EUR.");

    await lead.ask("DELETE", `/bookings/${credit}?credit=back`);
    const worth = () => service.database.atomically((tx) => tx.account(LEAD)!.worth);
    expect(await worth()).toEqual({ small: [84.15] });

    service.time = START + FAR + 3 * DAY - HOUR;
    service.operator = "";
    lead = await help.lead();
    await lead.ask("DELETE", `/bookings/${late}?credit=none`);
    expect(await back(late)).toMatchObject({ state: "cancelled", late: true });
    expect(help.last(LEAD)).toContain("the full reduced price is due as a cancellation fee");
    expect(await sums()).toMatchObject({
      ...{ "received.n": 4, "received.eur": 336.6 },
      ...{ "kept.n": 2, "kept.eur": 100.98, "returned.eur": 84.15 },
    });
    const { refunds } = (await service.asOperator("GET", "/operator/bookings")).body;
    expect(refunds.map(({ cents }: { cents: number }) => cents).sort()).toEqual([6732, 8415]);
  });

  it("rounds 80% of an amount with cents to the nearest one", async () => {
    await ready();
    await put(LEAD, 1);
    const lead = await help.lead();
    const { id } = (await lead.confirmed(FAR, { size: "small" })).body;
    await pays();
    service.time = START + 20 * DAY;
    await lead.ask("DELETE", `/bookings/${id}?credit=part`);
    // 80% of 98.01 are 78.408, and both parts add up.
    const [booking] = await kept();
    expect(booking!.refund).toMatchObject({ cents: 7841, kept: 1960 });
  });

  it("gives the money instead of the credit if we cancel, at what was paid", async () => {
    await ready();
    await put(LEAD, 15);
    const lead = await help.lead();
    const { id } = (await lead.confirmed(FAR, { host: "session" })).body;
    await pays();
    await service.asOperator("DELETE", `/operator/bookings/${id}`);
    const [booking] = (await lead.account()).bookings;
    expect(booking.exchange).toBe(29665);
    expect(await sums()).toMatchObject({ "returned.eur": 296.65 });
    const taken = await lead.ask("POST", `/bookings/${id}/money`);
    expect(taken.status).toBe(200);
    expect((await lead.account()).credits).toEqual(noCredits());
    expect((await lead.account()).bookings[0].refund.cents).toBe(29665);
    expect((await sums())["returned.eur"] ?? 0).toBe(0);
  });

  it("uses a credit whole: only what is paid with money is reduced", async () => {
    await ready();
    await put(LEAD, 20);
    const lead = await help.lead();
    await service.grant(LEAD, "full");
    const both = (await lead.confirmed(FAR, { host: "kickoff" })).body;
    const rest = { percent: 20, normal: 50, price: 40 };
    expect(both).toMatchObject({ state: "awaiting-payment", due: 40, discount: rest });
    const [invoice] = invoices();
    expect(invoice!.total).toBe(4000);
    expect(invoice!.description).toContain("with a 20% discount on the normal price of 50.00 EUR.");
    expect(invoice!.description).toContain("Paid by credit and not billed here");
    expect((await lead.account()).credits).toEqual(noCredits());
    await service.grant(LEAD, "small");
    const all = (await lead.confirmed(FAR + DAY, { size: "small" })).body;
    expect(all.state).toBe("booked");
    expect(all.discount).toBeUndefined();
  });

  it("goes with the account, and counts again only if it is entered again", async () => {
    await ready();
    await put(LEAD, 20);
    await put("other@example.test", 10);
    const lead = await help.lead();
    await lead.play(FAR);
    expect((await lead.ask("DELETE", "/account?credit=none")).status).toBe(204);
    expect(service.database.dump()).not.toContain(LEAD);
    expect(await help.list()).toEqual([{ email: "other@example.test", percent: 10 }]);
    expect((await (await help.lead()).account()).discount).toBeUndefined();
  });
});

describe("a discount of 100%", () => {
  const service = testService({ stripe: true });
  const help = helpers(service);
  const { put, ready, invoices, kept, sums } = help;

  it("is confirmed as one with nothing left to pay: the link, no invoice, no credit used", async () => {
    await ready();
    await put(LEAD, 100);
    const lead = await help.lead();
    await service.grant(LEAD, "full");
    const asked = (await lead.play(FAR, { host: "session" })).body;
    expect(asked).toMatchObject({
      ...{ state: "requested", due: 0, unpaid: [] },
      discount: { percent: 100, normal: 349, price: 0 },
    });
    expect(help.last(LEAD)).toContain(
      "Nothing is to be paid: 100% discount on the normal price of 349.00 EUR.",
    );
    const made = await service.asOperator("POST", "/operator/confirm", { booking: asked.id });
    expect(made.body).toMatchObject({ state: "booked", link: expect.any(String) });
    expect(made.body.paid).toBeUndefined();
    expect(invoices()).toEqual([]);
    expect(service.stripe.calls).toEqual([]);
    expect((await lead.account()).credits.full).toBe(1);
    expect(service.mails.at(-1)!.mail.subject).toBe("Your Wickwardens session is confirmed");
    const all = await sums();
    expect(all).toMatchObject({ "sessions.n": 1 });
    expect([all["received.n"], all["sessions.eur"]]).toEqual([undefined, undefined]);
  });

  it("needs no Stripe to be confirmed automatically", async () => {
    await ready();
    await put(LEAD, 100);
    await service.asOperator("PUT", "/operator/automatic", { on: true });
    service.stripe.silent = true;
    const lead = await help.lead();
    expect((await lead.play(FAR)).body.state).toBe("booked");
    expect(service.stripe.calls).toEqual([]);
  });

  it("is confirmed automatically only while fewer than 2 are still to come", async () => {
    await ready();
    await put(LEAD, 100);
    await service.asOperator("PUT", "/operator/automatic", { on: true });
    let lead = await help.lead();
    const first = (await lead.play(FAR)).body;
    expect(first.state).toBe("booked");
    // One that waits for the operator does not count.
    const hosted = (await lead.play(FAR + DAY, { host: "kickoff" })).body;
    expect(hosted.state).toBe("requested");
    const second = (await lead.play(FAR + 2 * DAY)).body;
    expect(second.state).toBe("booked");
    const third = (await lead.play(FAR + 3 * DAY)).body;
    expect(third.state).toBe("requested");
    expect(help.last(OPERATOR)).toContain(
      "this team lead already has 2 or more such sessions confirmed and still to come",
    );
    // A new time for one of the two is no third one.
    const moved = await lead.ask("PUT", `/bookings/${second.id}`, { start: at(FAR + 4 * DAY) });
    expect(moved.body.state).toBe("booked");
    // Another address has its own two, and a trial its own rules.
    await put("other@example.test", 100);
    expect((await (await help.lead("other@example.test")).play(FAR)).body.state).toBe("booked");
    const trial = await lead.ask("POST", "/bookings", { kind: "trial", start: at(FAR + 5 * DAY) });
    expect(trial.body.state).toBe("booked");
    // Once one has begun there is room for one more.
    for (const { id } of [third, hosted]) await lead.ask("DELETE", `/bookings/${id}?credit=none`);
    service.time = START + FAR + 5 * HOUR;
    service.operator = "";
    lead = await help.lead();
    expect((await lead.play(FAR + 6 * DAY)).body.state).toBe("booked");
    expect((await lead.play(FAR + 7 * DAY)).body.state).toBe("requested");
  });

  it("does not limit what credits pay for", async () => {
    await ready();
    await service.asOperator("PUT", "/operator/automatic", { on: true });
    const lead = await help.lead();
    await put(LEAD, 100);
    for (const day of [0, 1]) expect((await lead.play(FAR + day * DAY)).body.state).toBe("booked");
    await help.remove(LEAD);
    for (const day of [2, 3, 4]) {
      await service.grant(LEAD, "full");
      expect((await lead.play(FAR + day * DAY)).body.state).toBe("booked");
    }
    expect(invoices()).toEqual([]);
  });

  it("makes no credit and no fee, however late it is cancelled or whoever does it", async () => {
    await ready();
    await put(LEAD, 100);
    const lead = await help.lead();
    const late = (await lead.confirmed(2 * DAY)).body;
    const ours = (await lead.confirmed(3 * DAY)).body;
    service.time = START + 2 * DAY - HOUR;
    const [first] = (await lead.account()).bookings;
    expect([first.late, first.back, first.freeHours]).toEqual([undefined, undefined, undefined]);
    // The time can still be changed, and it is confirmed anew for nothing.
    const moved = await lead.ask("PUT", `/bookings/${late.id}`, { start: at(4 * DAY) });
    expect(moved.body).toMatchObject({ state: "requested", due: 0 });
    await service.asOperator("POST", "/operator/confirm", { booking: late.id });
    service.time = START + 4 * DAY - HOUR;
    service.operator = "";
    const gone = await lead.ask("DELETE", `/bookings/${late.id}?credit=back`);
    expect(gone.body.state).toBe("cancelled");
    expect(gone.body.late).toBeUndefined();
    expect(help.last(LEAD)).not.toMatch(/fee|credit|EUR/);
    await service.asOperator("DELETE", `/operator/bookings/${ours.id}`);
    expect((await lead.account()).credits).toEqual(noCredits());
    expect((await service.asOperator("GET", "/operator/bookings")).body.refunds).toEqual([]);
    expect((await sums())["kept.n"]).toBeUndefined();
    expect((await kept()).every(({ held }) => held.length === 0)).toBe(true);
  });
});

describe("the other ways to pay and to bill", () => {
  const shop = testService();
  const help = helpers(shop);

  it("states it on an invoice of our own, and receives the reduced amount", async () => {
    await help.ready();
    await help.put(LEAD, 15);
    const lead = await help.lead();
    const { id } = (await lead.confirmed(FAR, { size: "small", host: "kickoff" })).body;
    expect((await lead.ask("POST", "/payments", { booking: id })).body.state).toBe("booked");
    expect((await help.kept())[0]!.received!.eur).toBe(126.65);
    const invoice = { booking: id, preview: true };
    const made = await shop.asOperator("POST", "/operator/invoices", invoice);
    expect(made.status).toBe(200);
    expect(made.body.body).toContain("0.00 EUR");
  });

  it("keeps the discount when what the test mode paid no longer counts", () => {
    const data = emptyData();
    const booking = (id: string, more: Partial<Booking>): void =>
      void data.bookings.set(id, {
        ...{ id, email: LEAD, kind: "play", size: "full", start: START + FAR, code: id },
        ...{ state: "booked", held: [], ...more },
      });
    const normal = { full: 199 };
    booking("credit", {
      ...{ held: ["full"], byCredit: ["full"], prices: { full: 0 } },
      discount: { percent: 20, normal },
    });
    booking("free", { prices: { full: 0 }, discount: { percent: 100, normal } });
    enter(data, "live", START);
    expect(data.bookings.get("credit")!.prices).toEqual({ full: 159.2 });
    expect(data.bookings.get("free")!.prices).toEqual({ full: 0 });
    expect(data.bookings.get("free")!.tried).toBeUndefined();
  });

  it("asks for today's conditions like any other", async () => {
    await help.ready();
    await help.put(LEAD, 20);
    const lead = await help.lead();
    expect((await lead.play(FAR, { freeHours: CREDIT_HOURS + 1 })).body.error).toBe("old-page");
  });
});
