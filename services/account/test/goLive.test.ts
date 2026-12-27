/**
 * From Stripe's test mode to real money (`mode.ts`): what was booked, paid, cancelled and moved with
 * made-up cards is worth nothing afterwards, no id of the test mode reaches the live Stripe, and the
 * operator is told what there was.
 */
import { describe, expect, it } from "vitest";
import { totalsOf } from "@couch-crawl/protocol";
import { decodeData } from "../src/database";
import type { Refusal } from "../src/refusal";
import { DAY, HOUR, START, at, testService, type Reply } from "./helpers";

const DETAILS = {
  ...{ name: "Max Muster", street: "Musterweg 2", zip: "00000", city: "Musterstadt" },
  ...{ country: "DE", email: "", taxNumber: "12/345/67890", vatId: "", iban: "", bic: "" },
  ...{ accountHolder: "", paymentDays: 14, replyTo: "", smallBusiness: true },
};
const CREDITS = { small: 0, medium: 0, full: 0, "host-kickoff": 0, "host-session": 0 };

const service = testService({ stripe: true });
type View = Reply["body"];

const dataOf = () => decodeData(service.database.dump());
const reportOf = async () => (await service.asOperator("GET", "/operator/reports")).body;
const panel = async () => (await service.asOperator("GET", "/operator/bookings")).body;
const mailsTo = (address: string) =>
  service.mails.filter((m) => m.address === address).map((m) => m.mail);

async function ready(): Promise<void> {
  await service.open(5);
  await service.asOperator("PUT", "/operator/settings", DETAILS);
}

/** The invoice at Stripe that is open for a booking. */
const openFor = (booking: string) =>
  [...dataOf().bills.values()]
    .filter((bill) => bill.booking === booking && bill.state === "open")
    .map((bill) => service.stripe.invoices.get(bill.invoice ?? ""))
    .find((invoice) => invoice !== undefined);

async function pay(booking: string): Promise<void> {
  const from = service.stripe.events.length;
  await service.stripe.pay(openFor(booking)!.id as string);
  for (const event of service.stripe.events.slice(from)) {
    expect(await service.stripe.deliver(event, `${service.url}/stripe`)).toBe(200);
  }
}

async function lead(name: string) {
  const email = `${name}@example.test`;
  const token = await service.signIn(email);
  const ask = (method: string, path: string, body?: unknown): Promise<Reply> =>
    service.ask(method, path, body, token);
  const account = async (): Promise<View> => (await ask("GET", "/account")).body;
  return {
    ...{ email, ask, account },
    one: async (id: string): Promise<View> =>
      (await account()).bookings.find((b: View) => b.id === id),
    request: async (days: number, size = "full"): Promise<string> =>
      (await ask("POST", "/bookings", { kind: "play", size, start: at(days * DAY) })).body.id,
    async confirmed(days: number, size = "full"): Promise<string> {
      const id = await this.request(days, size);
      const { status } = await service.asOperator("POST", "/operator/confirm", { booking: id });
      expect(status).toBe(200);
      return id;
    },
    async paid(days: number, size = "full"): Promise<string> {
      const id = await this.confirmed(days, size);
      await pay(id);
      expect((await this.one(id)).state).toBe("booked");
      return id;
    },
  };
}

/** Whatever of it is a secret of one mode: Stripe's ids, which mean nothing in the other. */
const idsOf = (text: string): string[] =>
  text.match(/\b(cus|in|pi|ch|inpay|du)_[a-z]{20}\b/g) ?? [];

