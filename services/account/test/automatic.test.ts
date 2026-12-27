/**
 * Requests without a host that are confirmed without the operator, once they have switched that on
 * (owner, 2026-12-27; docs/specs/accounts-booking.md, "As built: automatic confirmation").
 */
import { describe, expect, it } from "vitest";
import type { Bill, Booking } from "../src/database";
import { PAY_GRACE_MS } from "../src/limits";
import { payUntil } from "../src/times";
import { DAY, HOUR, OPERATOR, START, at, testService, type Reply } from "./helpers";

const LEAD = "lead@example.test";
const MINUTE = 60_000;
const DETAILS = {
  ...{ name: "Max Muster", street: "Musterweg 2", zip: "00000", city: "Musterstadt" },
  ...{ country: "DE", email: "", taxNumber: "12/345/67890", vatId: "", iban: "", bic: "" },
  ...{ accountHolder: "", paymentDays: 14, replyTo: "", smallBusiness: true },
};
const SUBJECTS = {
  received: "We have your Wickwardens request",
  confirmed: "Your Wickwardens session is confirmed",
  payment: "Your Wickwardens request is confirmed: payment is next",
  link: "Your Wickwardens link",
  unpaid: "Your Wickwardens session is not paid yet",
  lapsed: "Your Wickwardens session has lapsed: it was not paid in time",
  toConfirm: "Wickwardens: a session request",
  automatic: "Wickwardens: a session was confirmed automatically",
  operatorLapsed: "Wickwardens: an unpaid session has lapsed",
};

type Service = ReturnType<typeof testService>;

function helpers(service: Service) {
  const turn = (on: unknown): Promise<Reply> =>
    service.asOperator("PUT", "/operator/automatic", { on });
  const kept = (): Promise<Booking[]> => service.database.atomically((tx) => tx.bookings());
  const since = (count: number, address: string) =>
    service.mails
      .slice(count)
      .filter((m) => m.address === address)
      .map((m) => m.mail);
  return {
    turn,
    kept,
    bills: (): Promise<Bill[]> => service.database.atomically((tx) => tx.bills()),
    /** Open, with the invoice details, and switched on. */
    async ready({ capacity = 3, details = true, on = true } = {}): Promise<void> {
      await service.open(capacity);
      if (details) await service.asOperator("PUT", "/operator/settings", DETAILS);
      if (on) expect((await turn(true)).status).toBe(204);
    },
    async lead(email = LEAD) {
      const token = await service.signIn(email);
      const ask = (method: string, path: string, body?: unknown): Promise<Reply> =>
        service.ask(method, path, body, token);
      return {
        token,
        ask,
        trial: (start: number) => ask("POST", "/bookings", { kind: "trial", start: at(start) }),
        play: (start: number, more: object = {}) =>
          ask("POST", "/bookings", { kind: "play", size: "full", start: at(start), ...more }),
        move: (id: string, start: number) => ask("PUT", `/bookings/${id}`, { start: at(start) }),
        account: async () => (await ask("GET", "/account")).body,
      };
    },
    /** What was mailed while `work` ran: to the lead and to the operator, by subject. */
    async mailed(work: () => Promise<unknown>, email = LEAD) {
      const count = service.mails.length;
      await work();
      const subjects = (address: string) => since(count, address).map(({ subject }) => subject);
      return { lead: subjects(email), operator: subjects(OPERATOR) };
    },
    last: (address: string): string => since(0, address).at(-1)!.text,
  };
}

describe("until when it has to be paid", () => {
  const now = START;
  it("is 5 days, or 24 hours before the start if that is sooner", () => {
    expect(payUntil(now, now + 6 * DAY)).toBe(now + 5 * DAY);
    expect(payUntil(now, now + 6 * DAY - MINUTE)).toBe(now + 5 * DAY - MINUTE);
    expect(payUntil(now, now + 60 * DAY)).toBe(now + 5 * DAY);
    // A whole minute, as the mail says it.
    expect(payUntil(now + 59_999, now + 60 * DAY)).toBe(now + 5 * DAY);
  });
  it("is the start if that leaves less than an hour", () => {
    expect(payUntil(now, now + DAY + HOUR)).toBe(now + HOUR);
    expect(payUntil(now, now + DAY + HOUR - MINUTE)).toBe(now + DAY + HOUR - MINUTE);
    expect(payUntil(now, now + HOUR)).toBe(now + HOUR);
  });
});

