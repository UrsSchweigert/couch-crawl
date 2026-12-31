/**
 * What was requested from 2026-12-24 to 2026-12-26 keeps its conditions (#100): cancelling is free
 * until 48 hours before the start, for a credit. Those of today: steps.test.ts.
 */
import { noCredits } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import type { Booking } from "../src/database";
import { historyView } from "../src/history";
import { at, BILLING, DAY, HOUR, PRICES, START, testService } from "./helpers";

const service = testService({ shop: false, old: true });
const EMAIL = "lead@example.test";
const refused = (error: string) => ({ status: 409, body: { error } });
const LIMIT = 48 * HOUR;
const IN_FIVE_DAYS = 5 * DAY;

const operator = (method: string, path: string, body?: unknown) =>
  service.asOperator(method, `/operator/${path}`, body);

async function lead() {
  await service.open(5);
  const token = await service.signIn(EMAIL);
  const ask = (method: string, path: string, body?: unknown) =>
    service.ask(method, path, body, token);
  const account = async () => (await ask("GET", "/account")).body;
  const request = async (start = IN_FIVE_DAYS, more: object = {}): Promise<string> =>
    (await ask("POST", "/bookings", { kind: "play", size: "small", start: at(start), ...more }))
      .body.id;
  return {
    ask,
    account,
    request,
    booking: async (id: string) =>
      (await account()).bookings.find((b: { id: string }) => b.id === id),
    /** Confirmed and paid. */
    paid: async (start = IN_FIVE_DAYS, more: object = {}): Promise<string> => {
      const id = await request(start, more);
      await operator("POST", "confirm", { booking: id });
      await operator("POST", "paid", { booking: id });
      return id;
    },
    /** `told`: what the page said would come back. */
    cancel: (id: string, told?: "back" | "none") =>
      ask("DELETE", `/bookings/${id}${told ? `?credit=${told}` : ""}`),
    credits: async () => (await account()).credits,
  };
}
const last = () => service.mails.filter((m) => m.address === EMAIL).at(-1)!.mail.text;
const invoiced = async (id: string) => {
  const details = {
    ...{ name: "Erika Muster", street: "Weg 2", zip: "00000", city: "Musterstadt" },
    ...{ country: "DE", email: "billing@example.test", taxNumber: "000/000/00000", vatId: "" },
    ...{ iban: "DE02120300000000202051", bic: "", accountHolder: "", paymentDays: 14 },
    ...{ replyTo: "reply@example.test", smallBusiness: true },
  };
  await operator("PUT", "settings", details);
  return operator("POST", "invoices", { booking: id });
};
const invoices = async () => (await operator("GET", "invoices")).body.invoices;

