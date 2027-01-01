/** The function as AWS calls it, on a made-up table and a made-up SES. */
import { isTicket } from "../../game/src/checkTicket";
import { MAX_PICTURE_BYTES, PROTOCOL_VERSION } from "@couch-crawl/protocol";
import { describe, expect, it, vi } from "vitest";
import { DynamoDatabase, MAX_STATE_BYTES, type Stored, type Table } from "../src/dynamo";
import { createFunction, modeFrom, stripeKeys, type FunctionEvent } from "../src/lambda";
import { MemoryDatabase } from "../src/database";
import { MailRefused } from "../src/mail";
import { MemoryMails } from "../src/mails";
import { MemoryPictures } from "../src/pictures";
import { headerText, sesSender } from "../src/sesSender";
import { FAKE_KEYS } from "../src/stripe/fake";
import { Payments } from "../src/stripe/payments";
import { frame, jpeg, segment } from "../../../packages/protocol/test/jpeg";
import { BILLING, DAY, HOUR, PRICES } from "./helpers";

const OPERATOR = "operator@example.test";

function fakeTable() {
  const items = new Map<string, Stored>();
  const table: Table & { items: typeof items; writes: number } = {
    items,
    writes: 0,
    async get(key) {
      return items.get(key);
    },
    async write(state, seen, documents) {
      if ((items.get("state")?.version ?? 0) !== seen) return false;
      if (documents.some(([key]) => items.has(key))) return false;
      items.set("state", state);
      for (const [key, data] of documents) items.set(key, { version: 1, data });
      table.writes++;
      return true;
    },
    async put(key, item, seen) {
      if ((items.get(key)?.version ?? 0) !== seen) return false;
      items.set(key, item);
      return true;
    },
  };
  return table;
}