describe("the switch", () => {
  const service = testService({ stripe: true });
  const h = helpers(service);

  it("is off where the service is not set up otherwise, and then changes nothing", async () => {
    await h.ready({ on: false });
    const { body } = await service.asOperator("GET", "/operator/opening");
    expect(body.automatic).toEqual({ on: false, stripe: "test", ready: true });
    const a = await h.lead();
    const mails = await h.mailed(async () => {
      expect((await a.trial(DAY)).body.state).toBe("requested");
      expect((await a.play(7 * DAY)).body.state).toBe("requested");
    });
    expect(mails.lead).toEqual([SUBJECTS.received, SUBJECTS.received]);
    expect(mails.operator).toEqual([SUBJECTS.toConfirm, SUBJECTS.toConfirm]);
    expect(h.last(OPERATOR)).not.toContain("automatically");
    expect(service.stripe.calls).toEqual([]);

    // What the operator confirms has no deadline before its start.
    const [, play] = (await a.account()).bookings;
    await service.asOperator("POST", "/operator/confirm", { booking: play.id });
    expect(h.last(LEAD)).toContain("Please pay before the start time.");
    service.time = START + 6 * DAY + 23 * HOUR;
    await service.sweep();
    const [, later] = (await a.account()).bookings;
    expect(later).toMatchObject({ state: "awaiting-payment" });
    expect(later).not.toHaveProperty("payBy");
  });

  it("belongs to the operator, and stays as it is when the opening times are saved", async () => {
    await h.ready();
    const a = await h.lead();
    expect((await a.ask("PUT", "/operator/automatic", { on: false })).status).toBe(403);
    expect((await h.turn("yes")).status).toBe(400);
    const { body } = await service.asOperator("GET", "/operator/opening");
    expect((await service.asOperator("PUT", "/operator/opening", body)).status).toBe(204);
    const again = await service.asOperator("GET", "/operator/opening");
    expect(again.body.automatic.on).toBe(true);
    // Turned off again, what is confirmed stays so.
    const made = (await a.trial(DAY)).body;
    await h.turn(false);
    expect((await a.account()).bookings[0]).toMatchObject({ id: made.id, state: "booked" });
  });

  it("leaves what waited before to the operator", async () => {
    await h.ready({ on: false });
    const a = await h.lead();
    await a.trial(DAY);
    await h.turn(true);
    await service.sweep();
    expect((await a.account()).bookings[0].state).toBe("requested");
  });
});

describe("what is confirmed automatically", () => {
  const service = testService({ stripe: true });
  const h = helpers(service);

  it("is a trial: the link goes out at once, with the guides, and the operator hears of it", async () => {
    await h.ready();
    const a = await h.lead();
    let made: Reply;
    const mails = await h.mailed(async () => (made = await a.trial(DAY)));
    expect(made!.status).toBe(201);
    expect(made!.body.state).toBe("booked");
    expect(mails).toEqual({ lead: [SUBJECTS.confirmed], operator: [SUBJECTS.automatic] });
    const mail = service.mails.filter((m) => m.address === LEAD).at(-1)!.mail;
    expect(mail.text).toContain(made!.body.link);
    expect(mail.attachments).toHaveLength(2);
    expect(h.last(OPERATOR)).toMatch(/lead@example\.test\nTrial[^]*confirmed automatically[^]*Nothing is to be paid/);
    expect(made!.body.history).toMatchObject([
      { what: "requested" },
      { what: "confirmed", auto: true },
    ]);
    // The operator can still cancel it.
    const gone = await service.asOperator("DELETE", `/operator/bookings/${made!.body.id}`);
    expect(gone.body.state).toBe("cancelled");
    expect(service.stripe.calls).toEqual([]);
  }); // prettier-ignore

  it("is a paid session: an invoice until the deadline, and the link once it is paid", async () => {
    await h.ready();
    const a = await h.lead();
    let made: Reply;
    const mails = await h.mailed(async () => (made = await a.play(10 * DAY)));
    expect(made!.body.state).toBe("awaiting-payment");
    expect(mails).toEqual({ lead: [SUBJECTS.payment], operator: [SUBJECTS.automatic] });
    const [booking] = (await a.account()).bookings;
    const payBy = payUntil(service.time, START + 10 * DAY);
    expect(booking.payBy).toBe(new Date(payBy).toISOString());
    expect(booking.payPage).toBeDefined();
    expect(booking.history.at(-1)).toMatchObject({ what: "confirmed", auto: true, due: 199 });
    const [invoice] = service.stripe.invoices.values();
    expect(invoice!.due_date * 1000).toBe(payBy);
    expect(h.last(LEAD)).toMatch(/Please pay by Sat, 9 January 2027, 00:0\d UTC\. If it is not paid by then/);
    expect(h.last(LEAD)).not.toContain("before the start time");
    expect(h.last(OPERATOR)).toMatch(/To pay: 199\.00 EUR, by Sat, 9 January 2027/);

    await service.stripe.pay(invoice!.id as string);
    const paid = await h.mailed(async () => {
      for (const event of service.stripe.events) {
        await service.stripe.deliver(event, `${service.url}/stripe`);
      }
    });
    expect(paid.lead).toEqual([SUBJECTS.link]);
    expect(service.mails.at(-1)!.mail.attachments).toHaveLength(2);
    // The deadline is of no meaning any more.
    service.time = payBy + DAY;
    await service.sweep();
    const [after] = (await a.account()).bookings;
    expect(after.state).toBe("booked");
    expect(after).not.toHaveProperty("payBy");
  }); // prettier-ignore

  it("is booked at once if credits cover it, also while Stripe is silent", async () => {
    await h.ready();
    const a = await h.lead();
    await service.grant(LEAD, "full");
    service.stripe.trouble = [{ what: /GET/, kind: "down" }];
    const made = await a.play(10 * DAY);
    expect(made.body.state).toBe("booked");
    expect((await a.account()).credits.full).toBe(0);
    expect(await h.bills()).toEqual([]);
  });

  it("is never one with a host", async () => {
    await h.ready();
    const a = await h.lead();
    const mails = await h.mailed(() => a.play(10 * DAY, { host: "kickoff" }));
    expect((await a.account()).bookings[0].state).toBe("requested");
    expect(mails).toEqual({ lead: [SUBJECTS.received], operator: [SUBJECTS.toConfirm] });
    expect(h.last(OPERATOR)).not.toContain("automatically");
  });

  it("is never outside the opening times", async () => {
    await h.ready();
    const monday = { windows: [{ day: 1, from: 540, to: 1020 }], hosting: [], closed: [] };
    await service.asOperator("PUT", "/operator/opening", { ...monday, capacity: 3 });
    const a = await h.lead();
    const week = 7 * DAY;
    const closed = { status: 409, body: { error: "closed" } };
    expect(await a.trial(week + 8.75 * HOUR)).toEqual(closed);
    expect(await a.play(week + 13.25 * HOUR)).toEqual(closed);
    expect(await h.kept()).toEqual([]);
    expect((await a.play(week + 13 * HOUR)).body.state).toBe("awaiting-payment");
  });

  it("is never more than fit in, also if two ask at the same moment", async () => {
    await h.ready({ capacity: 1 });
    const [a, b] = [await h.lead(), await h.lead("other@example.test")];
    for (const ask of ["trial", "play"] as const) {
      const start = ask === "trial" ? DAY : 10 * DAY;
      const both = await Promise.all([a[ask](start), b[ask](start)]);
      expect(both.map(({ status }) => status).sort()).toEqual([201, 409]);
      expect(both.find(({ status }) => status === 409)!.body).toEqual({ error: "full" });
    }
    expect((await h.kept()).map(({ state }) => state)).toEqual(["booked", "awaiting-payment"]);
  });
});

