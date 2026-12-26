/** Connection tests: who can start the game server for one, and how often. */
import { describe, expect, it } from "vitest";
import { isTicket } from "../../game/src/checkTicket";
import { CHECKS_IN_ALL, CHECKS_PER_ACCOUNT } from "../src/limits";
import { at, DAY, HOUR, SERVER_KEY, testService } from "./helpers";

const service = testService();
const MINE = CHECKS_PER_ACCOUNT[0]!.max;
const ALL = CHECKS_IN_ALL[0]!.max;

/** A lead with a request that nobody has answered yet. */
async function lead(name: string, start = DAY): Promise<string> {
  const token = await service.signIn(`${name}@example.test`);
  const made = await service.ask("POST", "/bookings", { kind: "trial", start: at(start) }, token);
  expect(made.status).toBe(201);
  return token;
}
const state = (token?: string) => service.ask("GET", "/check", undefined, token);
const begin = (token?: string) => service.ask("POST", "/check", undefined, token);

describe("a connection test", () => {
  it("is for somebody signed in who has a session or a request", async () => {
    await service.open(5);
    expect((await state()).status).toBe(401);
    expect((await begin()).status).toBe(401);
    // The game server's key is for the game server's calls.
    const asGame = { "X-Server-Key": SERVER_KEY };
    expect((await service.ask("POST", "/check", undefined, undefined, asGame)).status).toBe(401);

    const token = await service.signIn("nobody@example.test");
    expect((await state(token)).body).toEqual({ left: MINE, why: "no-session" });
    expect(await begin(token)).toEqual({ status: 409, body: { error: "no-session" } });

    const asked = await lead("lead");
    expect((await state(asked)).body).toEqual({ left: MINE });
    const made = await begin(asked);
    expect(made.status).toBe(201);
    expect(made.body.left).toBe(MINE - 1);
    expect(isTicket(SERVER_KEY, "check", made.body.ticket, service.time)).toBe(true);
    // It names nobody, and is no way to the server's own words.
    expect(isTicket(SERVER_KEY, "rest", made.body.ticket, service.time)).toBe(false);
  });

  it("is over with the session, and with a request that is taken back", async () => {
    await service.open(5);
    const token = await lead("lead", 2 * HOUR);
    const { bookings } = (await service.ask("GET", "/account", undefined, token)).body;
    await service.ask("DELETE", `/bookings/${bookings[0].id}`, undefined, token);
    expect((await state(token)).body.why).toBe("no-session");
  });

  it("can be made a few times a day, by one lead and by all together", async () => {
    await service.open(20);
    const one = await lead("one", 3 * DAY);
    for (let i = 0; i < MINE; i++) expect((await begin(one)).status).toBe(201);
    expect(await begin(one)).toEqual({ status: 429, body: { error: "checks-used" } });
    const again = new Date(service.time + DAY).toISOString();
    expect((await state(one)).body).toEqual({ left: 0, why: "checks-used", again });

    const two = await lead("two", 3 * DAY);
    for (let i = MINE; i < ALL; i++) expect((await begin(two)).status).toBe(201);
    const three = await lead("three", 3 * DAY);
    expect((await begin(three)).status).toBe(429);
    expect((await state(three)).body).toMatchObject({ left: 0, why: "checks-used" });

    service.time += DAY;
    expect((await state(three)).body).toEqual({ left: MINE });
    expect((await begin(three)).status).toBe(201);
  });

  it("keeps nothing but when it was, under no address", async () => {
    await service.open(5);
    const token = await lead("lead");
    await begin(token);
    const counters = await service.database.atomically((tx) => tx.counter("connection tests"));
    expect(counters).toEqual({ times: [service.time], expires: service.time + DAY });
    expect((await service.ask("GET", "/account", undefined, token)).body).not.toHaveProperty(
      "checks",
    );
  });

  it("says whether the game server answers only to who holds a ticket", async () => {
    await service.open(5);
    const token = await lead("lead");
    const { ticket } = (await begin(token)).body;
    const up = (what: string, who?: string) => service.ask("GET", `/check/${what}`, undefined, who);
    // Here nobody can ask it, so it is taken to be running.
    expect(await up(ticket, token)).toEqual({ status: 200, body: { up: true } });
    expect((await up(ticket)).status).toBe(401);
    expect((await up("hello", token)).status).toBe(404);
    service.time += 11 * 60_000;
    expect((await up(ticket, token)).status).toBe(404);
  });
});