describe("a session paid by test card", () => {
  it("stays booked, and nobody owes or gets real money for it", async () => {
    await ready();
    const a = await lead("ann");
    const id = await a.paid(10);
    expect(await a.one(id)).toMatchObject({ paid: true, back: { cents: 19900 } });
    expect((await panel()).bookings[0]).not.toHaveProperty("tried");
    expect(await panel()).not.toHaveProperty("aside");

    await service.switchTo("live");
    const view = await a.one(id);
    expect(view).toMatchObject({ state: "booked", test: true, link: expect.any(String) });
    for (const gone of ["paid", "back", "cancelTimes", "freeUntil", "late", "due"]) {
      expect(view).not.toHaveProperty(gone);
    }
    expect(view.history.find((s: View) => s.what === "paid")).toMatchObject({ test: true });
    expect((await panel()).bookings[0]).toMatchObject({ state: "booked", tried: ["card"] });

    // Cancelled in the days in which all of it would come back: nothing does.
    const count = service.mails.length;
    expect((await a.ask("DELETE", `/bookings/${id}?credit=full`)).status).toBe(200);
    expect(await a.one(id)).not.toHaveProperty("refund");
    expect((await a.account()).credits).toEqual(CREDITS);
    expect((await panel()).refunds).toEqual([]);
    const mail = service.mails.slice(count).find((m) => m.address === a.email)!.mail.text;
    expect(mail).not.toMatch(/EUR|credit|money/i);
    await service.sweep();
    expect(service.stripe.calls).toEqual([]);
  });

  it("gives nothing back either if we cancel it, or if it fails through our fault", async () => {
    await ready();
    const a = await lead("ann");
    const [ours, failing] = [await a.paid(10), await a.paid(2)];
    await service.switchTo("live");
    await service.asOperator("DELETE", `/operator/bookings/${ours}`);
    expect(await a.one(ours)).not.toHaveProperty("exchange");
    expect((await a.ask("POST", `/bookings/${ours}/money`)).status).toBeGreaterThanOrEqual(400);
    service.time = START + 2 * DAY - HOUR;
    for (let n = 0; n < 75; n++) {
      service.time += 5 * 60_000;
      await service.watch(false);
    }
    const b = await lead("ann");
    expect((await b.account()).credits).toEqual(CREDITS);
    expect((await panel()).refunds).toEqual([]);
    expect(["booked", "over", "failed"]).toContain((await b.one(failing)).state);
  });

  it("has to be paid for real once its lead moves it, on its own conditions", async () => {
    await ready();
    const a = await lead("ann");
    const id = await a.paid(10);
    const before = await a.one(id);
    await service.switchTo("live");
    const moved = (await a.ask("PUT", `/bookings/${id}`, { start: at(12 * DAY) })).body;
    expect(moved).toMatchObject({ state: "requested", due: 199, freeHours: before.freeHours });
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect(await a.one(id)).toMatchObject({ state: "awaiting-payment", due: 199, test: true });
    expect(openFor(id)).toMatchObject({ livemode: true, total: 19900, number: "LIVE-0001" });
    await pay(id);
    const paid = await a.one(id);
    expect(paid).toMatchObject({ state: "booked", paid: true, back: { cents: 19900 } });
    expect(paid).not.toHaveProperty("test");
    expect((await panel()).bookings[0]).not.toHaveProperty("tried");
    expect(totalsOf((await reportOf()).months, "2027")).toMatchObject({
      ...{ "received.n": 1, "received.eur": 199, "sessions.n": 1, "requests.play.paid": 1 },
    });
  });

  it("stays as it is if the operator moves it", async () => {
    await ready();
    const a = await lead("ann");
    const id = await a.paid(10);
    await service.switchTo("live");
    await service.asOperator("PUT", `/operator/bookings/${id}`, { start: at(12 * DAY) });
    expect(await a.one(id)).toMatchObject({ state: "booked", test: true, start: at(12 * DAY) });
    expect((await a.account()).credits).toEqual(CREDITS);
  });
});

describe("what is not paid yet", () => {
  it("waits for the operator once more, and gets no real invoice by itself", async () => {
    await ready();
    const a = await lead("ann");
    const id = await a.confirmed(10);
    const old = openFor(id)!.id;
    await service.switchTo("live");
    await service.sweep();
    expect(await a.one(id)).toMatchObject({ state: "requested", due: 199 });
    expect(await a.one(id)).not.toHaveProperty("payPage");
    expect(service.stripe.calls).toEqual([]);
    expect((await panel()).bookings[0]).toMatchObject({ state: "requested", tried: [] });
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect(await a.one(id)).toMatchObject({ state: "awaiting-payment" });
    expect(openFor(id)!.id).not.toBe(old);
    await pay(id);
    expect(await a.one(id)).toMatchObject({ state: "booked", paid: true });
  });

  it("is told as declined, not as an earlier time that is lost, if the operator says no", async () => {
    await ready();
    const a = await lead("ann");
    const id = await a.confirmed(10);
    await service.switchTo("live");
    await service.asOperator("POST", "/operator/decline", { booking: id });
    expect(mailsTo(a.email).at(-1)!.text).not.toContain("the new time");
  });
});