describe("a second trial", () => {
  const service = testService({ stripe: true });
  const h = helpers(service);

  it("waits for the operator while the first one is open, and is not refused", async () => {
    await h.ready();
    const a = await h.lead();
    const first = (await a.trial(DAY)).body;
    let second: Reply;
    const mails = await h.mailed(async () => (second = await a.trial(2 * DAY)));
    expect(second!).toMatchObject({ status: 201, body: { state: "requested" } });
    expect(mails).toEqual({ lead: [SUBJECTS.received], operator: [SUBJECTS.toConfirm] });
    expect(h.last(OPERATOR)).toContain("this team lead has another trial that is still open");
    // Somebody else's is confirmed all the same, and so is a paid session of the same lead.
    const b = await h.lead("other@example.test");
    expect((await b.trial(DAY)).body.state).toBe("booked");
    expect((await a.play(10 * DAY)).body.state).toBe("awaiting-payment");
    // One that waits is open too.
    await a.ask("DELETE", `/bookings/${first.id}`);
    expect((await a.trial(3 * DAY)).body.state).toBe("requested");
  });

  it("is confirmed once the first one is over, or a day after one that was cancelled", async () => {
    await h.ready();
    const a = await h.lead();
    const first = (await a.trial(DAY)).body;
    await a.ask("DELETE", `/bookings/${first.id}`);
    // One account cannot use up what there is for all in a day.
    const again = (await a.trial(DAY)).body;
    expect(again.state).toBe("requested");
    expect(h.last(OPERATOR)).toContain("another trial of this team lead was, within the last 24");
    await a.ask("DELETE", `/bookings/${again.id}`);
    const b = await h.lead("other@example.test");
    expect((await b.trial(DAY)).body.state).toBe("booked");
    service.time += DAY;
    await a.trial(DAY + 2 * HOUR);
    service.time = START + DAY + 3 * HOUR - 1;
    expect((await a.trial(2 * DAY)).body.state).toBe("requested");
    const [waiting] = (await h.kept()).filter(({ state }) => state === "requested");
    await a.ask("DELETE", `/bookings/${waiting!.id}`);
    service.time = START + 2 * DAY + HOUR;
    expect((await a.trial(3 * DAY)).body.state).toBe("booked");
  });
});

describe("when no invoice can go out by itself", () => {
  const service = testService({ stripe: true });
  const h = helpers(service);
  const waits = async (a: Awaited<ReturnType<typeof h.lead>>) => {
    const mails = await h.mailed(() => a.play(10 * DAY));
    expect((await a.account()).bookings[0].state).toBe("requested");
    expect(mails).toEqual({ lead: [SUBJECTS.received], operator: [SUBJECTS.toConfirm] });
    expect(h.last(OPERATOR)).toContain("no invoice could go out by itself just now");
    expect(await h.bills()).toEqual([]);
  };

  it("a paid session waits for the operator if the invoice details are missing", async () => {
    await h.ready({ details: false });
    const { body } = await service.asOperator("GET", "/operator/opening");
    expect(body.automatic).toEqual({ on: true, stripe: "test", ready: false });
    const a = await h.lead();
    await waits(a);
    expect((await a.trial(DAY)).body.state).toBe("booked");
  });

  it("a paid session waits for the operator if Stripe does not answer", async () => {
    await h.ready();
    const a = await h.lead();
    service.stripe.trouble = [{ what: /GET \/v1\/invoices/, kind: "down" }];
    await waits(a);
    // The operator confirms it as always, without a deadline before its start.
    const [{ id }] = (await a.account()).bookings;
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    const [booking] = (await a.account()).bookings;
    expect(booking).toMatchObject({ state: "awaiting-payment", payPage: expect.any(String) });
    expect(booking).not.toHaveProperty("payBy");
  });

  it("goes on by itself if Stripe breaks off just after it was confirmed", async () => {
    await h.ready();
    const a = await h.lead();
    service.stripe.trouble = [{ what: /finalize/, kind: "down" }];
    const mails = await h.mailed(() => a.play(10 * DAY));
    expect(mails).toEqual({ lead: [], operator: [SUBJECTS.automatic] });
    service.time += 10 * MINUTE;
    expect((await h.mailed(service.sweep)).lead).toEqual([SUBJECTS.payment]);
    expect((await a.account()).bookings[0]).toMatchObject({ payPage: expect.any(String) });
  });

  it("nobody loses a session that could not be paid: the time for it begins anew", async () => {
    await h.ready();
    const a = await h.lead();
    // All that is asked after the first question goes wrong for five days.
    const down = Array.from({ length: 200 }, () => ({ what: /POST/, kind: "down" as const }));
    service.stripe.trouble = down;
    await a.play(10 * DAY);
    const first = (await a.account()).bookings[0].payBy;
    service.time = Date.parse(first) - HOUR;
    expect((await h.mailed(service.sweep)).lead).toEqual([]);
    service.time = Date.parse(first) + PAY_GRACE_MS;
    service.stripe.trouble = [];
    const mails = await h.mailed(service.sweep);
    const [booking] = (await a.account()).bookings;
    expect(booking.state).toBe("awaiting-payment");
    // 24 hours before the start by now.
    expect(booking.payBy).toBe(at(9 * DAY));
    expect(mails.lead).toEqual([SUBJECTS.payment]);
    const open = [...service.stripe.invoices.values()].filter(({ status }) => status === "open");
    expect(open.map(({ due_date }) => due_date * 1000)).toEqual([START + 9 * DAY]);
  });
});

