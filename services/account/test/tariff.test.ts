/** Group sizes and the host (D15). */
import { noCredits, SIZE_TARIFFS, type Credits } from "@couch-crawl/protocol";
import { inflateSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { at, DAY, HOUR, SERVER_KEY, testService } from "./helpers";

const service = testService();
const EMAIL = "lead@example.test";
const credits = (some: Partial<Credits> = {}): Credits => ({ ...noCredits(), ...some });
const refused = (error: string) => ({ status: 409, body: { error } });

async function lead(email = EMAIL) {
  const token = await service.signIn(email);
  const ask = (method: string, path: string, body?: unknown) =>
    service.ask(method, path, body, token);
  return {
    ask,
    buy: async (...products: string[]) => {
      for (const product of products) await service.grant(email, product);
    },
    /** A request. */
    play: (start: number, size = "small", host?: string) =>
      ask("POST", "/bookings", { kind: "play", start: at(start), size, host }),
    confirmed: (start: number, size = "small", host?: string) =>
      service.confirmed(token, { kind: "play", start: at(start), size, host }),
    credits: async () => (await ask("GET", "/account")).body.credits as Credits,
    starts: async (query: string) => {
      const range = `from=${at(DAY)}&to=${at(DAY + 10 * HOUR)}`;
      return (await ask("GET", `/starts?kind=play&${range}&${query}`)).body.starts as string[];
    },
  };
}

const session = (link: string) => {
  const code = new URL(link).searchParams.get("code");
  return service.ask("GET", `/session/${code}`, undefined, undefined, {
    "X-Server-Key": SERVER_KEY,
  });
};

/** Open around the clock; hosted only on Tuesdays from 10:00 to 16:00 (DAY is a Tuesday). */
async function open(capacity = 3) {
  const operator = await service.open(capacity);
  const windows = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
  const hosting = [{ day: 2, from: 10 * 60, to: 16 * 60 }];
  const opening = { windows, hosting, closed: [], capacity };
  await service.ask("PUT", "/operator/opening", opening, operator);
  return operator;
}

describe("group sizes", () => {
  it("are paid by a credit of their own size, which comes back on cancelling", async () => {
    await open();
    const a = await lead();
    await a.buy("small");
    const medium = await a.confirmed(3 * DAY, "medium");
    expect(medium.body).toMatchObject({ state: "awaiting-payment", due: 149 });
    expect(await a.credits()).toEqual(credits({ small: 1 }));
    await a.ask("DELETE", `/bookings/${medium.body.id}`);
    const booked = await a.confirmed(3 * DAY, "small");
    expect(booked.body).toMatchObject({ size: "small" });
    expect(await a.credits()).toEqual(credits());
    await a.ask("DELETE", `/bookings/${booked.body.id}`);
    expect(await a.credits()).toEqual(credits({ small: 1 }));
  });

  it("belong to play only, which cannot be without one", async () => {
    await open();
    const a = await lead();
    await a.buy("small");
    const bad = [
      { kind: "play" },
      { kind: "play", size: "huge" },
      { kind: "play", size: "small", host: "all-night" },
      { kind: "trial", size: "small" },
      { kind: "trial", host: "kickoff" },
    ];
    for (const body of bad) {
      expect((await a.ask("POST", "/bookings", { start: at(DAY), ...body })).status).toBe(400);
    }
  });

  it("are told to the game server with the booking", async () => {
    await open();
    const a = await lead();
    await a.buy("medium");
    const { link } = (await a.confirmed(DAY, "medium")).body;
    expect((await session(link)).body).toMatchObject({ kind: "play", size: "medium" });
  });
});

describe("the price", () => {
  const pdfText = (pdf: string): string => {
    const bytes = Buffer.from(pdf, "base64");
    const start = bytes.indexOf("stream\n", bytes.indexOf("/Type /EmbeddedFile")) + 7;
    return inflateSync(bytes.subarray(start, bytes.indexOf("\nendstream", start))).toString();
  };
  const today = SIZE_TARIFFS.small.price;
  afterEach(() => void (SIZE_TARIFFS.small.price = today));

  it("is 99, 149 and 199 EUR by size, and 50 and 150 for a host", async () => {
    await open();
    const a = await lead();
    const due = async (start: number, size: string, host?: string) => {
      const { body } = await a.confirmed(DAY + start * HOUR, size, host);
      await a.ask("DELETE", `/bookings/${body.id}`);
      return body.due;
    };
    expect(await due(0, "small")).toBe(99);
    expect(await due(0, "medium")).toBe(149);
    expect(await due(0, "full")).toBe(199);
    expect(await due(10, "small", "kickoff")).toBe(149);
    expect(await due(10, "small", "session")).toBe(249);
  });

  it("stays what it was when the session was asked for", async () => {
    await open();
    const a = await lead();
    const { id } = (await a.play(DAY)).body;
    const other = (await a.confirmed(2 * DAY)).body;
    SIZE_TARIFFS.small.price = 500;
    const confirm = () => service.asOperator("POST", "/operator/confirm", { booking: id });
    // Requested before the change, and confirmed after it.
    expect((await confirm()).body.due).toBe(99);
    expect(service.mails.at(-1)!.mail.text).toContain("To pay: 99.00 EUR");
    // Confirmed before the change.
    const listed = (await a.ask("GET", "/account")).body.bookings;
    expect(listed.map((b: { due: number }) => b.due)).toEqual([99, 99]);
    // Also with a new time, on the invoice, and paid by credit.
    await a.ask("PUT", `/bookings/${id}`, { start: at(3 * DAY) });
    expect((await confirm()).body.due).toBe(99);
    const invoice = { booking: id, preview: true };
    const { pdf } = (await service.asOperator("POST", "/operator/invoices", invoice)).body;
    expect(pdfText(pdf)).toContain(">99.00<");
    expect(pdfText(pdf)).not.toContain("500.00");
    await service.asOperator("POST", "/operator/paid", { booking: other.id });
    const paid = { booking: other.id, preview: true };
    const settled = (await service.asOperator("POST", "/operator/invoices", paid)).body;
    expect(pdfText(settled.pdf)).toContain("<ram:TotalPrepaidAmount>99.00<");
    // A new request has the new price.
    expect((await a.confirmed(5 * DAY)).body.due).toBe(500);
  });

  it("must be the one the page showed", async () => {
    await open();
    const a = await lead();
    const ask = (more: object) =>
      a.ask("POST", "/bookings", { kind: "play", start: at(DAY), size: "small", ...more });
    for (const prices of [undefined, null, "99", {}, { small: 90 }, { medium: 149 }]) {
      expect(await ask({ prices })).toEqual(refused("old-page"));
    }
    expect(await ask({ prices: { small: 99 }, host: "session" })).toEqual(refused("old-page"));
    expect((await a.ask("GET", "/account")).body.bookings).toEqual([]);
    const before = service.mails.length;
    const made = await ask({ prices: { small: 99 } });
    expect(made.body).toMatchObject({ state: "requested", due: 99, unpaid: ["small"] });
    expect(service.mails[before]!.mail.text).toContain("Price: 99.00 EUR");
    // A page from before asks for a trial without any price, and gets a trial.
    const trial = await a.ask("POST", "/bookings", { kind: "trial", start: at(2 * DAY) });
    expect(trial.body).toMatchObject({ kind: "trial", state: "requested" });
    expect(trial.body).not.toHaveProperty("due");
  });

  it("is the first one for bookings from before prices were kept", async () => {
    await open();
    const a = await lead();
    const ids: string[] = [];
    for (const [day, size] of [
      [1, "small"],
      [2, "medium"],
      [3, "full"],
    ] as const) {
      ids.push((await a.play(day * DAY, size)).body.id);
    }
    await service.database.atomically((tx) => {
      for (const { prices, ...old } of tx.bookings()) {
        expect(prices).toBeDefined();
        tx.putBooking(old);
      }
    });
    const due = [];
    for (const booking of ids) {
      due.push((await service.asOperator("POST", "/operator/confirm", { booking })).body.due);
    }
    expect(due).toEqual([90, 120, 150]);
  });
});

describe("a host", () => {
  it("is paid with a credit of its own and returned with the booking", async () => {
    await open();
    const a = await lead();
    await a.buy("small");
    const part = await a.confirmed(8 * DAY + 10 * HOUR, "small", "kickoff");
    expect(part.body).toMatchObject({ state: "awaiting-payment", due: 50 });
    await a.ask("DELETE", `/bookings/${part.body.id}`);
    expect(await a.credits()).toEqual(credits({ small: 1 }));
    await a.buy("host-kickoff");
    const booked = await a.confirmed(8 * DAY + 10 * HOUR, "small", "kickoff");
    expect(booked.body).toMatchObject({ host: "kickoff" });
    expect(service.mails.at(-1)!.mail.text).toContain("host for the kick-off");
    expect(await a.credits()).toEqual(credits());
    await a.ask("DELETE", `/bookings/${booked.body.id}`);
    expect(await a.credits()).toEqual(credits({ small: 1, "host-kickoff": 1 }));
  });

  it("is free only in hosting times: 20 minutes for a kick-off, else all 4 hours", async () => {
    await open();
    const a = await lead();
    // The range asked for ends at 10:00, where the hosting window begins.
    expect(await a.starts("host=kickoff")).toEqual([at(DAY + 10 * HOUR)]);
    const from = `from=${at(DAY)}&to=${at(DAY + 23 * HOUR)}`;
    const listed = async (host: string) =>
      (await a.ask("GET", `/starts?kind=play&${from}&host=${host}`)).body.starts as string[];
    const kickoff = await listed("kickoff");
    expect([kickoff[0], kickoff.at(-1)]).toEqual([at(DAY + 10 * HOUR), at(DAY + 15.5 * HOUR)]);
    const whole = await listed("session");
    expect([whole[0], whole.at(-1)]).toEqual([at(DAY + 10 * HOUR), at(DAY + 12 * HOUR)]);
    expect(await a.starts("")).toContain(at(DAY));
    await a.buy("small", "host-session", "host-kickoff");
    expect(await a.play(DAY + 9.75 * HOUR, "small", "kickoff")).toEqual(refused("no-host"));
    expect(await a.play(DAY + 12.25 * HOUR, "small", "session")).toEqual(refused("no-host"));
    expect((await a.play(DAY + 12 * HOUR, "small", "session")).status).toBe(201);
  });

  it("is one person, whatever the capacity", async () => {
    await open();
    const a = await lead();
    await a.buy("small", "host-session", "host-kickoff");
    await a.buy("small");
    expect((await a.play(DAY + 10 * HOUR, "small", "session")).status).toBe(201);
    expect(await a.play(DAY + 11 * HOUR, "small", "kickoff")).toEqual(refused("no-host"));
    expect((await a.play(DAY + 11 * HOUR)).status).toBe(201);
  });

  it("is free again after a cancellation, and not booked twice by the operator", async () => {
    const operator = await open();
    const a = await lead();
    await a.buy("small", "host-kickoff");
    await a.buy("small", "host-kickoff");
    const first = (await a.play(DAY + 10 * HOUR, "small", "kickoff")).body;
    const second = (await a.play(DAY + 12 * HOUR, "small", "kickoff")).body;
    const path = `/operator/bookings/${second.id}`;
    const onTop = { start: at(DAY + 10.25 * HOUR) };
    expect(await service.ask("PUT", path, onTop, operator)).toEqual(refused("no-host"));
    await a.ask("DELETE", `/bookings/${first.id}`);
    expect((await service.ask("PUT", path, onTop, operator)).status).toBe(200);
  });

  it("keeps to hosting times when the lead moves, not when the operator does", async () => {
    const operator = await open();
    const a = await lead();
    await a.buy("small", "host-kickoff");
    const { id } = (await a.play(DAY + 10 * HOUR, "small", "kickoff")).body;
    const night = at(DAY + 20 * HOUR);
    expect(await a.ask("PUT", `/bookings/${id}`, { start: night })).toEqual(refused("no-host"));
    // The starts for moving are the hosted ones, whatever is asked.
    expect(await a.starts(`booking=${id}`)).not.toContain(at(DAY));
    expect(await a.starts(`booking=${id}`)).toContain(at(DAY + 10 * HOUR));
    const moved = await service.ask("PUT", `/operator/bookings/${id}`, { start: night }, operator);
    expect(moved.body).toMatchObject({ host: "kickoff", start: night });
  });
});