describe("credits and refunds of the test mode", () => {
  it("cannot be spent, and are not paid out", async () => {
    await ready();
    const a = await lead("ann");
    // One came back as credit, one is due as money, and one was given.
    const [credit, money] = [await a.paid(10), await a.paid(11, "small")];
    await a.ask("DELETE", `/bookings/${credit}?credit=back`);
    await a.ask("DELETE", `/bookings/${money}?credit=money`);
    await service.grant(a.email, "medium", 2);
    expect((await a.account()).credits).toMatchObject({ full: 1, medium: 2 });
    const due = (await panel()).refunds;
    expect(due).toHaveLength(1);

    await service.switchTo("live");
    expect((await a.account()).credits).toEqual(CREDITS);
    const found = await panel();
    expect(found.refunds).toEqual([]);
    expect(found.aside).toEqual({
      credits: [
        { email: a.email, product: "medium", n: 2, gifts: 2 },
        { email: a.email, product: "full", n: 1, gifts: 0 },
      ],
      refunds: [{ email: a.email, cents: due[0].cents }],
    });
    expect((await a.one(money)).refund).toBeUndefined();
    const sent = await service.asOperator("POST", "/operator/refunds", { booking: money });
    expect(sent.body).toEqual({ error: "no-booking" });

    // The next session costs real money.
    const next = await a.confirmed(12);
    expect(await a.one(next)).toMatchObject({ state: "awaiting-payment", due: 199 });
    // What the operator gives now counts.
    await service.grant(a.email, "small");
    const free = await a.confirmed(13, "small");
    expect(await a.one(free)).toMatchObject({ state: "booked" });
    expect(await a.one(free)).not.toHaveProperty("test");
  });

  it("do not pay for what they had paid for: that costs its price again", async () => {
    await ready();
    const a = await lead("ann");
    await service.grant(a.email, "full");
    const id = await a.confirmed(10);
    expect(await a.one(id)).toMatchObject({ state: "booked" });
    await service.asOperator("PUT", "/operator/automatic", { on: false });
    const waiting = await (async () => {
      await service.grant(a.email, "small");
      const made = await a.confirmed(11, "small");
      await a.ask("PUT", `/bookings/${made}`, { start: at(12 * DAY) });
      return made;
    })();
    expect(await a.one(waiting)).toMatchObject({ state: "requested", paid: true });
    await service.switchTo("live");
    expect((await panel()).bookings.map((b: View) => b.tried)).toEqual([["credit"], ["credit"]]);
    const small = await a.one(waiting);
    expect(small.due).toBeGreaterThan(0);
    await service.asOperator("POST", "/operator/confirm", { booking: waiting });
    expect(await a.one(waiting)).toMatchObject({ state: "awaiting-payment", due: small.due });
    expect(openFor(waiting)!.total).toBe(small.due * 100);
    await a.ask("PUT", `/bookings/${id}`, { start: at(14 * DAY) });
    expect(await a.one(id)).toMatchObject({ state: "requested", due: 199 });
  });

  it("do not leave a price of 0 where a gift had paid and only that was written down", async () => {
    await ready();
    const a = await lead("ann");
    await service.grant(a.email, "full");
    const id = await a.confirmed(10);
    // As a release of 2026-12-25 wrote it.
    await service.database.atomically((tx) => {
      const { byCredit, ...old } = tx.bookings().find((b) => b.id === id)!;
      expect(byCredit).toEqual(["full"]);
      expect(old.prices).toEqual({ full: 0 });
      tx.putBooking(old);
    });
    await service.switchTo("live");
    expect((await panel()).bookings[0].tried).toEqual(["credit"]);
    await a.ask("PUT", `/bookings/${id}`, { start: at(12 * DAY) });
    expect(await a.one(id)).toMatchObject({ state: "requested", due: 199 });
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect(openFor(id)!.total).toBe(19900);
  });

  it("go with the account, and leave no address behind", async () => {
    await ready();
    const a = await lead("ann");
    const id = await a.paid(10);
    await a.ask("DELETE", `/bookings/${id}?credit=money`);
    await service.switchTo("live");
    await a.ask("DELETE", "/account");
    await panel();
    expect(service.database.dump()).not.toContain(a.email);
  });
});