function setup() {
  const table = fakeTable();
  const sent: { to: string; body: Record<string, any> }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  let time = Date.parse("2027-01-04T08:00:00Z");
  let woken = 0;
  let wakeFails = false;
  let asleep = true;
  const glanced: (string | undefined)[] = [];
  const mail = sesSender({
    region: "eu-central-1",
    from: "Wickwardens <invite@example.test>",
    configurationSet: "set",
    credentials: () => ({ accessKeyId: "id", secretAccessKey: "secret", sessionToken: "token" }),
    fetch: async (_url, init) => {
      const body = JSON.parse(init!.body as string);
      sent.push({ to: body.Destination.ToAddresses[0], body });
      return new Response("{}");
    },
  });
  const pictures = new MemoryPictures();
  const handler = createFunction({
    pictures,
    database: new DynamoDatabase(table),
    mail,
    key: "secret key",
    serverKey: "server key",
    operators: [OPERATOR],
    site: "https://game.example.test/",
    now: () => time,
    wake: async () => {
      woken++;
      if (wakeFails) throw new Error("no answer");
    },
    glance: async (rest) => {
      glanced.push(rest);
      return asleep ? null : { idleSeconds: 0, players: 0 };
    },
  });
  async function call(method: string, path: string, body?: unknown, token?: string, key?: string) {
    const [rawPath, rawQueryString = ""] = path.split("?");
    const event: FunctionEvent = {
      requestContext: { http: { method, sourceIp: "192.0.2.1" } },
      rawPath: rawPath!,
      rawQueryString,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(key ? { "x-server-key": key } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    };
    const answer = (await handler(event)) as { statusCode: number; body?: string };
    return {
      status: answer.statusCode,
      body: answer.body ? JSON.parse(answer.body) : undefined,
    };
  }
  async function signIn(email: string): Promise<string> {
    const { ticket } = (await call("POST", "/signin/code", { email })).body;
    const code = /\d{6}/.exec(sent.at(-1)!.body.Content.Simple.Body.Text.Data)![0];
    return (await call("POST", "/signin", { email, code, ticket })).body.token;
  }
  return {
    table,
    sent,
    pictures,
    call,
    signIn,
    tick: () => handler({ source: "aws.events" }),
    at: (ms: number) => (time = ms),
    woken: () => woken,
    failWakes: () => (wakeFails = true),
    /** What the game server was asked for connection tests, and whether it answers. */
    glanced,
    getUp: () => (asleep = false),
  };
}

describe("the function", () => {
  it("tells a deploy whether a session is running or due, and nothing about it", async () => {
    const s = setup();
    const free = {
      busy: false,
      release: "",
      protocol: PROTOCOL_VERSION,
      publicMail: true,
      answers: true,
    };
    const start = Date.parse("2027-01-06T10:00:00Z");
    expect(await s.call("GET", "/release")).toEqual({ status: 200, body: free });
    const operator = await s.signIn(OPERATOR);
    const lead = await s.signIn("lead@example.test");
    const opening = {
      ...{ windows: [{ day: 3, from: 0, to: 1440 }], hosting: [], closed: [], capacity: 1 },
    };
    await s.call("PUT", "/operator/opening", opening, operator);
    const asked = { kind: "trial", start: new Date(start).toISOString() };
    const { status, body } = await s.call("POST", "/bookings", asked, lead);
    expect(status).toBe(201);
    const busy = async (ms: number): Promise<unknown> => {
      s.at(ms);
      return (await s.call("GET", "/release")).body.busy;
    };
    expect(await busy(start - 2 * HOUR - 1)).toBe(false);
    // Not confirmed yet, but that can still happen.
    expect(await busy(start - 2 * HOUR)).toBe(true);
    expect(await busy(start - 1)).toBe(true);
    // Too late for that; nothing has let it lapse yet.
    expect(await busy(start)).toBe(false);
    s.at(start - 2 * HOUR);
    await s.call("POST", "/operator/confirm", { booking: body.id }, operator);
    const end = Date.parse(body.end as string);
    expect(await busy(start)).toBe(true);
    expect(await busy(end - 1)).toBe(true);
    expect(await busy(end)).toBe(false);
    await s.call("POST", "/operator/tests", undefined, operator);
    expect(await busy(end + 1)).toBe(true);
    expect(await busy(end + 4 * HOUR)).toBe(false);
  });

  it("starts the server for a test session at once, and only just after that", async () => {
    const s = setup();
    const made = Date.parse("2027-01-05T10:00:00Z");
    s.at(made);
    const operator = await s.signIn(OPERATOR);
    const lead = await s.signIn("lead@example.test");
    expect((await s.call("POST", "/operator/tests", undefined, lead)).status).toBe(403);
    expect(s.woken()).toBe(0);
    expect((await s.call("POST", "/operator/tests", undefined, operator)).status).toBe(201);
    expect(s.woken()).toBe(1);
    // It may have been stopping just then.
    s.at(made + 5 * 60_000);
    await s.tick();
    expect(s.woken()).toBe(2);
    // Once it has stopped for want of players it stays off, with the session still there.
    s.at(made + 15 * 60_000);
    await s.tick();
    s.at(made + HOUR);
    await s.tick();
    expect(s.woken()).toBe(2);
  });

  it("starts the server for a connection test, and tells it when it is up for nothing else", async () => {
    const s = setup();
    const made = Date.parse("2027-01-04T10:00:00Z");
    s.at(made);
    const operator = await s.signIn(OPERATOR);
    const lead = await s.signIn("lead@example.test");
    const opening = {
      windows: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 })),
      ...{ hosting: [], closed: [], capacity: 1 },
    };
    await s.call("PUT", "/operator/opening", opening, operator);
    expect((await s.call("POST", "/check", undefined, lead)).status).toBe(409);
    expect(s.woken()).toBe(0);
    const start = new Date(made + 3 * HOUR).toISOString();
    const booking = (await s.call("POST", "/bookings", { kind: "trial", start }, lead)).body;
    await s.tick();
    expect(s.glanced).toEqual([]);

    const { ticket } = (await s.call("POST", "/check", undefined, lead)).body;
    expect(s.woken()).toBe(1);
    // It may have been stopping: it is started again until it answers.
    expect((await s.call("GET", `/check/${ticket}`, undefined, lead)).body).toEqual({ up: false });
    expect(s.woken()).toBe(2);
    s.getUp();
    expect((await s.call("GET", `/check/${ticket}`, undefined, lead)).body).toEqual({ up: true });
    expect(s.woken()).toBe(2);

    s.at(made + 5 * 60_000);
    await s.tick();
    expect(isTicket("server key", "rest", s.glanced.at(-1), made + 5 * 60_000)).toBe(true);
    // The timer itself never starts it for that.
    expect(s.woken()).toBe(2);
    const told = s.glanced.length;
    s.at(made + HOUR);
    await s.tick();
    expect(s.glanced).toHaveLength(told);

    // Near a booked session it has to stay as long as ever: started 31 minutes before, it would stop
    // a minute before the session, and waking does nothing to a machine that runs.
    await s.call("POST", "/operator/confirm", { booking: booking.id }, operator);
    const begins = made + 3 * HOUR;
    s.at(begins - 31 * 60_000);
    expect((await s.call("POST", "/check", undefined, lead)).status).toBe(201);
    await s.tick();
    expect(s.glanced).toHaveLength(told);
    for (const minutes of [-14, -9, -4, 1, 30]) {
      s.at(begins + minutes * 60_000);
      await s.tick();
      expect(isTicket("server key", "stay", s.glanced.at(-1), begins + minutes * 60_000)).toBe(
        true,
      );
    }
    expect(s.glanced).toHaveLength(told + 5);
    // Over: nothing keeps it.
    s.at(begins + 2 * HOUR);
    await s.tick();
    expect(s.glanced).toHaveLength(told + 5);
  });

  it("makes a test session also when the start function does not answer", async () => {
    const s = setup();
    const operator = await s.signIn(OPERATOR);
    s.failWakes();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const made = await s.call("POST", "/operator/tests", undefined, operator);
    expect(made.status).toBe(201);
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
  });

  it("wakes the server at once for a session that is confirmed shortly before", async () => {
    const s = setup();
    const operator = await s.signIn(OPERATOR);
    const allWeek = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
    const opening = { windows: allWeek, hosting: [], closed: [], capacity: 2 };
    await s.call("PUT", "/operator/opening", opening, operator);
    const start = Date.parse("2027-01-05T10:00:00Z");
    const ask = async (email: string) => {
      const lead = await s.signIn(email);
      const wish = { kind: "trial", start: new Date(start).toISOString() };
      return (await s.call("POST", "/bookings", wish, lead)).body.id as string;
    };
    const [first, second] = [await ask("lead@example.test"), await ask("other@example.org")];
    s.at(start - DAY / 2);
    await s.call("POST", "/operator/confirm", { booking: first }, operator);
    expect(s.woken()).toBe(0);
    s.at(start - 16 * 60_000);
    // The confirmation counts even if the server cannot be started: the timer tries again.
    s.failWakes();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const { status } = await s.call("POST", "/operator/confirm", { booking: second }, operator);
    errors.mockRestore();
    expect(status).toBeLessThan(300);
    expect(s.woken()).toBe(1);
  });

  it("wakes the server at once for one that is paid or moved shortly before", async () => {
    const s = setup();
    const operator = await s.signIn(OPERATOR);
    const allWeek = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
    const opening = { windows: allWeek, hosting: [], closed: [], capacity: 2 };
    await s.call("PUT", "/operator/opening", opening, operator);
    const start = Date.parse("2027-01-05T10:00:00Z");
    const iso = (hours: number) => new Date(start + hours * HOUR).toISOString();
    const lead = await s.signIn("lead@example.test");
    const buyer = { billing: BILLING, prices: PRICES(), freeHours: 24 };
    const ask = async (wish: object, hours: number) => {
      const { body } = await s.call("POST", "/bookings", { ...wish, start: iso(hours) }, lead);
      await s.call("POST", "/operator/confirm", { booking: body.id }, operator);
      return body.id as string;
    };
    const play = await ask({ kind: "play", size: "small", ...buyer }, 0);
    const trial = await ask({ kind: "trial" }, 6);

    s.at(start - 20 * 60_000);
    expect(s.woken()).toBe(0);
    await s.call("POST", "/operator/paid", { booking: play }, operator);
    expect(s.woken()).toBe(1);
    // Moved to a time that is still far away, and then to one that is near.
    await s.call("PUT", `/operator/bookings/${trial}`, { start: iso(5) }, operator);
    expect(s.woken()).toBe(1);
    const near = await s.call("PUT", `/operator/bookings/${trial}`, { start: iso(0) }, operator);
    expect(near.status).toBe(200);
    expect(s.woken()).toBe(2);
  });

  it("keeps its state in the table and wakes the server for a paid session only", async () => {
    const s = setup();
    const operator = await s.signIn(OPERATOR);
    const allWeek = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
    const opening = { windows: allWeek, hosting: [], closed: [], capacity: 1 };
    expect((await s.call("PUT", "/operator/opening", opening, operator)).status).toBe(204);
    const lead = await s.signIn("lead@example.test");
    const start = Date.parse("2027-01-05T10:00:00Z");
    const asked = { kind: "play", size: "small", start: new Date(start).toISOString() };
    const booking = await s.call(
      "POST",
      "/bookings",
      { ...asked, billing: BILLING, prices: PRICES(), freeHours: 24 },
      lead,
    );
    expect(booking.status).toBe(201);
    const id = booking.body.id;
    await s.call("POST", "/operator/confirm", { booking: id }, operator);

    // Not paid: no wake, however near.
    s.at(start - 5 * 60_000);
    await s.tick();
    expect(s.woken()).toBe(0);
    s.at(start - DAY / 2);
    await s.call("POST", "/operator/paid", { booking: id }, operator);
    await s.tick();
    expect(s.woken()).toBe(0);
    // Up in time for the first, who can join 10 minutes before.
    s.at(start - 26 * 60_000);
    await s.tick();
    expect(s.woken()).toBe(0);
    s.at(start - 25 * 60_000);
    await s.tick();
    expect(s.woken()).toBe(1);

    // An invoice is an item of its own, and its mail goes raw with the file.
    const settings = {
      name: "Erika Mustermann Spiele",
      street: "Musterweg 2",
      zip: "00000",
      city: "Musterstadt",
      country: "DE",
      email: "billing@example.test",
      taxNumber: "000/000/00000",
      vatId: "",
      iban: "DE02120300000000202051",
      bic: "",
      accountHolder: "",
      paymentDays: 14,
      replyTo: "reply@example.test",
      smallBusiness: true,
    };
    await s.call("PUT", "/operator/settings", settings, operator);
    const invoice = await s.call("POST", "/operator/invoices", { booking: id }, operator);
    expect(invoice.status).toBe(200);
    expect([...s.table.items.keys()]).toContain(`invoice:${invoice.body.number}`);
    const raw = Buffer.from(s.sent.at(-1)!.body.Content.Raw.Data, "base64").toString();
    expect(raw).toContain("Reply-To: reply@example.test");
    expect(raw).toContain(`filename="${invoice.body.number}.pdf"`);
    const got = await s.call(
      "GET",
      `/operator/invoices/${invoice.body.number}`,
      undefined,
      operator,
    );
    expect(got.body.pdf).toBe(invoice.body.pdf);
  });

  it("warns the lead and the operator once before an unpaid request lapses", async () => {
    const s = setup();
    const operator = await s.signIn(OPERATOR);
    const allWeek = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
    const opening = { windows: allWeek, hosting: [], closed: [], capacity: 3 };
    await s.call("PUT", "/operator/opening", opening, operator);
    const lead = await s.signIn("lead@example.test");
    /** Of the mails since the last look: to whom, and what is missing. */
    let seen = s.sent.length;
    const mails = async (): Promise<string[]> => {
      await s.tick();
      const fresh = s.sent.slice(seen).map(({ body }) => {
        const text: string = body.Content.Simple.Body.Text.Data;
        const what = /not paid yet|not confirmed it yet|still open at its start/.exec(text);
        return `${body.Destination.ToAddresses[0]}: ${what?.[0]}`;
      });
      seen = s.sent.length;
      return fresh;
    };
    const request = async (start: number): Promise<string> => {
      const asked = { kind: "play", size: "small", start: new Date(start).toISOString() };
      const made = await s.call(
        "POST",
        "/bookings",
        { ...asked, billing: BILLING, prices: PRICES(), freeHours: 24 },
        lead,
      );
      seen = s.sent.length;
      return made.body.id;
    };
    const both = (what: string) => [`lead@example.test: ${what}`, `${OPERATOR}: ${what}`];

    const start = Date.parse("2027-01-08T00:00:00Z");
    const id = await request(start);
    await s.call("POST", "/operator/confirm", { booking: id }, operator);
    seen = s.sent.length;
    s.at(start - DAY - 1);
    expect(await mails()).toEqual([]);
    s.at(start - DAY);
    expect(await mails()).toEqual(both("not paid yet"));
    expect(await mails()).toEqual([]);

    // Asked for shortly before: halfway to the start, and again once it waits for the money.
    const late = await request(start - DAY + HOUR);
    s.at(start - DAY + HOUR / 2 - 1);
    expect(await mails()).toEqual([]);
    s.at(start - DAY + HOUR / 2);
    expect(await mails()).toEqual(both("not confirmed it yet"));
    await s.call("POST", "/operator/confirm", { booking: late }, operator);
    seen = s.sent.length;
    s.at(start - DAY + (HOUR * 3) / 4);
    expect(await mails()).toEqual(both("not paid yet"));
    await s.call("POST", "/operator/paid", { booking: id }, operator);
    seen = s.sent.length;
    s.at(start);
    expect(await mails()).toEqual(["lead@example.test: still open at its start"]);
  });

  it("has no payment, no account for strangers and no large bodies", async () => {
    const s = setup();
    expect((await s.call("GET", "/account")).status).toBe(401);
    const lead = await s.signIn("lead@example.test");
    expect((await s.call("POST", "/payments", { booking: "x" }, lead)).status).toBe(409);
    const large = { email: "x".repeat(20_000) };
    expect((await s.call("POST", "/signin/code", large)).status).toBeGreaterThanOrEqual(400);
  });

  it("takes a large picture from the game server alone, and mails it raw with others", async () => {
    const s = setup();
    const operator = await s.signIn(OPERATOR);
    const allWeek = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
    const opening = { windows: allWeek, hosting: [], closed: [], capacity: 1 };
    await s.call("PUT", "/operator/opening", opening, operator);
    const lead = await s.signIn("lead@example.test");
    const start = Date.parse("2027-01-05T10:00:00Z");
    const asked = { kind: "trial", start: new Date(start).toISOString() };
    const { id } = (await s.call("POST", "/bookings", asked, lead)).body;
    const { link } = (await s.call("POST", "/operator/confirm", { booking: id }, operator)).body;
    s.at(start + HOUR / 2);

    // As large as they get: the marker of a scan, then nothing but its data.
    const filler = new Array<number>(MAX_PICTURE_BYTES - 2000).fill(7);
    const large = jpeg([], [...frame(1280, 720), ...segment(0xda, [1, 1, 0]), ...filler]);
    const path = `/session/${new URL(link).searchParams.get("code")}/pictures`;
    const picture = (n: number) => ({
      id: String(n).repeat(32),
      score: 50 + n,
      jpeg: Buffer.from(large).toString("base64"),
    });
    expect((await s.call("POST", path, picture(1), lead)).status).toBe(404);
    for (const n of [1, 2]) {
      expect((await s.call("POST", path, picture(n), undefined, "server key")).status).toBe(204);
    }
    expect(s.pictures.files.size).toBe(2);
    // Another call may not be as large, key or not.
    const padded = { on: false, more: "x".repeat(20_000) };
    expect((await s.call("PUT", path, padded, undefined, "server key")).status).toBe(400);

    const settings = {
      ...{ name: "Erika Muster", street: "Weg 2", zip: "00000", city: "Musterstadt" },
      ...{ country: "DE", email: "billing@example.test", taxNumber: "000/000/00000", vatId: "" },
      ...{ iban: "DE02120300000000202051", bic: "", accountHolder: "", paymentDays: 14 },
      ...{ replyTo: "reply@example.test", smallBusiness: true },
    };
    await s.call("PUT", "/operator/settings", settings, operator);
    const chosen = { booking: id, pictures: [1, 2].map((n) => String(n).repeat(32)) };
    const words = { subject: "Thank you", body: "Hello" };
    const sent = await s.call("POST", "/operator/thanks", { ...chosen, ...words }, operator);
    expect(sent.status).toBe(200);
    const { to, body } = s.sent.at(-1)!;
    expect(to).toBe("lead@example.test");
    const raw = Buffer.from(body.Content.Raw.Data, "base64").toString();
    expect(raw.match(/filename="wickwardens-\d\.jpg"/g)).toHaveLength(2);
    expect(raw).toContain("Reply-To: reply@example.test");
    const parts = raw.split("Content-Type: image/jpeg").slice(1);
    for (const part of parts) {
      const data = part.split("\r\n\r\n")[1]!.split("\r\n--")[0]!;
      expect(Buffer.from(data, "base64").equals(Buffer.from(large))).toBe(true);
    }
  });

  it("writes nothing when nothing changed", async () => {
    const s = setup();
    await s.call("GET", "/link/ABCDEFGH");
    await s.tick();
    const before = s.table.writes;
    await s.call("GET", "/link/ABCDEFGH");
    await s.tick();
    expect(s.table.writes).toBe(before);
  });
});

