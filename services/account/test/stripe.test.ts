/**
 * Paying through Stripe, against a stand-in written from its API reference (`stripe/fake.ts`): one
 * invoice for each confirmed booking, paid only by what Stripe says itself, once, whatever comes
 * twice, late, in another order or not at all.
 */
import { describe, expect, it } from "vitest";
import { priceOf } from "@couch-crawl/protocol";
import type { Bill } from "../src/database";
import { Invoicing } from "../src/invoices";
import { loadFonts } from "../src/invoice/fonts";
import { API_VERSION, StripeClient, encodeForm, isKeyOf } from "../src/stripe/client";
import type { RefundView } from "../src/refunds";
import { FAKE_KEYS, FakeStripe, decodeForm, fakeKeys } from "../src/stripe/fake";
import { EVENTS, type BillView, type StripeView } from "../src/stripe/payments";
import { isSigned, sign } from "../src/stripe/signature";
import { BILLING, DAY, HOUR, START, at, testService } from "./helpers";

const LEAD = "lead@example.test";
const DETAILS = {
  ...{ name: "Max Muster", street: "Musterweg 2", zip: "00000", city: "Musterstadt" },
  ...{ country: "DE", email: "", taxNumber: "12/345/67890", vatId: "", iban: "", bic: "" },
  ...{ accountHolder: "", paymentDays: 14, replyTo: "", smallBusiness: true },
};
const PLAY = { kind: "play", start: at(5 * DAY + 9 * HOUR), size: "full" };

describe("the client", () => {
  it("encodes as Stripe reads it", () => {
    const params = { a: { b: [{ c: 1 }, { c: "x y&z" }] }, d: false, e: undefined };
    expect(encodeForm(params)).toBe(
      "a%5Bb%5D%5B0%5D%5Bc%5D=1&a%5Bb%5D%5B1%5D%5Bc%5D=x%20y%26z&d=false",
    );
    expect(decodeForm(encodeForm(params))).toEqual({ a: { b: { 0: { c: "1" }, 1: { c: "x y&z" } } }, d: "false" }); // prettier-ignore
  });

  const modes = ["test", "live"] as const;

  it.each(modes)(
    "takes keys of its own mode only, and sends nothing with another: %s",
    async (mode) => {
      const other = mode === "test" ? "live" : "test";
      expect(isKeyOf(mode, fakeKeys(mode).key)).toBe(true);
      const fake = await new FakeStripe({ mode }).start();
      for (const kind of [`sk_${other}_`, `rk_${other}_`, `pk_${mode}_`, ""]) {
        const key = `${kind}${"a".repeat(24)}`;
        expect(isKeyOf(mode, key)).toBe(false);
        const keys = async () => ({ key, webhooks: [] });
        const client = new StripeClient({ mode, keys, url: fake.url });
        await expect(client.get("/v1/invoices")).rejects.toMatchObject({
          code: `not-a-${mode}-key`,
        });
      }
      expect(fake.calls).toEqual([]);
      await fake.close();
    },
  );

  it.each(modes)("refuses an answer from the other mode, also within a list: %s", async (mode) => {
    const fake = await new FakeStripe({ mode }).start();
    const code = mode === "live" ? "test-mode" : "live-mode";
    fake.invoices.set("in_x", { id: "in_x", customer: "cus_x", livemode: mode !== "live" });
    fake.invoices.set("in_y", { id: "in_y", customer: "cus_y", livemode: mode === "live" });
    const client = new StripeClient({ mode, keys: async () => fake.keys, url: fake.url });
    await expect(client.get("/v1/invoices/in_x")).rejects.toMatchObject({ code });
    await expect(client.get("/v1/invoices", { customer: "cus_x" })).rejects.toMatchObject({ code });
    expect(await client.get("/v1/invoices/in_y")).toMatchObject({ id: "in_y" });
    expect(await client.get("/v1/invoices", { customer: "cus_y" })).toMatchObject({ data: [{}] });
    await fake.close();
  });
});

describe("signatures", () => {
  const now = START;
  const seconds = START / 1000;
  const right = sign("{}", "whsec_a", seconds);

  it("is the HMAC of the time and the body", () => {
    // Computed apart from this code: printf '1.{}' | openssl dgst -sha256 -hmac whsec_a
    expect(sign("{}", "whsec_a", 1)).toBe(
      "7aaed73a0f45f657eacd5c9b580562745d6023b1e3e6d17dce076b81940aa046",
    );
  });

  it("takes any of several secrets and signatures", () => {
    expect(isSigned("{}", `t=${seconds},v1=${right}`, ["whsec_b", "whsec_a"], now)).toBe(true);
    const two = `t=${seconds},v1=${"0".repeat(64)},v1=${right},v0=${right}`;
    expect(isSigned("{}", two, ["whsec_a"], now)).toBe(true);
  });

  it("refuses what is changed, old, from the future or malformed", () => {
    const header = `t=${seconds},v1=${right}`;
    expect(isSigned("{} ", header, ["whsec_a"], now)).toBe(false);
    expect(isSigned("{}", header, ["whsec_b"], now)).toBe(false);
    expect(isSigned("{}", header, [], now)).toBe(false);
    expect(isSigned("{}", header, [""], now)).toBe(false);
    expect(isSigned("{}", header, ["whsec_a"], now + 5 * 60_000)).toBe(true);
    expect(isSigned("{}", header, ["whsec_a"], now + 5 * 60_000 + 1)).toBe(false);
    expect(isSigned("{}", header, ["whsec_a"], now - 5 * 60_000 - 1)).toBe(false);
    for (const bad of [undefined, "", "t=,v1=", `v1=${right}`, `t=${seconds},v0=${right}`, `t=${seconds + 1},v1=${right}`]) {
      expect(isSigned("{}", bad, ["whsec_a"], now)).toBe(false);
    } // prettier-ignore
  });
});