describe("while payments are not Stripe's", () => {
  const service = testService({ shop: false });
  const h = helpers(service);

  it("only what costs nothing is confirmed automatically", async () => {
    await h.ready();
    const { body } = await service.asOperator("GET", "/operator/opening");
    expect(body.automatic).toEqual({ on: true });
    const a = await h.lead();
    expect((await a.play(10 * DAY)).body.state).toBe("requested");
    expect(h.last(OPERATOR)).toContain(
      "Payments do not go through Stripe yet, so this waits for you.",
    );
    expect(h.last(OPERATOR)).not.toContain("at Stripe");
    expect((await a.trial(DAY)).body.state).toBe("booked");
    await service.grant(LEAD, "small");
    expect((await a.play(12 * DAY, { size: "small" })).body.state).toBe("booked");
  });
});

describe("the deadline", () => {
  const service = testService({ stripe: true });
  const h = helpers(service);
  const unpaid = async (start: number, more: object = {}) => {
    const a = await h.lead();
    const { body } = await a.play(start, more);
    const booking = async () =>
      (await a.account()).bookings.find((b: { id: string }) => b.id === body.id);
    return { a, id: body.id as string, booking, payBy: Date.parse((await booking()).payBy) };
  };

  it("releases the session once it is over, not before, and voids the invoice", async () => {
    await h.ready({ capacity: 1 });
    const { booking, payBy } = await unpaid(10 * DAY);
    const b = await h.lead("other@example.test");
    // A little later than it says: Stripe may still have to tell of a payment in time.
    service.time = payBy + PAY_GRACE_MS - 1;
    await service.sweep();
    expect((await booking()).state).toBe("awaiting-payment");
    expect((await b.trial(10 * DAY)).body).toEqual({ error: "full" });

    service.time = payBy + PAY_GRACE_MS;
    const mails = await h.mailed(service.sweep);
    expect(mails).toEqual({ lead: [SUBJECTS.lapsed], operator: [SUBJECTS.operatorLapsed] });
    const by = "was not paid by Sat, 9 January 2027, 00:0";
    expect(h.last(LEAD)).toContain(by);
    expect(h.last(LEAD)).toContain("You do not need to pay the invoice any more.");
    expect(h.last(LEAD)).not.toContain("its start");
    expect(await booking()).toMatchObject({ state: "lapsed", payBy: at(payBy - START) });
    expect((await booking()).history.at(-1)).toMatchObject({
      ...{ what: "lapsed", unpaid: true, at: at(payBy - START) },
    });
    expect([...service.stripe.invoices.values()].map(({ status }) => status)).toEqual(["void"]);
    expect((await b.trial(10 * DAY)).body.state).toBe("booked");
    // Told once.
    service.time += HOUR;
    expect(await h.mailed(service.sweep)).toEqual({ lead: [], operator: [] });
  });

  it("is 24 hours before the start for one that starts soon, and gives credits back", async () => {
    await h.ready();
    const a = await h.lead();
    await service.database.atomically((tx) => {
      // From before the switch: a part is paid by credit.
      tx.putAccount({ ...tx.account(LEAD)!, credits: { ...tx.account(LEAD)!.credits, full: 1 } });
    });
    const { id } = (await a.play(3 * DAY)).body;
    expect((await a.account()).bookings[0].state).toBe("booked");
    const next = (await a.play(3 * DAY + 5 * HOUR)).body;
    expect((await a.account()).bookings[1].payBy).toBe(at(2 * DAY + 5 * HOUR));
    // As if a credit had paid a part of it.
    await service.database.atomically((tx) => {
      const found = tx.bookings().find((b) => b.id === next.id)!;
      tx.putBooking({ ...found, held: ["small"], byCredit: ["small"] });
    });
    await a.ask("DELETE", `/bookings/${id}?credit=back`);
    service.time = START + 2 * DAY + 5 * HOUR + PAY_GRACE_MS;
    await service.sweep();
    const after = await a.account();
    expect(after.bookings[1].state).toBe("lapsed");
    expect(after.credits.small).toBe(1);
    expect(h.last(LEAD)).toContain("What was paid is back in your account as credit.");
  });

  it("is the start itself if there is no usable time before", async () => {
    await h.ready();
    const { booking } = await unpaid(DAY);
    expect(await booking()).not.toHaveProperty("payBy");
    expect(h.last(LEAD)).toContain("Please pay before the start time.");
    const [invoice] = service.stripe.invoices.values();
    expect(invoice!.due_date * 1000).toBe(START + DAY);
    service.time = START + DAY - 1;
    await service.sweep();
    expect((await booking()).state).toBe("awaiting-payment");
    service.time = START + DAY;
    expect((await h.mailed(service.sweep)).lead).toEqual(["Your Wickwardens request has lapsed"]);
    expect((await booking()).state).toBe("lapsed");
  });

  it("has a reminder a day before, once, to both", async () => {
    await h.ready();
    const { payBy } = await unpaid(10 * DAY);
    service.time = payBy - DAY - 1;
    expect(await h.mailed(service.sweep)).toEqual({ lead: [], operator: [] });
    service.time = payBy - DAY;
    expect(await h.mailed(service.sweep)).toEqual({
      lead: [SUBJECTS.unpaid],
      operator: ["Wickwardens: a request is about to lapse"],
    });
    expect(h.last(LEAD)).toContain("To pay: 199.00 EUR, by Sat, 9 January 2027");
    expect(h.last(LEAD)).toContain([...service.stripe.invoices.values()][0]!.hosted_invoice_url);
    expect(h.last(OPERATOR)).toContain("It lapses on Sat, 9 January 2027");
    expect(h.last(OPERATOR)).not.toContain("its start");
    expect(await h.mailed(service.sweep)).toEqual({ lead: [], operator: [] });
  });

  it("is said also in words that the operator wrote before there were deadlines", async () => {
    await h.ready();
    const own = { id: "payment", subject: "Pay", body: "Hello,\n\n{amount} for {time}." };
    expect((await service.asOperator("PUT", "/operator/templates", own)).status).toBe(204);
    await unpaid(10 * DAY);
    expect(h.last(LEAD)).toContain("Please pay by Sat, 9 January 2027");
    // One that the operator confirms says what it always said.
    const b = await h.lead("other@example.test");
    const { id } = (await b.play(10 * DAY, { host: "kickoff" })).body;
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect(h.last("other@example.test")).not.toContain("Please pay b");
  });

  /** Paid at Stripe, which never says so: no webhook gets through. */
  const paidUnheard = async (booking: () => Promise<{ payBy: string }>) => {
    service.time = Date.parse((await booking()).payBy) - 13 * HOUR;
    await service.sweep();
    service.time += HOUR;
    await service.stripe.pay([...service.stripe.invoices.values()][0]!.id as string);
  };

  it("never takes a session that was paid in time, though Stripe's message is lost", async () => {
    await h.ready({ capacity: 1 });
    const { booking, payBy } = await unpaid(10 * DAY);
    await paidUnheard(booking);
    const b = await h.lead("other@example.test");
    service.time = payBy + PAY_GRACE_MS;
    // Somebody else asks for that time before the timer comes.
    expect((await b.trial(10 * DAY)).body).toEqual({ error: "full" });
    await service.sweep();
    expect(await booking()).toMatchObject({ state: "booked", paid: true });
    expect((await b.trial(10 * DAY)).body).toEqual({ error: "full" });
    expect([...service.stripe.invoices.values()].map(({ status }) => status)).toEqual(["paid"]);
  });

  it("keeps the session while Stripe does not answer, and asks at every turn", async () => {
    await h.ready();
    for (const isPaid of [false, true]) {
      service.stripe.invoices.clear();
      const { id, booking, payBy } = await unpaid(10 * DAY + (isPaid ? 5 * DAY : 0));
      if (isPaid) await paidUnheard(booking);
      service.stripe.silent = true;
      for (let turn = 0; turn < 6; turn++) {
        service.time = payBy + PAY_GRACE_MS + turn * 5 * MINUTE;
        const calls = service.stripe.calls.length;
        expect((await h.mailed(service.sweep)).lead).toEqual([]);
        expect(service.stripe.calls.length).toBeGreaterThan(calls);
        expect((await booking()).state).toBe("awaiting-payment");
      }
      service.stripe.silent = false;
      service.time += 5 * MINUTE;
      const mails = await h.mailed(service.sweep);
      expect(mails.lead).toEqual([isPaid ? SUBJECTS.link : SUBJECTS.lapsed]);
      expect((await booking()).state).toBe(isPaid ? "booked" : "lapsed");
      expect((await h.bills()).filter((bill) => bill.booking === id)).toHaveLength(1);
    }
  });

  it("begins anew if we move the session, with an invoice that says so", async () => {
    await h.ready();
    const { id, booking, payBy } = await unpaid(10 * DAY);
    service.time = payBy - HOUR;
    await service.asOperator("PUT", `/operator/bookings/${id}`, { start: at(20 * DAY) });
    const anew = payUntil(service.time, START + 20 * DAY);
    expect(await booking()).toMatchObject({ state: "awaiting-payment", payBy: at(anew - START) });
    const open = [...service.stripe.invoices.values()].filter(({ status }) => status === "open");
    expect(open.map(({ due_date }) => due_date * 1000)).toEqual([anew]);
  });

  it("money that comes after it still counts while the session is kept, and is a credit later", async () => {
    await h.ready();
    for (const start of [10 * DAY, 20 * DAY]) {
      service.stripe.invoices.clear();
      const { a, booking, payBy } = await unpaid(start);
      const [invoice] = service.stripe.invoices.values();
      service.stripe.silent = true;
      service.time = payBy + PAY_GRACE_MS;
      await service.sweep();
      // Paid on the page after the deadline: nobody else had got the time.
      await service.stripe.pay(invoice!.id as string);
      const isOver = start === 20 * DAY;
      // Not one answer until the start: then there is nothing left to keep.
      if (isOver) service.time = Date.parse((await booking()).start);
      const mails = await h.mailed(async () => {
        await service.sweep();
        service.stripe.silent = false;
        service.time += 5 * MINUTE;
        await service.sweep();
      });
      expect(mails.lead).toEqual(isOver ? [SUBJECTS.lapsed, SUBJECTS.lapsed] : [SUBJECTS.link]);
      expect((await booking()).state).toBe(isOver ? "lapsed" : "booked");
      expect((await a.account()).credits.full).toBe(isOver ? 1 : 0);
      if (isOver) expect(await booking()).toMatchObject({ exchange: 19900 });
    }
    expect(h.last(LEAD)).toContain("What was paid is back in your account as credit.");
    expect(h.last(LEAD)).not.toContain("You do not need to pay");
  });

  it("a payment in the last minute counts if Stripe tells of it a little later", async () => {
    await h.ready();
    const { booking, payBy } = await unpaid(10 * DAY);
    service.time = payBy - 1000;
    await service.stripe.pay([...service.stripe.invoices.values()][0]!.id as string);
    service.time = payBy + 2 * MINUTE;
    await service.stripe.deliver(service.stripe.events.at(-1)!, `${service.url}/stripe`);
    expect((await booking()).state).toBe("booked");
  });
});

