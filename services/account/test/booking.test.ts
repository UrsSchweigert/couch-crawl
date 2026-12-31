import { noCredits, type Credits } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { decodeData, emptyData, encodeData } from "../src/database";
import { isOpen } from "../src/times";
import { at, DAY, HOUR, OPERATOR, START, testService } from "./helpers";

const service = testService();
const EMAIL = "lead@example.test";

async function lead(email = EMAIL, credits = 0) {
  const token = await service.signIn(email);
  const ask = (method: string, path: string, body?: unknown) =>
    service.ask(method, path, body, token);
  const grant = (product: string, count = 1) => service.grant(email, product, count);
  if (credits) await grant("full", credits);
  const asked = (kind: string, start: string, more: object) => ({
    kind,
    start,
    ...(kind === "play" ? { size: "full" } : {}),
    ...more,
  });
  return {
    ask,
    grant,
    /** A request. */
    book: (kind: string, start: string, more: object = {}) =>
      ask("POST", "/bookings", asked(kind, start, more)),
    /** A request that the operator confirms. */
    confirmed: (kind: string, start: string, more: object = {}) =>
      service.confirmed(token, asked(kind, start, more)),
    account: async () => (await ask("GET", "/account")).body,
  };
}
const credits = (some: Partial<Credits> = {}): Credits => ({ ...noCredits(), ...some });
const refused = (error: string) => ({ status: 409, body: { error } });
const codeOf = (link: string): string => new URL(link).searchParams.get("code")!;
const linked = (link: string) => service.ask("GET", `/link/${codeOf(link)}`);

describe("trial and credits", () => {
  it("gives a trial as often as it is asked for, also beside another one (#86)", async () => {
    await service.open();
    const a = await lead();
    const before = service.mails.length;
    const first = await a.book("trial", at(DAY));
    expect(first.status).toBe(201);
    expect((await a.book("trial", at(2 * DAY))).status).toBe(201);
    await a.ask("DELETE", `/bookings/${first.body.id}`);
    expect((await a.confirmed("trial", at(3 * DAY))).body.state).toBe("booked");
    // Also once it is over, and with a credit on the account.
    service.time = START + 4 * DAY;
    await a.grant("full");
    expect((await a.confirmed("trial", at(5 * DAY))).body.state).toBe("booked");
    const { bookings, trialAvailable } = await a.account();
    expect(bookings).toHaveLength(4);
    for (const booking of bookings) {
      expect(booking.kind).toBe("trial");
      expect(booking).not.toHaveProperty("due");
      expect(booking).not.toHaveProperty("size");
    }
    expect((await a.account()).credits).toEqual(credits({ full: 1 }));
    for (const { mail } of service.mails.slice(before)) {
      // Links are left out: their codes are random letters, and now and then spell "EUR" or "PAY".
      const words = `${mail.subject}\n${mail.text}`.replace(/https?:\/\/\S+/g, "");
      expect(words).not.toMatch(/EUR|\bpa(y|id)|invoice/i);
    }
    // For pages from before, which would take a missing word for "used".
    expect(trialAvailable).toBe(true);
  });

  it("removes everything when the account is deleted", async () => {
    await service.open();
    const a = await lead(EMAIL, 2);
    const { link } = (await a.confirmed("play", at(3 * DAY))).body;
    expect((await a.ask("DELETE", "/account")).status).toBe(204);
    expect((await a.ask("GET", "/account")).status).toBe(401);
    expect((await linked(link)).status).toBe(404);
    expect(service.database.dump()).not.toContain(EMAIL);
  });
});

describe("deleting an account whose trial had begun", () => {
  it("leaves nothing of it, and a new one gets a trial again", async () => {
    await service.open();
    const empty = service.database.dump();
    const a = await lead();
    await a.confirmed("trial", at(DAY));
    service.time = Date.parse(at(DAY));
    await a.ask("DELETE", "/account");
    expect(service.database.dump()).not.toContain(EMAIL);
    const kept = (text: string): string[] => Object.keys(JSON.parse(text)).sort();
    expect(kept(service.database.dump())).toEqual(kept(empty));
    expect((await (await lead()).book("trial", at(2 * DAY))).status).toBe(201);
  });

  it("forgets the fingerprints of spent trials that were kept before", () => {
    const old = JSON.stringify({ ...JSON.parse(encodeData(emptyData())), spentTrials: ["abc"] });
    expect(encodeData(decodeData(old))).toBe(encodeData(emptyData()));
  });
});