describe("a payment marked by hand", () => {
  it("does not count either, and is told apart: it may have been real", async () => {
    await ready();
    const a = await lead("ann");
    await service.switchTo(undefined);
    const id = await a.confirmed(10);
    await service.asOperator("POST", "/operator/paid", { booking: id });
    const other = await a.confirmed(11);
    await service.asOperator("POST", "/operator/paid", { booking: other });
    await a.ask("DELETE", `/bookings/${other}?credit=money`);
    expect((await panel()).refunds).toHaveLength(1);
    await service.switchTo("live");
    const { bookings, aside, refunds } = await panel();
    expect(bookings.map((b: View) => b.tried)).toEqual([["hand"], ["hand"]]);
    expect(refunds).toEqual([]);
    expect(aside.refunds).toEqual([{ email: a.email, cents: 19900, hand: true }]);
  });

  it("stays owed for the operator to see, also if the account is gone, and back in the test mode", async () => {
    await ready();
    const [a, b] = [await lead("ann"), await lead("bob")];
    // One was paid by test card, which nobody owes once booking and account are gone.
    await b.ask("DELETE", `/bookings/${await b.paid(12)}?credit=money`);
    await service.switchTo(undefined);
    const id = await a.confirmed(10);
    await service.asOperator("POST", "/operator/paid", { booking: id });
    await a.ask("DELETE", `/bookings/${id}?credit=money`);
    for (const { ask } of [a, b]) await ask("DELETE", "/account");
    expect(dataOf().bookings.size).toBe(0);
    expect((await panel()).refunds).toHaveLength(2);

    await service.switchTo("live");
    const { refunds, aside } = await panel();
    expect(refunds).toEqual([]);
    expect(aside.refunds).toEqual([{ email: a.email, cents: 19900, hand: true }]);
    await service.sweep();
    expect((await panel()).aside).toEqual(aside);
    expect(service.database.dump()).not.toContain(b.email);

    await service.switchTo("test");
    expect((await panel()).refunds).toMatchObject([{ booking: id, cents: 19900, byHand: true }]);
  });
});

describe("Stripe's ids", () => {
  it("of the test mode never reach the live one, and its events are refused", async () => {
    await ready();
    const a = await lead("ann");
    const [first] = [await a.paid(10), await a.confirmed(11)];
    const gone = await a.paid(12);
    await a.ask("DELETE", `/bookings/${gone}?credit=money`);
    const known = new Set(idsOf(service.database.dump()));
    expect(known.size).toBeGreaterThan(3);
    const old = service.stripe.events.at(-1)!;

    await service.switchTo("live");
    // Signed with the live secret all the same: the event says itself that it is of the test mode.
    expect(await service.stripe.deliver(old, `${service.url}/stripe`)).toBe(400);
    for (let n = 0; n < 6; n++) {
      service.time += 3 * HOUR;
      await service.sweep();
      await service.asOperator("POST", "/operator/stripe", {});
    }
    await service.asOperator("POST", "/operator/stripe", { booking: first });
    const next = await a.paid(13);
    await a.ask("DELETE", `/bookings/${next}?credit=money`);
    await service.sweep();
    expect(service.stripe.calls.length).toBeGreaterThan(5);
    const told = JSON.stringify(service.stripe.calls);
    for (const id of known) expect(told).not.toContain(id);

    // What the panel shows of Stripe is the real one alone, and leads to its live pages.
    const { stripe } = (await service.asOperator("GET", "/operator/stripe")).body;
    expect(stripe.mode).toBe("live");
    const text = JSON.stringify(stripe);
    for (const id of known) expect(text).not.toContain(id);
    expect(text).toContain("https://dashboard.stripe.com/invoices/in_");
    expect(text).not.toContain("dashboard.stripe.com/test/");
    const [due] = (await panel()).refunds;
    expect(due).toMatchObject({ cents: 19900, number: "LIVE-0001" });
    expect(due.dashboard).toContain("https://dashboard.stripe.com/invoices/in_");
  });

  it("of the live mode are refused while it is the test mode's turn", async () => {
    await ready();
    const event = { id: "evt_x", type: "invoice.paid", livemode: true, data: { object: {} } };
    expect(await service.stripe.deliver(event, `${service.url}/stripe`)).toBe(400);
    const { body } = await service.asOperator("GET", "/operator/stripe");
    expect(body.stripe.mode).toBe("test");
  });
});