describe("a new time asked for by the lead", () => {
  const service = testService({ stripe: true });
  const h = helpers(service);

  it("of a trial is confirmed the same way: its own old time does not count as another", async () => {
    await h.ready();
    const a = await h.lead();
    const { id, link } = (await a.trial(DAY)).body;
    let moved: Reply;
    const mails = await h.mailed(async () => (moved = await a.move(id, 2 * DAY)));
    expect(moved!.body).toMatchObject({ state: "booked", start: at(2 * DAY), link });
    expect(mails).toEqual({ lead: [SUBJECTS.confirmed], operator: [SUBJECTS.automatic] });
    expect(h.last(OPERATOR)).toContain("The team lead asked for this new time.");
    expect(moved!.body.history.map(({ what }: { what: string }) => what)).toEqual([
      ...["requested", "confirmed", "moved", "confirmed"],
    ]);
  });

  it("of an unpaid session ends the old invoice and makes a new one, also on the same day", async () => {
    await h.ready();
    const a = await h.lead();
    const { id } = (await a.play(10 * DAY)).body;
    const { payBy } = (await a.account()).bookings[0];
    service.time += HOUR;
    const mails = await h.mailed(() => a.move(id, 10 * DAY + HOUR));
    expect(mails).toEqual({ lead: [SUBJECTS.payment], operator: [SUBJECTS.automatic] });
    const [old, now] = [...service.stripe.invoices.values()];
    expect([old!.status, now!.status]).toEqual(["void", "open"]);
    expect(now!.due_date * 1000).toBe(Date.parse(payBy));
    expect(h.last(LEAD)).toContain(now!.hosted_invoice_url);
  });

  it("of a paid one is booked again, and what was paid stays with it", async () => {
    await h.ready();
    const a = await h.lead();
    const { id } = (await a.play(10 * DAY)).body;
    await service.stripe.pay([...service.stripe.invoices.values()][0]!.id as string);
    await service.stripe.deliver(service.stripe.events.at(-1)!, `${service.url}/stripe`);
    const moved = await a.move(id, 12 * DAY);
    expect(moved.body).toMatchObject({ state: "booked", paid: true });
    expect(service.stripe.invoices.size).toBe(1);
  });

  it("with a host, with the switch off or with Stripe silent waits for the operator", async () => {
    await h.ready();
    const a = await h.lead();
    const hosted = (await a.play(10 * DAY, { host: "kickoff" })).body;
    expect((await a.move(hosted.id, 11 * DAY)).body.state).toBe("requested");
    const { id } = (await a.play(12 * DAY)).body;
    service.stripe.trouble = [{ what: /GET \/v1\/invoices/, kind: "down" }];
    const mails = await h.mailed(() => a.move(id, 13 * DAY));
    expect(mails).toEqual({
      lead: ["We have your request for a new Wickwardens time"],
      operator: [SUBJECTS.toConfirm],
    });
    const waiting = (await h.kept()).find((b) => b.id === id)!;
    expect(waiting).toMatchObject({ state: "requested" });
    // The old deadline is gone with the old confirmation.
    expect(waiting).not.toHaveProperty("payBy");
    await h.turn(false);
    const trial = (await a.trial(DAY)).body;
    expect(trial.state).toBe("requested");
  });
});