describe("times and capacity", () => {
  it("does not overlap with one session at once", async () => {
    await service.open();
    const a = await lead(EMAIL, 2);
    const b = await lead("other@example.test", 2);
    expect((await a.book("play", at(DAY + 10 * HOUR))).status).toBe(201);
    for (const start of [6.25, 10, 13.75]) {
      expect(await b.book("play", at(DAY + start * HOUR))).toEqual(refused("full"));
    }
    expect(await b.book("trial", at(DAY + 9.25 * HOUR))).toEqual(refused("full"));
    // Back to back is fine; a trial holds one hour.
    expect((await b.book("play", at(DAY + 6 * HOUR))).status).toBe(201);
    expect((await b.book("trial", at(DAY + 14 * HOUR))).status).toBe(201);
  });

  it("runs as many at once as the capacity says", async () => {
    await service.open(2);
    const a = await lead(EMAIL, 10);
    expect((await a.confirmed("play", at(DAY))).status).toBe(200);
    expect((await a.confirmed("play", at(DAY + 4 * HOUR))).status).toBe(200);
    // Over both of them, but never more than one of them at a time.
    expect((await a.confirmed("play", at(DAY + 2 * HOUR))).status).toBe(200);
    expect(await a.book("play", at(DAY + 3 * HOUR))).toEqual(refused("full"));
  });

  it("books on quarter hours, 15 minutes to 90 days ahead", async () => {
    await service.open();
    const a = await lead(EMAIL, 3);
    service.time = START + HOUR;
    expect(await a.book("play", at(HOUR))).toEqual(refused("out-of-reach"));
    expect((await a.book("play", at(DAY + 1000))).status).toBe(400);
    expect((await a.book("play", "tomorrow")).status).toBe(400);
    expect(await a.book("play", at(91 * DAY))).toEqual(refused("out-of-reach"));
    expect((await a.book("play", at(HOUR + 15 * 60_000))).status).toBe(201);
    expect((await a.book("play", at(HOUR + 90 * DAY))).status).toBe(201);
  });

  it("keeps to opening times and closed dates", async () => {
    const operator = await service.open();
    // Monday 22:00 to 24:00 and Tuesday 00:00 to 02:00, and Wednesday 09:00 to 17:00.
    const windows = [
      { day: 1, from: 22 * 60, to: 1440 },
      { day: 2, from: 0, to: 120 },
      { day: 3, from: 9 * 60, to: 17 * 60 },
    ];
    const opening = { windows, hosting: [], closed: ["2027-01-13"], capacity: 1 };
    expect((await service.ask("PUT", "/operator/opening", opening, operator)).status).toBe(204);
    const a = await lead(EMAIL, 5);
    expect((await a.book("play", at(22 * HOUR))).status).toBe(201);
    expect(await a.book("play", at(2 * DAY + 13.25 * HOUR))).toEqual(refused("closed"));
    expect(await a.book("play", at(9 * DAY + 9 * HOUR))).toEqual(refused("closed"));
    const from = at(2 * DAY);
    const starts = await a.ask("GET", `/starts?kind=play&from=${from}&to=${at(3 * DAY)}`);
    expect(starts.body.starts[0]).toBe(at(2 * DAY + 9 * HOUR));
    expect(starts.body.starts.at(-1)).toBe(at(2 * DAY + 13 * HOUR));
    expect(starts.body.starts).toHaveLength(17);
  });

  it("is closed until opening times are set", () => {
    expect(isOpen({ windows: [], closed: [] }, START, START + HOUR)).toBe(false);
  });
});