describe("cancelling a paid session", () => {
  it("is free up to exactly 48 hours before the start, and not a moment later", async () => {
    const a = await lead();
    const first = await a.paid(IN_FIVE_DAYS, { host: "kickoff" });
    const second = await a.paid();
    service.time = START + IN_FIVE_DAYS - LIMIT;
    expect(await a.booking(first)).toMatchObject({ freeUntil: at(IN_FIVE_DAYS - LIMIT) });
    expect(await a.booking(first)).not.toHaveProperty("late");
    expect((await a.cancel(first, "back")).body.history.at(-1)).toMatchObject({ credit: true });
    const back = { ...noCredits(), small: 1, "host-kickoff": 1 };
    expect(await a.credits()).toEqual(back);
    expect(last()).toContain("What was paid is back in your account as credit.");

    service.time += 1;
    expect(await a.booking(second)).toMatchObject({ late: true, state: "booked" });
    const gone = await a.cancel(second, "none");
    expect(gone.body).toMatchObject({ state: "cancelled", late: true });
    expect(gone.body.history.at(-1)).toEqual({
      ...{ at: new Date(service.time).toISOString(), what: "cancelled", by: "lead" },
      ...{ start: at(IN_FIVE_DAYS), late: 48 },
    });
    expect(await a.credits()).toEqual(back);
    expect(last()).toContain("less than 48 hours before the start, so what was paid does not come");
    expect(last()).not.toContain("back in your account");
    // Its time is free for others all the same.
    expect(await a.cancel(second, "none")).toEqual(refused("cancelled"));
  });

  it("counts hours, not days, when the clocks change", async () => {
    const a = await lead();
    await a.ask("GET", "/account?zone=Europe%2FBerlin");
    // Clocks go forward in the night to Sunday, 28 March 2027.
    const start = Date.parse("2027-03-29T10:00:00+02:00");
    const id = await a.paid(start - START);
    expect(last()).toContain("Start: Mon, 29 March 2027, 10:00 CEST (Europe/Berlin)");
    expect(last()).toContain("free until Sat, 27 March 2027, 09:00 CET (Europe/Berlin), 48 hours");
    const until = Date.parse("2027-03-27T09:00:00+01:00");
    // Past the 30 days of a sign-in.
    service.time = until - 61_000;
    const token = await service.signIn(EMAIL);
    service.time = until;
    const found = (await service.ask("GET", "/account", undefined, token)).body.bookings[0];
    expect(found.freeUntil).toBe(new Date(until).toISOString());
    expect(found).not.toHaveProperty("late");
    service.time = until + 1;
    expect(await service.ask("DELETE", `/bookings/${id}?credit=back`, undefined, token)).toEqual(
      refused("late"),
    );
  });

  it("takes nothing from a lead whose page did not say so", async () => {
    const a = await lead();
    const id = await a.paid();
    service.time = START + IN_FIVE_DAYS - HOUR;
    // A page from before the rule, and one that was drawn when it was still free.
    expect(await a.cancel(id)).toEqual(refused("old-page"));
    expect(await a.cancel(id, "back")).toEqual(refused("late"));
    expect((await a.booking(id)).state).toBe("booked");
    expect((await a.cancel(id, "none")).status).toBe(200);
  });

  it("cannot be got round by moving it first; we can move it", async () => {
    const a = await lead();
    const id = await a.paid();
    service.time = START + IN_FIVE_DAYS - LIMIT + 1;
    const later = { start: at(IN_FIVE_DAYS + 5 * DAY) };
    expect(await a.ask("PUT", `/bookings/${id}`, later)).toEqual(refused("too-late"));
    expect((await operator("PUT", `bookings/${id}`, later)).status).toBe(200);
    // By its new time.
    expect(last()).toContain("Cancelling is free until Tue, 12 January 2027");
    expect((await a.cancel(id, "back")).status).toBe(200);
    expect((await a.credits()).small).toBe(1);
  });

  it("leaves the lead 48 hours, or until the start, when we move it", async () => {
    const a = await lead();
    const id = await a.paid();
    const until = async () => (await a.booking(id)).freeUntil;
    const move = async (start: number) => {
      const moved = await operator("PUT", `bookings/${id}`, { start: at(start) });
      expect(moved.status).toBe(200);
      // The same date in the history as in the line.
      expect(moved.body.history.at(-1)).toMatchObject({ by: "us", freeUntil: await until() });
    };
    // 49 hours ahead: the usual rule would leave one.
    service.time = START + HOUR;
    await move(50 * HOUR);
    expect(await until()).toBe(at(49 * HOUR));
    expect(last()).toContain("free until Wed, 6 January 2027, 01:00 UTC, because we moved it");
    service.time = START + 49 * HOUR;
    expect(await a.booking(id)).not.toHaveProperty("late");
    service.time += 1;
    expect(await a.booking(id)).toMatchObject({ late: true });
    expect(await a.cancel(id, "back")).toEqual(refused("late"));
  });

  it("is free until the start when we move it to 24 hours ahead", async () => {
    const a = await lead();
    const id = await a.paid();
    service.time = START + HOUR;
    await operator("PUT", `bookings/${id}`, { start: at(25 * HOUR) });
    expect((await a.booking(id)).freeUntil).toBe(at(25 * HOUR));
    expect(last()).toContain("free until the start, Tue, 5 January 2027, 01:00 UTC, because we");
    service.time = START + 25 * HOUR - 1;
    expect((await a.cancel(id, "back")).body.history.at(-1)).toMatchObject({ credit: true });
  });

  it("keeps what an earlier move of ours promised", async () => {
    const a = await lead();
    const id = await a.paid();
    const until = async () => (await a.booking(id)).freeUntil;
    const move = (start: number) => operator("PUT", `bookings/${id}`, { start: at(start) });
    // Promised until day 8; the start is the only limit to that.
    await move(10 * DAY);
    expect(await until()).toBe(at(8 * DAY));
    await move(9 * DAY);
    expect(await until()).toBe(at(8 * DAY));
    service.time = START + HOUR;
    for (const start of [25 * HOUR, 50 * HOUR]) {
      await move(start);
      expect(await until()).toBe(at(start));
    }
    // It was only capped, not lost.
    await move(9 * DAY);
    expect(await until()).toBe(at(8 * DAY));
    // What the lead asks for is the lead's own choice, on the usual conditions.
    await a.ask("PUT", `/bookings/${id}`, { start: at(DAY + 2 * HOUR) });
    expect(await a.booking(id)).toMatchObject({ paid: true, state: "requested" });
    expect(last()).toContain("once it is confirmed and paid it is binding");
    await operator("POST", "confirm", { booking: id });
    expect(await a.booking(id)).toMatchObject({ late: true });
  });

  it("does not become free by our moving one that was already binding", async () => {
    const a = await lead();
    const id = await a.paid(DAY);
    expect(last()).toContain("so it is binding");
    await operator("PUT", `bookings/${id}`, { start: at(DAY + HOUR) });
    expect(await a.booking(id)).toMatchObject({ late: true });
  });

  it("gives everything back when it is we who cancel, however late", async () => {
    const a = await lead();
    const id = await a.paid();
    service.time = START + IN_FIVE_DAYS + HOUR;
    const gone = await operator("DELETE", `bookings/${id}`);
    expect(gone.body.history.at(-1)).toMatchObject({ by: "us", credit: true });
    expect(gone.body).not.toHaveProperty("late");
    expect((await a.credits()).small).toBe(1);
  });
});