describe("what nobody may do without limit", () => {
  const service = testService({ stripe: true });
  const h = helpers(service);
  const probes = () =>
    service.stripe.calls.filter((c) => c.what === "GET /v1/invoices" && !c.params.customer).length;

  it("have trials confirmed: three a day over all accounts, then the operator is asked", async () => {
    await h.ready();
    const leads = [];
    for (const n of [1, 2, 3, 4]) leads.push(await h.lead(`lead${n}@example.test`));
    const [first, , third, fourth] = leads;
    const made = [];
    for (const a of leads.slice(0, 3)) made.push((await a.trial(3 * DAY)).body);
    expect(made.map(({ state }) => state)).toEqual(["booked", "booked", "booked"]);
    // Cancelling one makes no room for another.
    await third!.ask("DELETE", `/bookings/${made[2].id}`);
    let fourthTrial: Reply;
    const mails = await h.mailed(
      async () => (fourthTrial = await fourth!.trial(4 * DAY)),
      "lead4@example.test",
    );
    expect(fourthTrial!).toMatchObject({ status: 201, body: { state: "requested" } });
    expect(mails).toEqual({ lead: [SUBJECTS.received], operator: [SUBJECTS.toConfirm] });
    expect(h.last(OPERATOR)).toContain("3 trials were, within the last 24 hours");
    // Nor does another time for the one that waits; one that is confirmed already may be moved.
    expect((await fourth!.move(fourthTrial!.body.id, 5 * DAY)).body.state).toBe("requested");
    expect((await first!.move(made[0].id, 5 * DAY)).body.state).toBe("booked");
    service.time += DAY;
    expect((await third!.trial(4 * DAY)).body.state).toBe("booked");
  });

  it("have invoices made: three a day for one account", async () => {
    await h.ready();
    const a = await h.lead();
    const { id } = (await a.play(10 * DAY)).body;
    await a.move(id, 11 * DAY);
    await a.ask("DELETE", `/bookings/${id}`);
    expect((await a.play(12 * DAY)).body.state).toBe("awaiting-payment");
    const asked = probes();
    expect((await a.play(13 * DAY)).body.state).toBe("requested");
    expect(probes()).toBe(asked);
    expect(h.last(OPERATOR)).toContain("3 automatic invoices within the last 24 hours");
    // Others may, and so may this one the next day.
    const b = await h.lead("other@example.test");
    expect((await b.play(13 * DAY)).body.state).toBe("awaiting-payment");
    service.time += DAY;
    expect((await a.play(14 * DAY)).body.state).toBe("awaiting-payment");
  });

  it("hold a time by asking for it again and again: after two that ended unpaid we are asked", async () => {
    await h.ready();
    const a = await h.lead();
    // Withdrawn while it waits for the operator, once it was confirmed: it counts too.
    const first = (await a.play(20 * DAY)).body;
    await a.move(first.id, 21 * DAY);
    await a.ask("DELETE", `/bookings/${first.id}`);
    service.time += DAY;
    expect((await a.play(20 * DAY)).body.state).toBe("awaiting-payment");
    const unpaid = (b: Booking) => b.state === "awaiting-payment";
    const { payBy } = (await a.account()).bookings.find(unpaid);
    service.time = Date.parse(payBy) + PAY_GRACE_MS;
    await service.sweep();
    const lapsed = service.time;
    const asked = probes();
    const third = (await a.play(20 * DAY)).body;
    expect(third.state).toBe("requested");
    expect(h.last(OPERATOR)).toContain(
      "2 or more sessions of this team lead were, and ended unpaid",
    );
    expect(probes()).toBe(asked);
    await a.ask("DELETE", `/bookings/${third.id}`);
    // Trials go on, and what credits cover.
    expect((await a.trial(20 * DAY)).body.state).toBe("booked");
    await service.grant(LEAD, "full");
    expect((await a.play(22 * DAY)).body.state).toBe("booked");
    // Others are not touched, and after 30 days the first one counts no more.
    const b = await h.lead("other@example.test");
    expect((await b.play(20 * DAY)).body.state).toBe("awaiting-payment");
    service.time = START + 30 * DAY - HOUR;
    expect(service.time).toBeGreaterThan(lapsed);
    await service.sweep();
    const later = await h.lead();
    expect((await later.play(50 * DAY)).body.state).toBe("requested");
    service.time = START + 30 * DAY + HOUR;
    await service.sweep();
    expect((await later.play(51 * DAY)).body.state).toBe("awaiting-payment");
  });

  it("nor by deleting the account and making it anew, for the day that we may keep it", async () => {
    await h.ready();
    const a = await h.lead();
    for (const day of [20, 21]) await a.play(day * DAY);
    await a.ask("DELETE", "/account");
    expect((await (await h.lead()).play(20 * DAY)).body.state).toBe("requested");
    await (await h.lead()).ask("DELETE", "/account");
    service.time += DAY;
    await service.sweep();
    expect((await (await h.lead()).play(20 * DAY)).body.state).toBe("awaiting-payment");
  });

  it("do not count what we cancelled, what was paid, or what the operator confirmed", async () => {
    await h.ready();
    const a = await h.lead();
    const [ours, paid] = [(await a.play(20 * DAY)).body, (await a.play(21 * DAY)).body];
    await service.asOperator("DELETE", `/operator/bookings/${ours.id}`);
    await service.stripe.pay([...service.stripe.invoices.values()][1]!.id as string);
    await service.stripe.deliver(service.stripe.events.at(-1)!, `${service.url}/stripe`);
    await a.ask("DELETE", `/bookings/${paid.id}?credit=full`);
    await h.turn(false);
    const byHand = (await a.play(22 * DAY)).body;
    await service.asOperator("POST", "/operator/confirm", { booking: byHand.id });
    await a.ask("DELETE", `/bookings/${byHand.id}`);
    await h.turn(true);
    // What was paid came back as a credit: without that one.
    await service.grant(LEAD, "full", -1);
    expect((await a.account()).bookings.map((b: { state: string }) => b.state)).toEqual([
      ...["cancelled", "cancelled", "cancelled"],
    ]);
    expect((await a.play(23 * DAY)).body.state).toBe("awaiting-payment");
  });

  it.each([
    ["do not count a new time that lapsed because we did not answer", false, "awaiting-payment"],
    ["count a new time that the lead withdrew while it waited for us", true, "requested"],
  ])("%s", async (_, withdrawn, next) => {
    await h.ready();
    const a = await h.lead();
    const made = [(await a.play(10 * DAY)).body, (await a.play(11 * DAY)).body];
    expect(made.map(({ state }) => state)).toEqual(["awaiting-payment", "awaiting-payment"]);
    await h.turn(false);
    for (const { id } of made) {
      expect((await a.move(id, 3 * DAY)).body.state).toBe("requested");
      if (withdrawn) await a.ask("DELETE", `/bookings/${id}`);
    }
    // They were confirmed automatically once, so they could count.
    expect((await h.kept()).every(({ payLimit }) => payLimit !== undefined)).toBe(true);
    service.time += 3 * DAY;
    await service.sweep();
    const state = withdrawn ? "cancelled" : "lapsed";
    expect((await h.kept()).map((b) => b.state)).toEqual([state, state]);
    await h.turn(true);
    expect((await (await h.lead()).play(20 * DAY)).body.state).toBe(next);
  });

  it("fill the store with voided invoices: only what a record needs stays of one", async () => {
    await h.ready();
    const a = await h.lead();
    const { id } = (await a.play(10 * DAY)).body;
    await a.ask("DELETE", `/bookings/${id}`);
    const [bill] = await h.bills();
    const [invoice] = service.stripe.invoices.values();
    expect(invoice!.status).toBe("void");
    expect(bill).toMatchObject({
      ...{ booking: id, state: "void", cents: 19900, number: "TEST-0001", invoice: invoice!.id },
      ...{ issued: expect.any(Number), made: expect.any(Number), due: expect.any(Number) },
    });
    for (const gone of ["email", "company", "customer", "page", "pdf", "next", "tries"]) {
      expect(bill).not.toHaveProperty(gone);
    }
    // Also after Stripe has told of it once more, and with the booking gone it is still there.
    await service.asOperator("POST", "/operator/stripe", { booking: id });
    await a.ask("DELETE", "/account");
    expect(await h.bills()).toMatchObject([{ number: "TEST-0001", booking: "" }]);
    expect(JSON.stringify(await h.bills()).length).toBeLessThan(320);
  });

  it("make us ask Stripe: what is refused is refused before", async () => {
    await h.ready();
    const a = await h.lead();
    const made = [];
    for (const day of [10, 11, 12]) made.push((await a.play(day * DAY)).body);
    expect(probes()).toBe(3);
    for (let n = 0; n < 5; n++) {
      expect((await a.play(13 * DAY)).body).toEqual({ error: "too-many-requests" });
    }
    expect(probes()).toBe(3);
    // Seven new times are left of the day's ten; one waits for the operator, and nobody is asked.
    for (let n = 0; n < 7; n++) {
      expect((await a.move(made[0].id, (14 + n) * DAY)).status).toBe(200);
    }
    for (let n = 0; n < 5; n++) {
      expect((await a.move(made[0].id, 30 * DAY)).body).toEqual({ error: "too-many" });
    }
    await a.ask("DELETE", `/bookings/${made[1].id}`);
    expect((await a.play(30 * DAY)).body).toEqual({ error: "too-many" });
    expect(probes()).toBe(3);
  });

  it("hold a time unpaid: the lead's own new time does not give more time to pay", async () => {
    await h.ready();
    const a = await h.lead();
    const { id } = (await a.play(10 * DAY)).body;
    const booking = async () => (await a.account()).bookings[0];
    const { payBy } = await booking();
    service.time += 2 * DAY;
    expect((await a.move(id, 40 * DAY)).body.state).toBe("awaiting-payment");
    expect((await booking()).payBy).toBe(payBy);
    expect(h.last(LEAD)).toContain("Please pay by Sat, 9 January 2027");
    // Sooner, if the new start asks for it.
    await a.move(id, 4 * DAY);
    expect((await booking()).payBy).toBe(at(3 * DAY));
    await a.move(id, 40 * DAY);
    expect((await booking()).payBy).toBe(at(3 * DAY));
    // Nor by way of a request that waits: hardly any time is left by then.
    service.time = START + 3 * DAY - HOUR + MINUTE;
    for (const day of [41, 42]) {
      expect((await a.move(id, day * DAY)).body.state).toBe("requested");
      expect(h.last(OPERATOR)).toContain("whose time to pay is over, or nearly");
    }
    // The operator can give it.
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect(await booking()).not.toHaveProperty("payBy");
  });
});