describe("the reports", () => {
  it("count real money only from then on, and how much was asked for as before", async () => {
    await ready();
    const a = await lead("ann");
    const id = await a.paid(10);
    await a.ask("DELETE", `/bookings/${await a.paid(11)}?credit=back`);
    // One that is counted for good already.
    const b = await lead("bob");
    await b.paid(3);
    await b.ask("DELETE", "/account");
    await service.asOperator("POST", "/operator/corrections", {
      ...{ id: "a".repeat(32), day: "2027-01-04", cents: -500, why: "other" },
    });
    const before = totalsOf((await reportOf()).months, "2027");
    expect(before).toMatchObject({ "received.n": 3, "returned.n": 1, "corrected.n": 1 });
    expect(await reportOf()).not.toHaveProperty("live");

    await service.switchTo("live");
    const report = await reportOf();
    const after = totalsOf(report.months, "2027");
    expect(report.live).toBe(new Date(dataOf().reports.live!).toISOString());
    expect(report.corrections).toEqual([]);
    const money = /^(received|returned|corrected|kept|sold|sessions|customers|credits|open)\./;
    expect(Object.keys(after).filter((key) => money.test(key))).toEqual([]);
    expect(after["requests.play.paid"]).toBeUndefined();
    expect(after["requests.play.all"]).toBe(before["requests.play.all"]);
    expect(after["requests.play.confirmed"]).toBe(before["requests.play.confirmed"]);
    // Also once such a session is over and forgotten.
    service.time = START + 200 * DAY;
    // Signed out by then.
    service.operator = "";
    await service.sweep();
    expect(dataOf().bookings.has(id)).toBe(false);
    const later = totalsOf((await reportOf()).months, "2027");
    expect(Object.keys(later).filter((key) => money.test(key))).toEqual([]);
  });
});

describe("the switch itself", () => {
  it("is said to the operator, with the opening times", async () => {
    await ready();
    const said = async () =>
      (await service.asOperator("GET", "/operator/opening")).body.automatic.stripe;
    expect(await said()).toBe("test");
    await service.switchTo("live");
    expect(await said()).toBe("live");
  });

  it("changes a record once: what is done again changes nothing", async () => {
    await ready();
    const a = await lead("ann");
    await a.paid(10);
    await a.confirmed(11);
    await service.grant(a.email, "small");
    await service.switchTo("live");
    await panel();
    const first = service.database.dump();
    await panel();
    expect(service.database.dump()).toBe(first);
  });

  it("off keeps what is real real, and what was a test a test", async () => {
    await ready();
    const a = await lead("ann");
    await a.paid(10);
    await service.switchTo("live");
    const real = await a.paid(11);
    await a.ask("DELETE", `/bookings/${real}?credit=back`);
    await service.switchTo(undefined);
    expect((await a.account()).credits).toMatchObject({ full: 1 });
    expect((await panel()).bookings.map((b: View) => b.tried)).toEqual([["card"], undefined]);
    // On again: nothing has changed.
    await service.switchTo("live");
    expect((await a.account()).credits).toMatchObject({ full: 1 });
  });

  it("back to the test mode works as long as there is no real money", async () => {
    await ready();
    const a = await lead("ann");
    await service.grant(a.email, "small", 2);
    await service.switchTo("live");
    expect((await a.account()).credits).toEqual(CREDITS);
    await service.switchTo("test");
    expect((await a.account()).credits).toMatchObject({ small: 2 });
    const id = await a.paid(10);
    await service.switchTo("live");
    expect((await a.account()).credits).toEqual(CREDITS);
    expect(await a.one(id)).toMatchObject({ test: true });
  });

  it("and is refused as soon as there is: made-up cards would buy with it", async () => {
    await ready();
    const a = await lead("ann");
    await service.switchTo("live");
    await a.paid(10);
    const before = service.database.dump();
    await service.switchTo("test");
    const { status, body } = await a.ask("GET", "/account");
    expect([status, body.error]).toEqual([503, "real-money"]);
    expect(service.database.dump()).toBe(before);
    await expect(service.database.atomically((tx) => tx.enter("test", 0))).rejects.toMatchObject({
      reason: "real-money",
    } satisfies Partial<Refusal>);
  });
});