describe("what is not confirmed and paid", () => {
  it("is withdrawn, declined or lapses without a loss, however late", async () => {
    const a = await lead();
    await service.grant(EMAIL, "small", 3);
    // The session is paid by credit, the host is not paid yet.
    const start = DAY;
    const part = { host: "kickoff" };
    const withdrawn = await a.request(start, part);
    expect(last()).toContain("It starts in less than 48 hours: once it is confirmed and paid");
    await operator("POST", "confirm", { booking: withdrawn });
    expect((await a.credits()).small).toBe(2);
    // Also from a page that knows of no conditions.
    expect((await a.cancel(withdrawn)).body.history.at(-1)).toMatchObject({ credit: true });
    expect((await a.credits()).small).toBe(3);

    const lapsing = await a.request(start, part);
    await operator("POST", "confirm", { booking: lapsing });
    service.time = START + start;
    expect((await a.booking(lapsing)).state).toBe("lapsed");
    expect((await a.credits()).small).toBe(3);

    // Paid, a new time asked for, and we decline it when it is near.
    const declined = await a.request(4 * DAY);
    await operator("POST", "confirm", { booking: declined });
    await a.ask("PUT", `/bookings/${declined}`, { start: at(4 * DAY + HOUR) });
    service.time = START + 4 * DAY;
    await operator("POST", "decline", { booking: declined });
    expect((await a.credits()).small).toBe(3);
    expect(service.mails.at(-1)!.mail.subject).toContain("session is cancelled");
    expect(last()).toContain("What was paid is back in your account as credit.");
  });

  it("declined after a new time was asked for, says that the whole session is off", async () => {
    const a = await lead();
    const whole = "This cancels the whole session. It does not go back to its earlier time";
    const decline = async (id: string): Promise<string> => {
      await operator("POST", "decline", { booking: id });
      expect((await a.booking(id)).state).toBe("declined");
      return last();
    };
    // Confirmed and not paid: nothing to give back.
    const unpaid = await a.request(IN_FIVE_DAYS);
    await operator("POST", "confirm", { booking: unpaid });
    await a.ask("PUT", `/bookings/${unpaid}`, { start: at(IN_FIVE_DAYS + HOUR) });
    const nothing = await decline(unpaid);
    expect(nothing).toContain(whole);
    expect(nothing).not.toMatch(/credit|money/);

    const paid = await a.paid();
    await a.ask("PUT", `/bookings/${paid}`, { start: at(IN_FIVE_DAYS + HOUR) });
    const told = await decline(paid);
    expect(told).toContain(whole);
    // It may be one that we had set.
    expect(told).toContain("\nThe new time: ");
    expect(told).not.toContain("you asked for:");
    expect(told).toContain("What was paid is back in your account as credit.");
    expect(told).toMatch(/^Hello,\n\nYou receive this mail because[^]*\n\nWickwardens team$/);

    // Never confirmed, moved or not: there was no session that could be lost.
    const asked = await a.request(IN_FIVE_DAYS);
    await a.ask("PUT", `/bookings/${asked}`, { start: at(IN_FIVE_DAYS + HOUR) });
    expect(await decline(asked)).not.toContain(whole);
  });

  it("is reminded of, with what was paid only if something was", async () => {
    const a = await lead();
    const reminder = async (): Promise<string> => {
      const from = service.mails.length;
      await service.sweep();
      return service.mails
        .slice(from)
        .filter(({ address, mail }) => address === EMAIL && mail.subject.includes("lapse"))
        .map(({ mail }) => mail.text)
        .join("\n");
    };
    const nothing = await a.request(DAY);
    const due = await a.request(DAY + HOUR);
    await operator("POST", "confirm", { booking: due });
    service.time = START + DAY - HOUR / 2;
    const both = await reminder();
    expect(both).toContain("We have not confirmed it yet.\n");
    expect(both).toContain("It is not paid yet: 99.00 EUR.\n");
    expect(both).not.toContain("What was paid");
    await a.cancel(nothing);
    await a.cancel(due);

    const paid = await a.paid(4 * DAY);
    await a.ask("PUT", `/bookings/${paid}`, { start: at(4 * DAY + HOUR) });
    service.time = START + 4 * DAY + HOUR / 2;
    expect(await reminder()).toContain(
      "We have not confirmed it yet. What was paid before comes back as credit.",
    );
  });

  it("nor is there such a rule for a trial", async () => {
    const a = await lead();
    const { body } = await a.ask("POST", "/bookings", { kind: "trial", start: at(DAY) });
    await operator("POST", "confirm", { booking: body.id });
    expect(last()).not.toMatch(/48 hours|binding|Cancelling/);
    const booking = await a.booking(body.id);
    for (const word of ["late", "freeUntil", "freeHours"]) expect(booking).not.toHaveProperty(word);
    expect((await a.cancel(body.id)).status).toBe(200);
  });
});

