/** Group sizes, upgrades and the host (D15). */
import { noCredits, type Credits } from "@couch-crawl/protocol";
import { describe, expect, it, vi } from "vitest";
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
    buy: (...products: string[]) =>
      Promise.all(products.map((product) => ask("POST", "/purchases", { product, count: 1 }))),
    play: (start: number, size = "small", host?: string) =>
      ask("POST", "/bookings", { kind: "play", start: at(start), size, host }),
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
  it("need a credit of their own size, which comes back on cancelling", async () => {
    await open();
    const a = await lead();
    await a.buy("small");
    expect(await a.play(DAY, "medium")).toEqual(refused("no-credit"));
    const booked = await a.play(DAY, "small");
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
    const { link } = (await a.play(DAY, "medium")).body;
    expect((await session(link)).body).toMatchObject({ kind: "play", size: "medium" });
  });
});

describe("upgrading", () => {
  it("pays the difference, keeps the link and returns the larger credit later", async () => {
    await open();
    const a = await lead();
    await a.buy("small");
    const booked = (await a.play(DAY)).body;
    const up = await a.ask("POST", "/upgrades", { booking: booked.id, size: "full" });
    expect(up.body).toMatchObject({ size: "full", link: booked.link });
    expect(await a.credits()).toEqual(credits());
    expect(service.mails.at(-1)!.mail.text).toContain("8 to 10 players");
    expect((await session(booked.link)).body.size).toBe("full");
    await a.ask("DELETE", `/bookings/${booked.id}`);
    expect(await a.credits()).toEqual(credits({ full: 1 }));
  });

  it("takes a spare credit of the larger size and gives the smaller one back", async () => {
    await open();
    const a = await lead();
    await a.buy("small", "medium");
    const booked = (await a.play(DAY)).body;
    await a.ask("POST", "/upgrades", { booking: booked.id, size: "medium" });
    expect(await a.credits()).toEqual(credits({ small: 1 }));
  });

  it("changes nothing when it is not paid, or would be charged unasked", async () => {
    await open();
    service.store = { buy: async () => true, upgrade: async () => false };
    const a = await lead();
    await a.buy("small");
    const { id } = (await a.play(DAY)).body;
    const up = (spare?: boolean) =>
      a.ask("POST", "/upgrades", { booking: id, size: "full", spare });
    expect(await up()).toEqual({ status: 402, body: { error: "not-paid" } });
    expect(await up(true)).toEqual(refused("changed"));
    expect((await a.ask("GET", "/account")).body.bookings[0].size).toBe("small");
    expect((await a.ask("DELETE", `/bookings/${id}`)).status).toBe(200);
    expect(await a.credits()).toEqual(credits({ small: 1 }));
  });

  it("is paid once, and nothing is cancelled while the payment runs", async () => {
    await open();
    let paid = 0;
    let finish: (done: boolean) => void = () => {};
    service.store = {
      buy: async () => true,
      upgrade: () => (paid++, new Promise((resolve) => (finish = resolve))),
    };
    const a = await lead();
    await a.buy("small");
    const { id } = (await a.play(DAY)).body;
    const up = () => a.ask("POST", "/upgrades", { booking: id, size: "full" });
    const first = up();
    await vi.waitFor(() => expect(paid).toBe(1));
    expect(await up()).toEqual(refused("changed"));
    expect(await a.ask("DELETE", `/bookings/${id}`)).toEqual(refused("changed"));
    finish(true);
    expect((await first).body.size).toBe("full");
    expect(paid).toBe(1);
    expect((await a.ask("DELETE", `/bookings/${id}`)).status).toBe(200);
    expect(await a.credits()).toEqual(credits({ full: 1 }));
  });

  it("is only upwards, before the start and of an own booking", async () => {
    await open();
    const a = await lead();
    const other = await lead("other@example.test");
    await a.buy("medium");
    const { id } = (await a.play(DAY, "medium")).body;
    const up = (as: typeof a, size: string) => as.ask("POST", "/upgrades", { booking: id, size });
    expect(await up(a, "small")).toEqual(refused("not-larger"));
    expect(await up(a, "medium")).toEqual(refused("not-larger"));
    expect((await up(a, "huge")).status).toBe(400);
    expect((await up(other, "full")).status).toBe(404);
    service.time = Date.parse(at(DAY));
    expect(await up(a, "full")).toEqual(refused("started"));
    expect(await a.credits()).toEqual(credits());
  });
});

describe("a host", () => {
  it("is paid with a credit of its own and returned with the booking", async () => {
    await open();
    const a = await lead();
    await a.buy("small");
    expect(await a.play(DAY + 10 * HOUR, "small", "kickoff")).toEqual(refused("no-credit"));
    await a.buy("host-kickoff");
    const booked = await a.play(DAY + 10 * HOUR, "small", "kickoff");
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