describe("moving, cancelling and the link", () => {
  it("has a new time confirmed again, keeping the link and what was paid", async () => {
    await service.open();
    const a = await lead(EMAIL, 2);
    const booked = (await a.confirmed("play", at(3 * DAY))).body;
    // Its own time is no obstacle.
    const moved = await a.ask("PUT", `/bookings/${booked.id}`, { start: at(3 * DAY + HOUR) });
    expect(moved.body).toMatchObject({ start: at(3 * DAY + HOUR), state: "requested" });
    expect(moved.body).not.toHaveProperty("link");
    expect((await linked(booked.link)).status).toBe(404);
    const again = await service.asOperator("POST", "/operator/confirm", { booking: booked.id });
    // Paid already: nothing is taken again.
    expect(again.body).toMatchObject({ state: "booked", link: booked.link });
    expect((await a.account()).credits.full).toBe(1);
    expect((await a.confirmed("play", at(4 * DAY))).status).toBe(200);
    expect(await a.ask("PUT", `/bookings/${booked.id}`, { start: at(4 * DAY) })).toEqual(
      refused("full"),
    );
    expect((await linked(booked.link)).body).toEqual({
      kind: "play",
      opens: at(3 * DAY + HOUR - 10 * 60_000),
      start: at(3 * DAY + HOUR),
      end: at(3 * DAY + 5 * HOUR),
      open: false,
    });
  });

  it("allows both only until the start, and the link dies with the time", async () => {
    await service.open();
    const a = await lead(EMAIL, 1);
    const { id, link } = (await a.confirmed("play", at(DAY))).body;
    service.time = START + DAY;
    expect((await linked(link)).body.open).toBe(true);
    expect(await a.ask("DELETE", `/bookings/${id}`)).toEqual(refused("started"));
    expect(await a.ask("PUT", `/bookings/${id}`, { start: at(2 * DAY) })).toEqual(
      refused("started"),
    );
    service.time = START + DAY + 4 * HOUR;
    expect((await linked(link)).status).toBe(404);
    expect((await a.account()).bookings).toEqual([expect.not.objectContaining({ link })]);
    expect((await a.account()).bookings[0].state).toBe("over");
  });

  it("kills the link on cancelling and mails each step", async () => {
    await service.open();
    const a = await lead(EMAIL, 1);
    const { id, link } = (await a.confirmed("play", at(3 * DAY))).body;
    const confirmation = service.mails.at(-1)!;
    expect(confirmation.address).toBe(EMAIL);
    expect(confirmation.mail.text).toContain(link);
    expect(confirmation.mail.text).toContain("Thu, 7 January 2027, 00:00 UTC");
    const before = service.mails.length;
    await a.ask("PUT", `/bookings/${id}`, { start: at(4 * DAY) });
    await a.ask("DELETE", `/bookings/${id}`);
    expect((await linked(link)).status).toBe(404);
    const [again, request, gone] = service.mails.slice(before);
    expect([again!.address, request!.address, gone!.address]).toEqual([EMAIL, OPERATOR, EMAIL]);
    expect(again!.mail.text).toContain("Fri, 8 January 2027, 00:00 UTC");
    expect(request!.mail.text).toContain(EMAIL);
    for (const { mail } of [again!, request!, gone!]) expect(mail.text).not.toContain(link);
    expect((await a.account()).credits.full).toBe(1);
  });

  it("books also when the mail cannot be sent", async () => {
    await service.open();
    const a = await lead(EMAIL, 1);
    service.mailDown = true;
    expect((await a.book("play", at(DAY))).status).toBe(201);
  });

  it("hides one team lead's bookings from another", async () => {
    await service.open();
    const a = await lead(EMAIL, 1);
    const b = await lead("other@example.test");
    const { id } = (await a.book("play", at(DAY))).body;
    const none = { status: 404, body: { error: "no-booking" } };
    expect(await b.ask("DELETE", `/bookings/${id}`)).toEqual(none);
    expect(await b.ask("PUT", `/bookings/${id}`, { start: at(2 * DAY) })).toEqual(none);
    expect((await b.account()).bookings).toEqual([]);
  });
});