describe("the conditions of a booking", () => {
  it("are those that the page showed, or nothing is booked", async () => {
    const a = await lead();
    const play = { kind: "play", size: "small", start: at(DAY), billing: BILLING };
    for (const freeHours of [undefined, 48, "24"]) {
      const asked = { ...play, prices: PRICES(), freeHours };
      expect(await a.ask("POST", "/bookings", asked)).toEqual(refused("old-page"));
    }
    expect((await a.account()).bookings).toEqual([]);
  });

  it("stay the old ones for what was requested before there were any", async () => {
    const a = await lead();
    const id = await a.paid();
    await service.database.atomically((tx) => {
      const { freeHours, ...old } = tx.bookings()[0]!;
      expect(freeHours).toBe(48);
      tx.putBooking(old);
    });
    service.time = START + IN_FIVE_DAYS - HOUR;
    expect(await a.booking(id)).not.toHaveProperty("freeUntil");
    const moved = await a.ask("PUT", `/bookings/${id}`, { start: at(IN_FIVE_DAYS + HOUR) });
    expect(moved.status).toBe(200);
    await operator("POST", "confirm", { booking: id });
    expect(last()).not.toMatch(/48 hours|binding/);
    // From a page of that time too.
    expect((await a.cancel(id)).body.history.at(-1)).toMatchObject({ credit: true });
    expect((await a.credits()).small).toBe(1);
  });

  it("are in the mails also where the operator wrote their own words", async () => {
    const a = await lead();
    const own = { id: "confirmed", subject: "Yes", body: "{time} {link}" };
    expect((await operator("PUT", "templates", own)).status).toBe(204);
    const seen = (await operator("POST", "preview", own)).body.body;
    // The preview shows what a request of today gets.
    expect(seen).toContain("\n\nWhat you get back if you cancel:\n- until Sat, 2 January");
    const gone = { id: "cancelled", subject: "Bye", body: "{time}" };
    const left = (await operator("POST", "preview", gone)).body.body;
    expect(left).toContain("\n\nYou cancelled it less than 24 hours");
    expect((await operator("PUT", "templates", gone)).status).toBe(204);
    await service.grant(EMAIL, "small");
    const id = await a.request();
    await operator("POST", "confirm", { booking: id });
    expect(last()).toMatch(/^Sat, 9 January.*\n\nCancelling is free until Thu, 7 January 2027/);
    service.time = START + IN_FIVE_DAYS - HOUR;
    await a.cancel(id, "none");
    expect(last()).toMatch(/\n\nYou cancelled it less than 48 hours before the start/);
    // A trial adds nothing.
    const { body } = await a.ask("POST", "/bookings", { kind: "trial", start: at(9 * DAY) });
    await operator("POST", "confirm", { booking: body.id });
    expect(last()).toMatch(
      /^Wed, 13 January 2027, 00:00 UTC http\S+\n\nYour link, to run the session [^\n]*:\nhttp\S+\?session=\w+\nThe controls open 10 minutes before the start\.\n\nAttached: .*$/,
    );
  });

  it("show in a history that was dropped for want of room", () => {
    const booking: Booking = {
      ...{ id: "a", email: EMAIL, kind: "play", size: "small", start: START, code: "ABCDE" },
      ...{ state: "cancelled", held: ["small"], freeHours: 48, late: true },
    };
    expect(historyView(booking).at(-1)).toEqual({ what: "cancelled", by: "lead", late: 48 });
  });
});