describe("the table", () => {
  const opening = (capacity: number) => ({ windows: [], hosting: [], closed: [], capacity });

  it("runs again on what another wrote meanwhile", async () => {
    const table = fakeTable();
    const first = new DynamoDatabase(table);
    const second = new DynamoDatabase(table);
    await Promise.all([
      first.atomically((tx) => tx.doom("one", 1)),
      second.atomically((tx) => tx.doom("two", 2)),
    ]);
    const kept = await first.atomically((tx) => tx.doomed());
    expect(kept.map(([target]) => target).sort()).toEqual(["one", "two"]);
  });

  it("refuses loudly to grow past an item", async () => {
    const table = fakeTable();
    const database = new DynamoDatabase(table);
    await database.atomically((tx) => tx.putOpening(opening(2)));
    let noise = "";
    for (let i = 0; noise.length < 2 * MAX_STATE_BYTES; i++) noise += Math.sin(i).toString(36);
    await expect(database.atomically((tx) => tx.doom(noise, 0))).rejects.toMatchObject({
      reason: "store-full",
    });
    expect(table.writes).toBe(1);
  });
});

describe("a subject", () => {
  it("is encoded and cannot bring a header", () => {
    const made = headerText("Rechnung über\r\nBcc: x@example.test ".repeat(4));
    for (const line of made.split("\r\n ")) {
      expect(line).toMatch(/^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
      expect(line.length).toBeLessThanOrEqual(75);
    }
  });
});

describe("a mail that SES has not taken", () => {
  const sender = (answer: () => Promise<Response>) =>
    sesSender({
      ...{ region: "eu-central-1", from: "invite@example.test", configurationSet: "set" },
      credentials: () => ({ accessKeyId: "id", secretAccessKey: "secret", sessionToken: "token" }),
      fetch: answer,
    }).send("lead@example.test", { subject: "a", text: "b" });

  it("names its sender and its Message-ID, whether it has a head of its own or not", async () => {
    const bodies: Record<string, unknown>[] = [];
    const ses = (answer: string) =>
      sesSender({
        ...{ region: "eu-central-1", from: "W <invite@example.test>", configurationSet: "set" },
        credentials: () => ({ accessKeyId: "a", secretAccessKey: "b", sessionToken: "c" }),
        fetch: async (_url, init) => {
          bodies.push(JSON.parse(init!.body as string));
          return new Response(answer);
        },
      });
    const plain = { subject: "S", text: "T" };
    const from = "W <info@example.test>";
    const good = ses('{"MessageId":"0107-1"}');
    expect(await good.send("a@example.test", plain)).toBe("<0107-1@eu-central-1.amazonses.com>");
    await good.send("a@example.test", { ...plain, from, headers: { "In-Reply-To": "<x@y>" } });
    // It is out all the same.
    expect(await ses("no JSON").send("a@example.test", { ...plain, from })).toBeUndefined();
    expect(bodies.map((b) => b.FromEmailAddress)).toEqual(["W <invite@example.test>", from, from]);
    const { Raw } = bodies[1]!.Content as { Raw: { Data: string } };
    const raw = Buffer.from(Raw.Data, "base64").toString();
    expect(raw).toContain(`From: ${from}\r\n`);
    expect(raw).toContain("\r\nIn-Reply-To: <x@y>\r\n");
  });

  it("is told from one of which nothing is known", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const refused = sender(async () => new Response("{}", { status: 400 }));
    await expect(refused).rejects.toBeInstanceOf(MailRefused);
    const silent = sender(() => Promise.reject(new DOMException("late", "TimeoutError")));
    await expect(silent).rejects.not.toBeInstanceOf(MailRefused);
    vi.restoreAllMocks();
  });
});

