/** Request, confirmation and payment (D19). */
import { noCredits } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { at, DAY, HOUR, OPERATOR, SERVER_KEY, testService, type Reply } from "./helpers";

const EMAIL = "lead@example.test";
const refused = (error: string) => ({ status: 409, body: { error } });

function scenario(service: ReturnType<typeof testService>) {
  return async function lead(email = EMAIL) {
    const token = await service.signIn(email);
    const ask = (method: string, path: string, body?: unknown): Promise<Reply> =>
      service.ask(method, path, body, token);
    return {
      token,
      ask,
      play: (start: number, size = "small") =>
        ask("POST", "/bookings", { kind: "play", start: at(start), size }),
      trial: (start: number) => ask("POST", "/bookings", { kind: "trial", start: at(start) }),
      account: async () => (await ask("GET", "/account")).body,
    };
  };
}

const answer = (service: ReturnType<typeof testService>, what: string, booking: string) =>
  service.asOperator("POST", `/operator/${what}`, { booking });

const session = (service: ReturnType<typeof testService>, code: string) =>
  service.ask("GET", `/session/${code}`, undefined, undefined, { "X-Server-Key": SERVER_KEY });

/** The link's code, which the lead must not see before there is a link. */
const storedCode = (service: ReturnType<typeof testService>): string =>
  /"code":"([A-Z0-9]{8})"/.exec(service.database.dump())![1]!;

describe("where there is no store (a public server)", () => {
  const service = testService({ shop: false });
  const lead = scenario(service);

  it("gives no link before confirmation and payment", async () => {
    await service.open();
    const a = await lead();
    const before = service.mails.length;
    const made = await a.play(DAY);
    expect(made.body).toMatchObject({ state: "requested" });
    expect(made.body).not.toHaveProperty("link");
    expect(service.mails.slice(before).map((m) => m.address)).toEqual([EMAIL, OPERATOR]);
    expect((await a.account()).payOnline).toBe(false);
    const code = storedCode(service);
    expect((await session(service, code)).status).toBe(404);
    expect((await service.ask("GET", `/link/${code}`)).status).toBe(404);

    const confirmed = await answer(service, "confirm", made.body.id);
    expect(confirmed.body).toMatchObject({ state: "awaiting-payment", due: 99 });
    expect(confirmed.body).not.toHaveProperty("link");
    expect(service.mails.at(-1)!.mail.text).toContain("We send you the payment details separately");
    // The details come in another mail, so nothing here describes them.
    expect(service.mails.at(-1)!.mail.text).not.toContain("as described above");
    expect(service.mails.at(-1)!.mail.text).toContain(`account.html?session=${made.body.id}`);
    expect(service.mails.at(-1)!.mail.text).toContain(
      "The controls open 10 minutes before the start, once the session is paid.",
    );
    expect(service.mails.at(-1)!.mail.text).toContain("Please pay before the start time.");
    expect(service.mails.at(-1)!.mail.text).not.toContain(code);
    expect((await session(service, code)).status).toBe(404);
    expect(await a.ask("POST", "/payments", { booking: made.body.id })).toEqual(refused("no-shop"));
    expect(await answer(service, "confirm", made.body.id)).toEqual(refused("changed"));

    const paid = await answer(service, "paid", made.body.id);
    expect(paid.body).toMatchObject({ state: "booked" });
    expect(service.mails.at(-1)).toMatchObject({ address: EMAIL });
    expect(service.mails.at(-1)!.mail.text).toContain(paid.body.link);
    expect((await session(service, code)).status).toBe(200);
    expect(await answer(service, "paid", made.body.id)).toEqual(refused("changed"));
  });

  it("books a confirmed trial without payment, and frees a declined one", async () => {
    await service.open();
    const a = await lead();
    const first = (await a.trial(DAY)).body;
    expect((await answer(service, "decline", first.id)).body.state).toBe("declined");
    expect(service.mails.at(-1)!.mail.subject).toContain("declined");
    const second = (await a.trial(DAY)).body;
    expect((await answer(service, "confirm", second.id)).body.state).toBe("booked");
  });

  it("lets what is not confirmed or paid lapse at its start and frees the slot", async () => {
    await service.open();
    const a = await lead();
    const b = await lead("other@example.test");
    await service.grant(EMAIL, "small");
    const unpaid = (
      await a.ask("POST", "/bookings", { kind: "play", start: at(DAY), size: "medium" })
    ).body;
    expect(await b.play(DAY)).toEqual(refused("full"));
    await answer(service, "confirm", unpaid.id);
    const later = (await a.play(2 * DAY, "small")).body;
    service.time = Date.parse(at(DAY));
    expect(await answer(service, "paid", unpaid.id)).toEqual(refused("cancelled"));
    expect((await a.account()).bookings.map((x: { state: string }) => x.state)).toEqual([
      "lapsed",
      "requested",
    ]);
    service.time = Date.parse(at(2 * DAY));
    expect(await answer(service, "confirm", later.id)).toEqual(refused("cancelled"));
    // A credit is taken only at confirmation: here it was never spent.
    expect((await a.account()).credits).toEqual({ ...noCredits(), small: 1 });
    expect((await b.play(3 * DAY)).status).toBe(201);
  });

  it("returns what part of a lapsed request was paid by credit", async () => {
    await service.open();
    const a = await lead();
    await service.grant(EMAIL, "small");
    const asked = { kind: "play", start: at(DAY), size: "small", host: "kickoff" };
    const made = (await a.ask("POST", "/bookings", asked)).body;
    expect((await answer(service, "confirm", made.id)).body.due).toBe(50);
    expect((await a.account()).credits.small).toBe(0);
    service.time = Date.parse(at(DAY));
    expect((await a.account()).credits.small).toBe(1);
  });

  it("pays the next request with the credit of a cancelled paid booking", async () => {
    await service.open();
    const a = await lead();
    const first = (await a.play(3 * DAY)).body;
    await answer(service, "confirm", first.id);
    await answer(service, "paid", first.id);
    await a.ask("DELETE", `/bookings/${first.id}`);
    expect((await a.account()).credits.small).toBe(1);
    const next = (await a.play(2 * DAY)).body;
    expect((await answer(service, "confirm", next.id)).body.state).toBe("booked");
    expect((await a.account()).credits.small).toBe(0);
  });

  it("limits open requests and the requests of a day", async () => {
    await service.open(20);
    const a = await lead();
    const made: string[] = [];
    for (let i = 1; i <= 3; i++) made.push((await a.play(i * DAY)).body.id);
    expect(await a.play(4 * DAY)).toEqual(refused("too-many-requests"));
    // Any of them may be cancelled at any time, which makes room.
    for (const id of made) await a.ask("DELETE", `/bookings/${id}`);
    for (let i = 0; i < 7; i++) {
      const { body } = await a.play(DAY);
      await a.ask("DELETE", `/bookings/${body.id}`);
    }
    expect(await a.play(DAY)).toEqual({ status: 429, body: { error: "too-many" } });
    service.time += 24 * HOUR;
    expect((await a.play(3 * DAY)).status).toBe(201);
  });
});