describe("a booking through Stripe", () => {
  const service = testService({ stripe: true });
  const stripe = () => service.stripe;

  async function ready(settings: object = {}): Promise<string> {
    await service.open(3);
    const saved = await service.asOperator("PUT", "/operator/settings", {
      ...DETAILS,
      ...settings,
    });
    expect(saved.status).toBe(204);
    return service.signIn(LEAD);
  }
  const bookingOf = async (token: string, index = 0) =>
    (await service.ask("GET", "/account", undefined, token)).body.bookings[index];
  const viewed = async (): Promise<StripeView> =>
    (await service.asOperator("GET", "/operator/stripe")).body.stripe;
  const bills = (): Promise<Bill[]> => service.database.atomically((tx) => tx.bills());
  const invoices = () => [...stripe().invoices.values()];
  const send = (event: unknown): Promise<number> =>
    stripe().deliver(event as Record<string, unknown>, `${service.url}/stripe`);
  /** Sends all events that have not been sent, and says how they were answered. */
  let sent = 0;
  async function sendAll(): Promise<number[]> {
    const answers: number[] = [];
    if (sent > stripe().events.length) sent = 0;
    for (; sent < stripe().events.length; sent++) answers.push(await send(stripe().events[sent]));
    return answers;
  }
  const mailsTo = (address: string): string[] =>
    service.mails.filter((m) => m.address === address).map((m) => m.mail.subject);
  const paidMails = (): number => mailsTo(LEAD).filter((s) => s === "Your Wickwardens link").length;
  const newMoney = async () => {
    const { months } = (await service.asOperator("GET", "/operator/reports")).body;
    const sum = (key: string): number =>
      Object.values(months as Record<string, Record<string, number>>).reduce(
        (all, month) => all + (month[key] ?? 0),
        0,
      );
    return { n: sum("received.n"), eur: sum("received.eur"), corrected: sum("corrected.cents") };
  };

  it("gets an invoice with our own price and what the law wants, and a page to pay on", async () => {
    sent = 0;
    const token = await ready();
    const billing = { ...BILLING, vatId: "DE123456789", po: "PO 7" };
    const made = await service.confirmed(token, { ...PLAY, host: "kickoff", billing, due: 1 });
    expect(made.body.state).toBe("awaiting-payment");
    const [invoice, ...others] = invoices();
    expect(others).toEqual([]);
    expect(invoice).toMatchObject({
      ...{ status: "open", currency: "eur", total: 24900, number: "TEST-0001" },
      footer: expect.stringMatching(/Musterweg 2[^]*12\/345\/67890[^]*§ 19 UStG[^]*§ 19 UStG/),
      custom_fields: [
        { name: "Date of service", value: "2027-01-09" },
        { name: "Tax number (issuer)", value: "12/345/67890" },
        { name: "Your VAT ID", value: "DE123456789" },
        { name: "Your order number", value: "PO 7" },
      ],
    });
    expect(invoice!.lines.data.map((l: { amount: number }) => l.amount)).toEqual([19900, 5000]);
    expect(invoice!.lines.data[0].tax_amounts).toBeUndefined();
    expect([...stripe().customers.values()][0]).toMatchObject({
      name: BILLING.company,
      email: LEAD,
      address: { line1: BILLING.street, country: "DE" },
    });
    // Before the session, and no later than the payment term.
    expect(invoice!.due_date * 1000).toBe(Date.parse(PLAY.start));
    const booking = await bookingOf(token);
    expect(booking.payPage).toBe(invoice!.hosted_invoice_url);
    expect(booking.link).toBeUndefined();
    const mail = service.mails.filter((m) => m.address === LEAD).at(-1)!.mail;
    expect(mail.subject).toMatch(/payment is next/);
    expect(mail.text).toContain(invoice!.hosted_invoice_url);
    const { body } = await service.ask("GET", "/account", undefined, token);
    expect(body).toMatchObject({ payOnline: false, stripe: true });
  });

  it("writes on every call which version it speaks and a key of its own", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    const posts = stripe().calls.filter(({ what }) => what.startsWith("POST"));
    expect(posts.map(({ what }) => what.replace(/in_\w+/, "id"))).toEqual([
      ...["POST /v1/customers", "POST /v1/invoices"],
      ...["POST /v1/invoices/id/add_lines", "POST /v1/invoices/id/finalize"],
    ]);
    expect(new Set(posts.map(({ key }) => key)).size).toBe(4);
    expect(API_VERSION).toBe("2026-12-16.endive");
  });

  it("is paid by the signed webhook, once, also if everything comes twice", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    const id = invoices()[0]!.id as string;
    await stripe().pay(id);
    // Paid at Stripe, but nobody has said so yet.
    expect((await bookingOf(token)).state).toBe("awaiting-payment");
    sent = 0;
    expect(await sendAll()).toEqual([200, 200]);
    sent = 0;
    expect(await sendAll()).toEqual([200, 200]);
    const booking = await bookingOf(token);
    expect(booking).toMatchObject({ state: "booked", paid: true });
    expect(booking.link).toBeDefined();
    expect(booking.payPage).toBeUndefined();
    expect(paidMails()).toBe(1);
    expect(await newMoney()).toEqual({ n: 1, eur: 199, corrected: 0 });
    const { bills: shown, months, fetched, mode } = await viewed();
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({
      ...{ state: "paid", number: "TEST-0001", cents: 19900, method: "card", fee: 324 },
      ...{ left: 19576, came: "paid" },
      dashboard: `https://dashboard.stripe.com/test/invoices/${id}`,
    });
    expect(fetched).toBeDefined();
    expect(mode).toBe("test");
    expect(months).toEqual([
      {
        month: "2027-01",
        ...{ issued: { n: 1, cents: 19900 }, open: { n: 0, cents: 0 } },
        ...{ paid: { n: 1, cents: 19900 }, back: 0, fee: 324, left: 19576, unknown: 0 },
      },
    ]);
  });

  it("believes no webhook that is not signed, and nothing that one says", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    const invoice = { ...invoices()[0], status: "paid", total: 19900 };
    const event = { type: "invoice.paid", livemode: false, data: { object: invoice } };
    const post = (body: string, signature?: string) =>
      fetch(`${service.url}/stripe`, {
        ...{ method: "POST", body },
        headers: signature ? { "stripe-signature": signature } : {},
      });
    const before = stripe().calls.length;
    expect((await post(JSON.stringify(event))).status).toBe(400);
    const other = stripe().signed(event, "whsec_another");
    const answer = await post(other.body, other.signature);
    expect([answer.status, await answer.json()]).toEqual([400, { error: "bad-signature" }]);
    const old = stripe().signed(event, undefined, service.time / 1000 - 301);
    expect((await post(old.body, old.signature)).status).toBe(400);
    const live = stripe().signed({ ...event, livemode: true });
    expect((await post(live.body, live.signature)).status).toBe(400);
    expect((await post("x".repeat(300_000), "t=1,v1=0")).status).toBe(413);
    expect(stripe().calls.length).toBe(before);
    // Signed, but Stripe itself says that it is open.
    expect(await send(event)).toBe(200);
    expect((await bookingOf(token)).state).toBe("awaiting-payment");
    for (const object of [null, {}, { object: "invoice", id: "in_none" }, { object: "charge", id: 7 }]) {
      expect(await send({ type: "x", livemode: false, data: { object } })).toBe(200);
    } // prettier-ignore
    expect(await send(null)).toBe(400);
  });

  it("takes a second secret while an endpoint is replaced", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    service.keys = { ...FAKE_KEYS, webhooks: ["whsec_new", ...FAKE_KEYS.webhooks] };
    await stripe().pay(invoices()[0]!.id as string);
    sent = 0;
    expect(await sendAll()).toEqual([200, 200]);
    expect((await bookingOf(token)).state).toBe("booked");
  });

  it("asks Stripe to send again if it cannot be asked itself", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    await stripe().pay(invoices()[0]!.id as string);
    stripe().trouble = [{ what: /GET .*invoices\/in/, kind: "lost" }];
    const paid = stripe().events.at(-1);
    expect(await send(paid)).toBe(503);
    expect((await bookingOf(token)).state).toBe("awaiting-payment");
    expect(await send(paid)).toBe(200);
    expect((await bookingOf(token)).state).toBe("booked");
  });

  it("can be marked as paid by nobody, and gets no invoice of our own", async () => {
    const token = await ready();
    const { body } = await service.confirmed(token, PLAY);
    const paid = await service.asOperator("POST", "/operator/paid", { booking: body.id });
    expect([paid.status, paid.body]).toEqual([409, { error: "stripe" }]);
    const own = { booking: body.id, billing: BILLING, preview: false };
    expect((await service.asOperator("POST", "/operator/invoices", own)).status).toBe(409);
    expect((await service.ask("POST", "/payments", { booking: body.id }, token)).status).toBe(409);
    expect((await bookingOf(token)).state).toBe("awaiting-payment");
    const list = (await service.asOperator("GET", "/operator/bookings")).body.bookings;
    expect(list[0].byHand).toBeUndefined();
  });

  it("is not asked for while the operator's details are missing", async () => {
    await service.open();
    const token = await service.signIn(LEAD);
    const refused = await service.confirmed(token, PLAY);
    expect([refused.status, refused.body]).toEqual([409, { error: "no-settings" }]);
    expect((await bookingOf(token)).state).toBe("requested");
    // A trial needs none, nor does a session that a credit covers.
    await service.grant(LEAD, "full");
    const [first] = (await service.asOperator("GET", "/operator/bookings")).body.bookings;
    const again = await service.asOperator("POST", "/operator/confirm", { booking: first.id });
    expect(again.body.state).toBe("booked");
    expect(stripe().calls).toEqual([]);
  });

  it("bills only what credits do not pay, and says so", async () => {
    const token = await ready();
    await service.grant(LEAD, "host-kickoff");
    await service.confirmed(token, { ...PLAY, host: "kickoff" });
    expect(invoices()[0]).toMatchObject({
      total: priceOf("full") * 100,
      description: expect.stringContaining("Paid by credit and not billed here: Host for"),
    });
  });

  it("shows VAT within the price once that switch is set", async () => {
    const token = await ready({ smallBusiness: false });
    await service.confirmed(token, PLAY);
    const [invoice] = invoices();
    expect(invoice!.total).toBe(19900);
    expect(invoice!.footer).not.toContain("§ 19");
    const [tax] = Object.values(invoice!.lines.data[0].tax_amounts) as Record<string, unknown>[];
    expect(tax).toMatchObject({ amount: "3177", taxable_amount: "16723" });
    expect(tax!.tax_rate_data).toMatchObject({ inclusive: "true", percentage: "19" });
  });

  describe("when Stripe does not answer", () => {
    for (const [name, what] of [
      ["customer", /POST \/v1\/customers/],
      ["invoice", /POST \/v1\/invoices$/],
      ["lines", /add_lines/],
      ["finalization", /finalize/],
    ] as const) {
      for (const kind of ["down", "lost"] as const) {
        it(`goes on later, without a second invoice (${name}, ${kind})`, async () => {
          const token = await ready();
          stripe().trouble = [{ what, kind }];
          const { status, body } = await service.confirmed(token, PLAY);
          expect([status, body.state]).toEqual([200, "awaiting-payment"]);
          expect(mailsTo(LEAD)).not.toContain(
            "Your Wickwardens request is confirmed: payment is next",
          );
          expect((await viewed()).bills[0]).toMatchObject({
            ...{ state: "making", problem: kind === "down" ? "api_error" : "no-answer" },
          });
          // Not before its time.
          const calls = stripe().calls.length;
          await service.sweep();
          expect(stripe().calls.length).toBe(calls);
          service.time += 5 * 60_000;
          await service.sweep();
          const open = invoices().filter(({ status: state }) => state === "open");
          expect(open).toHaveLength(1);
          expect(open[0]!.total).toBe(19900);
          expect(invoices()).toHaveLength(1);
          expect((await bookingOf(token)).payPage).toBeDefined();
          await service.sweep();
          expect(mailsTo(LEAD).filter((s) => s.includes("payment is next"))).toHaveLength(1);
        });
      }
    }

    it("finds its own invoice also after a key is forgotten", async () => {
      const token = await ready();
      stripe().trouble = [{ what: /POST \/v1\/invoices$/, kind: "lost" }];
      await service.confirmed(token, PLAY);
      // As after a day: Stripe no longer knows the key.
      (stripe() as unknown as { answers: Map<string, unknown> }).answers.clear();
      service.time += DAY;
      await service.sweep();
      expect(invoices()).toHaveLength(1);
      expect(invoices()[0]!.status).toBe("open");
    });
  });

  describe("that falls through", () => {
    it("has its invoice voided when the lead withdraws it", async () => {
      const token = await ready();
      const { body } = await service.confirmed(token, PLAY);
      await service.ask("DELETE", `/bookings/${body.id}`, undefined, token);
      expect(invoices()[0]!.status).toBe("void");
      expect((await viewed()).bills[0]).toMatchObject({ state: "void", cents: 19900 });
      expect((await viewed()).months).toEqual([]);
    });

    it("has it voided when it lapses, and later if Stripe is away", async () => {
      const token = await ready();
      await service.confirmed(token, PLAY);
      stripe().trouble = [{ what: /void/, kind: "down" }];
      service.time = Date.parse(PLAY.start);
      await service.sweep();
      expect(invoices()[0]!.status).toBe("open");
      expect((await viewed()).bills[0]).toMatchObject({ ending: true, problem: "api_error" });
      service.time += 10 * 60_000;
      await service.sweep();
      expect(invoices()[0]!.status).toBe("void");
    });

    it("has it voided when the account goes, and forgets whose it was", async () => {
      const token = await ready();
      await service.confirmed(token, PLAY);
      expect((await service.ask("DELETE", "/account", undefined, token)).status).toBe(204);
      expect(invoices()[0]!.status).toBe("void");
      expect(service.database.dump()).not.toContain(BILLING.company);
      expect(JSON.stringify(await bills())).not.toContain("lead@");
    });

    it("never opens an invoice for a booking cancelled while that is made", async () => {
      const token = await ready();
      stripe().trouble = [{ what: /finalize/, kind: "down" }];
      const { body } = await service.confirmed(token, PLAY);
      await service.asOperator("DELETE", `/operator/bookings/${body.id}`);
      expect(invoices()).toEqual([]);
      expect(await bills()).toEqual([]);
    });

    it("gives a credit for money that came too late, once", async () => {
      const token = await ready();
      const { body } = await service.confirmed(token, PLAY);
      await stripe().pay(invoices()[0]!.id as string);
      // Cancelled before the webhook arrives: Stripe refuses to void what is paid.
      await service.ask("DELETE", `/bookings/${body.id}`, undefined, token);
      sent = 0;
      expect(await sendAll()).toEqual([200, 200]);
      const { body: account } = await service.ask("GET", "/account", undefined, token);
      expect(account.credits.full).toBe(1);
      expect(account.bookings[0].state).toBe("cancelled");
      expect((await viewed()).bills[0]).toMatchObject({ state: "paid", came: "credit" });
      const told = service.mails.filter(({ mail }) => mail.text.includes("back in your account"));
      expect(told.map(({ address }) => address)).toEqual([LEAD]);
      expect(await newMoney()).toEqual({ n: 1, eur: 199, corrected: 0 });
      // It is worth what was paid.
      const reports = (await service.asOperator("GET", "/operator/reports")).body;
      expect(reports.credits.full).toMatchObject({ n: 1, eur: 199 });
    });

    it("says after a declined time change, too, that the whole session is cancelled", async () => {
      const token = await ready();
      const { body } = await service.confirmed(token, PLAY);
      // The invoice cannot be voided when a new time is asked for, and is paid after our no.
      stripe().trouble = [{ what: /void/, kind: "down" }];
      const start = at(6 * DAY + 11 * HOUR);
      const path = `/bookings/${body.id}`;
      expect((await service.ask("PUT", path, { start }, token)).status).toBe(200);
      await service.asOperator("POST", "/operator/decline", { booking: body.id });
      await stripe().pay(invoices()[0]!.id as string);
      const before = service.mails.length;
      sent = 0;
      await sendAll();
      expect((await viewed()).bills[0]).toMatchObject({ state: "paid", came: "credit" });
      const [told, ...more] = service.mails.slice(before).filter((m) => m.address === LEAD);
      expect(more).toEqual([]);
      expect(told!.mail.subject).toContain("session is cancelled");
      expect(told!.mail.text).toContain("What was paid is back in your account as credit.");
    });

    it("does not send the first mail of a lapsed one after that", async () => {
      const token = await ready();
      const { body } = await service.confirmed(token, PLAY);
      service.time = Date.parse(PLAY.start);
      stripe().trouble = [{ what: /void/, kind: "down" }];
      await service.sweep();
      const credits = () => service.database.atomically((tx) => tx.account(LEAD)!.credits.full);
      expect(await credits()).toBe(0);
      // As if the function had ended before that mail was out.
      await service.database.atomically((tx) => {
        const found = tx.bookings().find(({ id }) => id === body.id)!;
        expect(found.state).toBe("lapsed");
        tx.putBooking({ ...found, toTell: { id: "lapsed", at: service.time, held: [] } });
      });
      // The invoice could not be voided yet, and is paid now.
      await stripe().pay(invoices()[0]!.id as string);
      sent = 0;
      expect(await sendAll()).toEqual([200, 200]);
      expect(await credits()).toBe(1);
      const before = service.mails.length;
      service.time += 5 * 60_000;
      await service.watch(undefined);
      expect(service.mails).toHaveLength(before);
    });

    it("leaves money for a deleted account to the operator, and counts it", async () => {
      const token = await ready();
      await service.confirmed(token, PLAY);
      await stripe().pay(invoices()[0]!.id as string);
      await service.ask("DELETE", "/account", undefined, token);
      expect((await viewed()).bills[0]).toMatchObject({ state: "paid", came: "refund" });
      expect(await newMoney()).toMatchObject({ n: 1, eur: 199 });
    });
  });

  describe("that is moved", () => {
    it("gets a new invoice when we move it to another day, not on the same day", async () => {
      const token = await ready();
      const { body } = await service.confirmed(token, PLAY);
      const move = (start: string) =>
        service.asOperator("PUT", `/operator/bookings/${body.id}`, { start });
      await move(at(5 * DAY + 11 * HOUR));
      expect(invoices().map(({ status }) => status)).toEqual(["open"]);
      await move(at(6 * DAY + 11 * HOUR));
      expect(invoices().map(({ status }) => status)).toEqual(["void", "open"]);
      expect(invoices()[1]!.custom_fields[0].value).toBe("2027-01-10");
      expect((await bookingOf(token)).payPage).toBe(invoices()[1]!.hosted_invoice_url);
    });

    it("keeps what was paid when the lead asks for another time meanwhile", async () => {
      const token = await ready();
      const { body } = await service.confirmed(token, PLAY);
      await stripe().pay(invoices()[0]!.id as string);
      await service.ask("PUT", `/bookings/${body.id}`, { start: at(7 * DAY) }, token);
      const booking = await bookingOf(token);
      expect(booking).toMatchObject({ state: "requested", due: 0 });
      const again = await service.asOperator("POST", "/operator/confirm", { booking: body.id });
      expect(again.body.state).toBe("booked");
      expect(invoices()).toHaveLength(1);
      expect(await newMoney()).toMatchObject({ n: 1, eur: 199 });
      // The operator sees that the paid invoice names the old day.
      expect((await viewed()).bills[0]).toMatchObject({ otherDay: true });
    });
  });

  describe("and money that goes back", () => {
    async function paid(): Promise<{ token: string; id: string }> {
      const token = await ready();
      await service.confirmed(token, PLAY);
      const id = invoices()[0]!.id as string;
      await stripe().pay(id);
      sent = 0;
      await sendAll();
      return { token, id };
    }
    const bill = async (): Promise<BillView> => (await viewed()).bills[0]!;

    it("is shown and taken off the reports, each part once", async () => {
      const { token, id } = await paid();
      await stripe().refund(id, 5000);
      await sendAll();
      await send(stripe().events.at(-1));
      expect(await bill()).toMatchObject({
        refunded: 5000,
        left: 14576,
        method: "card",
      });
      expect(await newMoney()).toEqual({ n: 1, eur: 199, corrected: -5000 });
      await stripe().refund(id);
      await sendAll();
      expect(await newMoney()).toEqual({ n: 1, eur: 199, corrected: -19900 });
      expect((await viewed()).months[0]).toMatchObject({ back: 19900, fee: 324, left: -324 });
      expect((await bill()).stillBooked).toBe(true);
      // The booking is not touched: that is for the operator to say.
      expect((await bookingOf(token)).state).toBe("booked");
    });

    it("comes back in the reports if a dispute is won", async () => {
      const { id } = await paid();
      const dispute = await stripe().dispute(id);
      await sendAll();
      expect(await bill()).toMatchObject({
        ...{ taken: 19900, dispute: "needs_response", fee: 2324, left: -2324 },
      });
      expect((await newMoney()).corrected).toBe(-19900);
      expect((await bill()).stillBooked).toBe(true);
      dispute.status = "won";
      dispute.balance_transactions.push({ amount: 19900, fee: -2000, currency: "eur" });
      await stripe().tell("charge.dispute.closed", dispute);
      await sendAll();
      expect((await newMoney()).corrected).toBe(0);
      expect(await bill()).toMatchObject({ dispute: "won", fee: 324, left: 19576 });
      expect((await bill()).stillBooked).toBeUndefined();
    });

    it("is no longer pointed out once the session is cancelled or over", async () => {
      const { token, id } = await paid();
      expect((await bill()).stillBooked).toBeUndefined();
      await stripe().refund(id);
      await sendAll();
      const booking = (await bookingOf(token)).id;
      const now = service.time;
      service.time = START + 6 * DAY;
      expect((await bill()).stillBooked).toBeUndefined();
      service.time = now;
      expect((await bill()).stillBooked).toBe(true);
      expect((await service.asOperator("DELETE", `/operator/bookings/${booking}`)).status).toBe(
        200,
      );
      expect((await bill()).stillBooked).toBeUndefined();
    });

    const owed = async () =>
      (await service.asOperator("GET", "/operator/bookings")).body.refunds as RefundView[];
    const cancel = async (token: string, told: string) =>
      service.ask(
        "DELETE",
        `/bookings/${(await bookingOf(token)).id}?credit=${told}`,
        undefined,
        token,
      );

    it("is due after a cancellation until Stripe says that it was sent", async () => {
      const { token, id } = await paid();
      const booking = (await bookingOf(token)).id;
      expect((await bookingOf(token)).back).toEqual({ step: "full", cents: 19900, percent: 100 });
      expect((await cancel(token, "money")).status).toBe(200);
      const since = new Date(service.time).toISOString();
      const [due] = await owed();
      expect(due).toEqual({
        ...{ booking, email: LEAD, company: BILLING.company, start: PLAY.start },
        ...{ cents: 19900, percent: 100, since, by: "2027-01-18" },
        ...{ number: stripe().invoices.get(id)!.number, dashboard: (await bill()).dashboard },
      });
      expect(due).not.toHaveProperty("byHand");
      // No credit beside it, and no money has moved yet.
      expect((await service.ask("GET", "/account", undefined, token)).body.credits.full).toBe(0);
      expect((await newMoney()).corrected).toBe(0);
      // Nobody can say it was sent but Stripe.
      const said = await service.asOperator("POST", "/operator/refunds", { booking });
      expect([said.status, said.body.error]).toEqual([409, "stripe"]);

      await stripe().refund(id, 5000);
      await sendAll();
      expect((await owed())[0]).toMatchObject({ sent: 5000 });
      expect((await owed())[0]).not.toHaveProperty("done");
      await stripe().refund(id);
      await sendAll();
      expect((await owed())[0]).toMatchObject({ sent: 19900, done: expect.any(String) });
      expect((await bookingOf(token)).refund).toMatchObject({ sent: expect.any(String) });
      // Taken off the reports once.
      expect(await newMoney()).toEqual({ n: 1, eur: 199, corrected: -19900 });
      expect(await bill()).not.toHaveProperty("twice");
    });

    it("is due again if the refund fails, and is not lost with the account", async () => {
      const { token, id } = await paid();
      await cancel(token, "money");
      expect((await service.ask("DELETE", "/account?credit=none", undefined, token)).status).toBe(
        204,
      );
      expect((await owed())[0]).toMatchObject({ email: LEAD, cents: 19900 });
      await stripe().refund(id);
      await sendAll();
      expect((await owed())[0]).toHaveProperty("done");
      await stripe().refund(id, -19900);
      await sendAll();
      expect((await owed())[0]).not.toHaveProperty("done");
      await stripe().refund(id);
      await sendAll();
      await service.sweep();
      expect(await owed()).toEqual([]);
      expect(service.database.dump()).not.toContain(LEAD);
    });

    it("counts what the payer's bank has taken back", async () => {
      const { token, id } = await paid();
      await cancel(token, "money");
      await stripe().dispute(id);
      await sendAll();
      expect((await owed())[0]).toMatchObject({ disputed: true, done: expect.any(String) });
    });

    it("is pointed out when it is there as a credit too", async () => {
      const { token, id } = await paid();
      await cancel(token, "back");
      expect(await owed()).toEqual([]);
      expect(await bill()).not.toHaveProperty("twice");
      await stripe().refund(id);
      await sendAll();
      expect(await bill()).toMatchObject({ twice: true });
      await service.grant(LEAD, "full", -1);
      expect(await bill()).not.toHaveProperty("twice");
    });

    it("can be had for what came after the booking had fallen through", async () => {
      const token = await ready();
      await service.confirmed(token, PLAY);
      const id = invoices()[0]!.id as string;
      await stripe().pay(id);
      // Cancelled before the webhook arrives.
      await cancel(token, "back");
      sent = 0;
      await sendAll();
      const found = await bookingOf(token);
      expect(found).toMatchObject({ state: "cancelled", exchange: 19900 });
      expect((await service.ask("POST", `/bookings/${found.id}/money`, {}, token)).status).toBe(
        200,
      );
      expect((await service.ask("GET", "/account", undefined, token)).body.credits.full).toBe(0);
      expect((await owed())[0]).toMatchObject({ cents: 19900 });
    });

    it("knows what a credit note took off before it was paid", async () => {
      const token = await ready();
      await service.confirmed(token, PLAY);
      const [invoice] = invoices();
      invoice!.pre_payment_credit_notes_amount = 4900;
      await stripe().pay(invoice!.id as string);
      sent = 0;
      await sendAll();
      expect((await bookingOf(token)).state).toBe("booked");
      expect(await newMoney()).toEqual({ n: 1, eur: 199, corrected: -4900 });
      expect(await bill()).toMatchObject({ credited: 4900, left: 15000 - 250 });
    });
  });

  it("finds out by itself what no webhook has said", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    await stripe().pay(invoices()[0]!.id as string);
    service.time += 11 * HOUR;
    await service.sweep();
    expect((await bookingOf(token)).state).toBe("awaiting-payment");
    service.time += HOUR + 60_000;
    await service.sweep();
    expect((await bookingOf(token)).state).toBe("booked");
  });

  it("is fetched when the operator asks", async () => {
    const token = await ready();
    const { body } = await service.confirmed(token, PLAY);
    await stripe().pay(invoices()[0]!.id as string);
    service.time += 2000;
    const asked = await service.asOperator("POST", "/operator/stripe", { booking: body.id });
    expect([asked.status, asked.body]).toEqual([200, { more: 0 }]);
    expect((await bookingOf(token)).state).toBe("booked");
    expect((await service.ask("POST", "/operator/stripe", {}, token)).status).toBe(403);
    service.time += 2000;
    stripe().trouble = [{ what: /GET/, kind: "down" }];
    const away = await service.asOperator("POST", "/operator/stripe", {});
    expect([away.status, away.body]).toEqual([503, { error: "no-stripe" }]);
  });

  it("does not write an older answer over a newer one", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    await stripe().pay(invoices()[0]!.id as string);
    service.time += 60_000;
    sent = 0;
    await sendAll();
    service.time -= 30_000;
    invoices()[0]!.status = "open";
    await send(stripe().events.at(-1));
    expect((await viewed()).bills[0]!.state).toBe("paid");
    // Nor does a paid one open again.
    service.time += DAY;
    await send(stripe().events.at(-1));
    expect((await viewed()).bills[0]!.state).toBe("paid");
  });

  it("opens no other page than Stripe's", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    invoices()[0]!.hosted_invoice_url = "https://stripe.com.example.test/pay";
    service.time += 2000;
    await service.asOperator("POST", "/operator/stripe", {});
    expect((await bookingOf(token)).payPage).toBeUndefined();
    expect((await viewed()).bills[0]).toMatchObject({ state: "open", problem: "no-page" });
  });

  it("offers cards only, whatever the dashboard says", async () => {
    const token = await ready();
    await service.confirmed(token, PLAY);
    const [invoice] = invoices();
    expect(invoice!.payment_settings).toEqual({ payment_method_types: ["card"] });
    await expect(stripe().pay(invoice!.id as string, "customer_balance")).rejects.toThrow();
    const mail = service.mails.filter((m) => m.address === LEAD).at(-1)!.mail.text;
    expect(mail).toContain("Pay by card on this page of Stripe");
  });

  it("does not hold up the timer: it stops at the first silence", async () => {
    const token = await ready();
    const other = await service.signIn("other@example.test");
    const third = await service.signIn("third@example.test");
    stripe().silent = true;
    // Confirming waits for one call, not for one after another.
    for (const who of [token, other, third]) await service.confirmed(who, PLAY);
    const before = stripe().calls.length;
    service.time += 10 * 60_000;
    await service.sweep();
    // Three are due; the first one's silence is enough.
    expect(stripe().calls.length - before).toBe(1);
    expect((await bills()).map(({ problem }) => problem).sort()).toEqual(["no-answer", "no-answer", "no-answer"]); // prettier-ignore
    stripe().silent = false;
    service.time += DAY;
    await service.sweep();
    expect(invoices().map(({ status }) => status)).toEqual(["open", "open", "open"]);
  });

  describe("that had an invoice of our own before the switch", () => {
    /** Confirmed and billed as before: an invoice of our own, none at Stripe. */
    async function before(): Promise<{ token: string; id: string }> {
      const token = await ready({
        email: "max@example.test",
        replyTo: "max@example.test",
        iban: "DE02120300000000202051",
        accountHolder: "Max Muster",
      });
      const { id } = (await service.confirmed(token, PLAY)).body;
      await service.database.atomically((tx) => {
        for (const bill of tx.bills()) tx.deleteBill(bill.id);
      });
      const own = new Invoicing({
        ...{ database: service.database, fonts: loadFonts(), now: () => service.time },
        mails: { send: async () => undefined } as never,
        ownDomains: [],
      });
      await own.issue(id, undefined, false);
      stripe().invoices.clear();
      return { token, id };
    }
    const paymentMails = () =>
      service.mails.filter((m) => m.address === LEAD && m.mail.subject.includes("payment is next"));
    async function movedTo(token: string, id: string, start: string): Promise<void> {
      const moved = await service.ask("PUT", `/bookings/${id}`, { start }, token);
      expect(moved.status).toBe(200);
      const again = await service.asOperator("POST", "/operator/confirm", { booking: id });
      expect(again.body.state).toBe("awaiting-payment");
    }

    it("is asked for in the old words when it is confirmed again", async () => {
      const { token, id } = await before();
      const mails = paymentMails().length;
      await movedTo(token, id, at(5 * DAY + 11 * HOUR));
      expect(invoices()).toEqual([]);
      expect(paymentMails()).toHaveLength(mails + 1);
      const { text } = paymentMails().at(-1)!.mail;
      expect(text).toContain("We send you the payment details separately.");
      expect(text).not.toContain("Stripe");
      const seen = await bookingOf(token);
      expect(seen).toMatchObject({ state: "awaiting-payment", byHand: true });
      expect(seen.payPage).toBeUndefined();
    });

    it("goes over to Stripe once an invoice that no longer fits is cancelled", async () => {
      const { token, id } = await before();
      const mails = paymentMails().length;
      await movedTo(token, id, at(6 * DAY + 9 * HOUR));
      // Not two invoices at once for the same session: first the old one has to go.
      expect(invoices()).toEqual([]);
      expect(paymentMails()).toHaveLength(mails + 1);
      expect(paymentMails().at(-1)!.mail.text).toContain(
        "We send you the payment details separately",
      );
      const { body } = await service.asOperator("GET", "/operator/invoices");
      expect(body.invoices[0].needsCancellation).toBe(true);
      const invoice = body.invoices[0].number;
      await service.asOperator("POST", "/operator/storno", { invoice, preview: true });
      expect(invoices()).toEqual([]);
      const gone = await service.asOperator("POST", "/operator/storno", { invoice });
      expect(gone.status).toBe(200);
      expect(invoices()).toMatchObject([{ status: "open", total: 19900 }]);
      expect(paymentMails()).toHaveLength(mails + 2);
      expect(paymentMails().at(-1)!.mail.text).toContain("Pay by card on this page of Stripe");
      const seen = await bookingOf(token);
      expect(seen.byHand).toBeUndefined();
      expect(seen.payPage).toContain("/pay/");
    });
  });

  it("leaves what was billed before the switch to the operator", async () => {
    const token = await ready();
    const { body } = await service.confirmed(token, PLAY);
    // As if it had been confirmed and billed before: an invoice of our own, none at Stripe.
    await service.database.atomically((tx) => {
      for (const { id } of tx.bills()) tx.deleteBill(id);
      const entry = { number: "CC-2027-0001", booking: body.id, email: LEAD, company: "x" };
      const dates = { issued: "2027-01-04", service: "2027-01-09", start: "" };
      tx.putInvoice({ ...entry, ...dates, total: 19900 });
    });
    const list = (await service.asOperator("GET", "/operator/bookings")).body.bookings;
    expect(list[0].byHand).toBe(true);
    expect(invoices()).toHaveLength(1);
    const paid = await service.asOperator("POST", "/operator/paid", { booking: body.id });
    expect(paid.body.state).toBe("booked");
  });

  it("offers the texts that are in use", async () => {
    await ready();
    const { templates } = (await service.asOperator("GET", "/operator/templates")).body;
    const ids = templates.map(({ id }: { id: string }) => id);
    expect(ids).toContain("payment");
    for (const id of ["invoice", "storno", "invoice_payment"]) expect(ids).not.toContain(id);
  });

  it("subscribes to no event twice", () => {
    expect(new Set(EVENTS).size).toBe(EVENTS.length);
  });
});