describe("operator", () => {
  const calls: [string, string, unknown?][] = [
    ["GET", "/operator/opening"],
    ["PUT", "/operator/opening", { windows: [], closed: [], capacity: 0 }],
    ["GET", "/operator/bookings"],
    ["PUT", "/operator/bookings/abc", { start: at(DAY) }],
    ["DELETE", "/operator/bookings/abc"],
    ["POST", "/operator/credits", { email: EMAIL, product: "full", change: 5 }],
    ["POST", "/operator/confirm", { booking: "abc" }],
    ["POST", "/operator/decline", { booking: "abc" }],
    ["POST", "/operator/paid", { booking: "abc" }],
    [
      "POST",
      "/operator/corrections",
      { id: "a".repeat(32), day: "2027-01-04", cents: -1, why: "other" },
    ],
    ["GET", "/operator/anything"],
  ];

  it("refuses everybody else", async () => {
    const a = await lead();
    for (const [method, path, body] of calls) {
      expect((await a.ask(method, path, body)).status).toBe(403);
      expect((await service.ask(method, path, body)).status).toBe(401);
    }
    expect((await a.account()).credits).toEqual(credits());
  });

  it("sees and changes every booking and grants credits", async () => {
    const token = await service.open();
    const a = await lead();
    const ask = (method: string, path: string, body?: unknown) =>
      service.ask(method, path, body, token);
    const grant = (change: number, product = "full") =>
      ask("POST", "/operator/credits", { email: EMAIL, product, change });
    expect((await grant(2)).body).toEqual({ credits: credits({ full: 2 }) });
    expect((await grant(-1)).body).toEqual({ credits: credits({ full: 1 }) });
    expect((await grant(1, "gold")).status).toBe(400);
    expect(await grant(-2)).toEqual(refused("credit-limit"));
    const { id } = (await a.confirmed("play", at(DAY))).body;
    expect((await ask("GET", "/operator/bookings")).body.bookings).toEqual([
      expect.objectContaining({ id, email: EMAIL }),
    ]);
    // Outside the opening times too.
    const shut = { windows: [], hosting: [], closed: [], capacity: 1 };
    await ask("PUT", "/operator/opening", shut);
    expect((await ask("PUT", `/operator/bookings/${id}`, { start: at(2 * DAY) })).status).toBe(200);
    // Also while it runs.
    service.time = START + 2 * DAY + HOUR;
    expect((await ask("DELETE", `/operator/bookings/${id}`)).body.state).toBe("cancelled");
    expect((await a.account()).credits.full).toBe(1);
    expect(service.mails.at(-1)!.address).toBe(EMAIL);
    expect((await ask("GET", "/account")).body).toMatchObject({ email: OPERATOR, operator: true });
  });

  it("takes credits back also when a refund left more than the ceiling", async () => {
    await service.open();
    const a = await lead(EMAIL, 1);
    const { id } = (await a.confirmed("play", at(3 * DAY))).body;
    expect((await a.grant("full", 100)).status).toBe(200);
    await a.ask("DELETE", `/bookings/${id}`);
    expect(await a.grant("full", 1)).toEqual(refused("credit-limit"));
    expect((await a.grant("full", -1)).body).toEqual({ credits: credits({ full: 100 }) });
  });

  it("refuses opening times that make no sense", async () => {
    const operator = await service.open();
    const good = { windows: [], hosting: [], closed: [], capacity: 1 };
    for (const bad of [
      { ...good, capacity: -1 },
      { ...good, windows: [{ day: 7, from: 0, to: 60 }] },
      { ...good, windows: [{ day: 1, from: 60, to: 60 }] },
      { ...good, closed: ["2027-02-30"] },
      { ...good, closed: "no" },
      { ...good, hosting: undefined },
      { ...good, hosting: [{ day: 1, from: 60, to: 30 }] },
    ]) {
      expect((await service.ask("PUT", "/operator/opening", bad, operator)).status).toBe(400);
    }
  });
});