describe("the timer and Stripe", () => {
  it("asks Stripe after everything else", async () => {
    const order: string[] = [];
    const database = new MemoryDatabase();
    const mails = new MemoryMails();
    vi.spyOn(mails, "list").mockImplementation(async (folder) => {
      order.push(folder);
      return [];
    });
    vi.spyOn(Payments.prototype, "tick").mockImplementation(async () => {
      order.push("stripe");
      throw new Error("no answer");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = createFunction({
      // Half past: in the first minutes of an hour the mail store is also tidied, and listed again.
      now: () => Date.UTC(2027, 0, 4, 9, 30),
      ...{ database, received: mails, stripe: { mode: "test", keys: async () => FAKE_KEYS } },
      ...{ mail: { send: async () => {} }, key: "k", operators: [], site: "https://x.test/" },
      wake: async () => {},
    });
    await handler({ source: "aws.events" });
    expect(order).toEqual(["inbox/", "contact/", "stripe"]);
    vi.restoreAllMocks();
  });
});

describe("the keys of Stripe", () => {
  const FOUND = {
    "/crawl-stripe/test-key": "rk_test_a",
    "/crawl-stripe/test-webhook": "whsec_b,whsec_a",
  };

  it("are read when they are needed and kept for a while", async () => {
    let time = 0;
    let reads = 0;
    const keys = stripeKeys(
      async () => {
        reads++;
        return FOUND;
      },
      "test",
      () => time,
    );
    expect(reads).toBe(0);
    expect(await keys()).toEqual({ key: "rk_test_a", webhooks: ["whsec_b", "whsec_a"] });
    // A signature that does not fit has them read again, at most once a minute.
    await keys(true);
    expect(reads).toBe(1);
    time += 61_000;
    await keys();
    expect(reads).toBe(1);
    await keys(true);
    expect(reads).toBe(2);
    time += 5 * 60_000;
    await keys();
    expect(reads).toBe(3);
  });

  it("are tried again after a failure, and one that is missing is one", async () => {
    let found: Record<string, string> = { "/crawl-stripe/test-key": "rk_test_a" };
    const keys = stripeKeys(async () => found, "test");
    await expect(keys()).rejects.toThrow("missing");
    found = FOUND;
    expect((await keys()).key).toBe("rk_test_a");
  });

  it("are others in each mode", async () => {
    const asked: string[][] = [];
    const keys = (mode: "test" | "live") =>
      stripeKeys(async (names) => {
        asked.push(names);
        return Object.fromEntries(names.map((name) => [name, name]));
      }, mode)();
    expect((await keys("live")).key).toBe("/crawl-stripe/live-key");
    await keys("test");
    expect(asked).toEqual([
      ["/crawl-stripe/live-key", "/crawl-stripe/live-webhook"],
      ["/crawl-stripe/test-key", "/crawl-stripe/test-webhook"],
    ]);
  });
});

describe("the mode of Stripe", () => {
  it("is one of two words, and never test again once there is real money", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const database = new MemoryDatabase();
    expect(await modeFrom("test", database)).toBe("test");
    expect(await modeFrom("live", database)).toBe("live");
    for (const word of ["off", "Live", "yes", "live "]) {
      expect(await modeFrom(word, database)).toBeUndefined();
    }
    await database.atomically((tx) => {
      tx.enter("live", 0);
      tx.putRefund({ booking: "b", email: "", cents: 1, percent: 100, start: 0, since: 0 });
    });
    expect(await modeFrom("test", database)).toBeUndefined();
    expect(await modeFrom("live", database)).toBe("live");
    expect(said.mock.calls.at(-1)![0]).toContain("there is real money");
    vi.restoreAllMocks();
  });
});