describe("without Stripe", () => {
  const service = testService({ shop: false });

  it("is as before: marked as paid by hand, our own invoice, no trace of Stripe", async () => {
    await service.open();
    const token = await service.signIn(LEAD);
    const { body } = await service.confirmed(token, PLAY);
    const { body: account } = await service.ask("GET", "/account", undefined, token);
    expect(account.stripe).toBeUndefined();
    expect(account.bookings[0].payPage).toBeUndefined();
    expect(service.mails.at(-1)!.mail.text).toContain("We send you the payment details separately");
    expect((await service.asOperator("GET", "/operator/stripe")).body).toEqual({});
    expect((await service.asOperator("POST", "/operator/stripe", {})).status).toBe(409);
    const hook = await service.ask("POST", "/stripe", {});
    expect([hook.status, hook.body]).toEqual([503, { error: "stripe-off" }]);
    const list = (await service.asOperator("GET", "/operator/bookings")).body.bookings;
    expect(list[0].byHand).toBe(true);
    const paid = await service.asOperator("POST", "/operator/paid", { booking: body.id });
    expect(paid.body.state).toBe("booked");
    expect(JSON.parse(service.database.dump()).bills).toEqual([]);
    const { templates } = (await service.asOperator("GET", "/operator/templates")).body;
    const ids = templates.map(({ id }: { id: string }) => id);
    expect(ids).toContain("invoice_payment");
  });
});