describe("the times in the mails", () => {
  const service = testService({ shop: false });
  const lead = scenario(service);
  const last = (address: string): string =>
    service.mails.filter((m) => m.address === address).at(-1)!.mail.text;

  it("are in the lead's time zone, as the account page last said it", async () => {
    await service.open();
    const a = await lead();
    await a.ask("GET", "/account?zone=Europe%2FBerlin");
    const { body } = await a.play(DAY + 9 * HOUR);
    const berlin = "Start: Tue, 5 January 2027, 10:00 CET (Europe/Berlin)";
    expect(last(EMAIL)).toContain(berlin);
    // Nothing is known of the operator's own.
    expect(last(OPERATOR)).toContain(berlin);

    await service.asOperator("GET", "/account?zone=America%2FNew_York");
    // Not a time zone: the last good one stays.
    await a.ask("GET", "/account?zone=Mars%2FBase");
    await a.ask("PUT", `/bookings/${body.id}`, { start: at(DAY + 10 * HOUR) });
    expect(last(OPERATOR)).toContain("05:00 GMT-5 (America/New_York)");
    await answer(service, "confirm", body.id);
    expect(last(EMAIL)).toContain("11:00 CET (Europe/Berlin)");
  });
});

describe("where there is a store (one computer)", () => {
  const service = testService();
  const lead = scenario(service);

  it("lets the lead pay a confirmed request, once", async () => {
    await service.open();
    const a = await lead();
    const { id } = (await a.play(DAY)).body;
    expect(await a.ask("POST", "/payments", { booking: id })).toEqual(refused("changed"));
    await answer(service, "confirm", id);
    expect((await a.account()).payOnline).toBe(true);
    const other = await lead("other@example.test");
    expect((await other.ask("POST", "/payments", { booking: id })).status).toBe(404);
    service.store = { pay: async () => false };
    expect((await a.ask("POST", "/payments", { booking: id })).status).toBe(402);
    service.store = { pay: async () => true };
    expect((await a.ask("POST", "/payments", { booking: id })).body.state).toBe("booked");
    expect(await a.ask("POST", "/payments", { booking: id })).toEqual(refused("changed"));
  });
});