describe("the invoice of a session that was cancelled too late", () => {
  it("stands, and can still be made", async () => {
    const a = await lead();
    const id = await a.paid();
    const other = await a.paid();
    await invoiced(id);
    service.time = START + IN_FIVE_DAYS - HOUR;
    await a.cancel(id, "none");
    await a.cancel(other, "none");
    expect((await invoices())[0]).toMatchObject({ needsCancellation: false });
    expect((await invoices())[0]).not.toHaveProperty("dropped");
    expect((await invoiced(other)).body.number).toBe("CC-2027-0002");
    expect((await invoices()).map((i: any) => i.needsCancellation)).toEqual([false, false]); // eslint-disable-line @typescript-eslint/no-explicit-any
    // Nothing is to be paid again.
    expect(last()).toContain("0.00 EUR for the session");
    // It stays so when the account goes.
    await a.ask("DELETE", "/account");
    expect((await invoices()).map((i: any) => i.needsCancellation)).toEqual([false, false]); // eslint-disable-line @typescript-eslint/no-explicit-any
  });

  it("is owed a cancellation when it was for another day", async () => {
    const a = await lead();
    const id = await a.paid();
    await invoiced(id);
    await operator("PUT", `bookings/${id}`, { start: at(6 * DAY) });
    service.time = START + 6 * DAY - HOUR;
    await a.cancel(id, "none");
    expect((await invoices())[0].needsCancellation).toBe(true);
    await a.ask("DELETE", "/account");
    expect((await invoices())[0].needsCancellation).toBe(true);
  });

  it("stands when the account is deleted instead, which the page has to say", async () => {
    const a = await lead();
    const id = await a.paid();
    await invoiced(id);
    service.time = START + IN_FIVE_DAYS - HOUR;
    expect(await a.ask("DELETE", "/account")).toEqual(refused("old-page"));
    expect((await a.account()).bookings).toHaveLength(1);
    expect((await a.ask("DELETE", "/account?credit=none")).status).toBe(204);
    expect((await invoices())[0].needsCancellation).toBe(false);
    expect(service.database.dump()).not.toContain('"booked"');
  });
});
