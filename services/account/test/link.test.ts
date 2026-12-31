import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
/** What a booked link opens: for the game server, the team lead's controls and the mails. */
import { describe, expect, it } from "vitest";
import { accountBookings } from "../../game/src/bookings";
import { at, DAY, HOUR, SERVER_KEY, testService } from "./helpers";

const service = testService();
const MINUTE = 60_000;
const EMAIL = "lead@example.test";
const asGame = { "X-Server-Key": SERVER_KEY };

async function booked(kind: "trial" | "play" = "trial") {
  await service.open();
  const token = await service.signIn(EMAIL);
  if (kind === "play") await service.grant(EMAIL, "full");
  const size = kind === "play" ? "full" : undefined;
  const { body } = await service.confirmed(token, { kind, start: at(DAY), size });
  const code = new URL(body.link as string).searchParams.get("code")!;
  const own = async () => (await service.ask("GET", "/account", undefined, token)).body;
  const session = () => service.ask("GET", `/session/${code}`, undefined, undefined, asGame);
  return { token, code, id: body.id as string, made: body, own, session };
}

describe("the link of a booking", () => {
  it("tells the game server the plan, the times and the key of the controls", async () => {
    const { session, own } = await booked("play");
    service.time = Date.parse(at(DAY)) - HOUR;
    const before = (await session()).body;
    expect(before).toMatchObject({ kind: "play", startsIn: HOUR, endsIn: 5 * HOUR });
    expect(before).toMatchObject({ start: at(DAY), opensIn: 50 * MINUTE });
    expect(Date.parse(before.opens)).toBe(Date.parse(at(DAY)) - 10 * MINUTE);
    expect((await own()).bookings[0]).not.toHaveProperty("adminKey");

    // Open for joining: the controls too, and it says that the booked time has not begun.
    service.time = Date.parse(at(DAY)) - 10 * MINUTE;
    const early = (await session()).body;
    expect(early).toMatchObject({ opensIn: 0, startsIn: 10 * MINUTE });
    expect(early.endsIn).toBe(4 * HOUR + 10 * MINUTE);
    expect((await own()).bookings[0]).toMatchObject({ adminKey: early.adminKey, early: true });

    service.time = Date.parse(at(DAY)) + HOUR;
    const running = (await session()).body;
    expect(running).toMatchObject({ startsIn: 0, endsIn: 3 * HOUR });
    expect(running.adminKey).toBe(before.adminKey);
    expect((await own()).bookings[0].adminKey).toBe(running.adminKey);
    expect((await own()).bookings[0]).not.toHaveProperty("early");

    service.time = Date.parse(at(DAY)) + 4 * HOUR;
    expect((await session()).status).toBe(404);
    expect((await own()).bookings[0]).not.toHaveProperty("adminKey");
  });

  it("has a key for the host, where one is booked, and shows it to the operator only", async () => {
    await service.open();
    const token = await service.signIn(EMAIL);
    await service.grant(EMAIL, "full");
    await service.grant(EMAIL, "host-kickoff");
    const wish = { kind: "play", size: "full", start: at(2 * DAY), host: "kickoff" };
    const { body } = await service.confirmed(token, wish);
    const link = body.link as string;
    const code = new URL(link).searchParams.get("code")!;
    const answer = await service.ask("GET", `/session/${code}`, undefined, undefined, asGame);
    const { hostKey, adminKey } = answer.body;
    expect(hostKey).toMatch(/^[0-9a-f]{32}$/);
    expect(hostKey).not.toBe(adminKey);

    expect(body).not.toHaveProperty("hostLink");
    const own = await service.ask("GET", "/account", undefined, token);
    expect(JSON.stringify(own.body)).not.toContain(hostKey);
    const operator = service.operator;
    const { bookings } = (await service.ask("GET", "/operator/bookings", undefined, operator)).body;
    const listed = bookings.find((b: { id: string }) => b.id === body.id);
    expect(listed.hostLink).toBe(`${link}#host=${hostKey}`);

    const without = await (await booked()).session();
    expect(without.body).not.toHaveProperty("hostKey");
  });

  it("tells nobody else, and nothing about a cancelled booking", async () => {
    const { code, id, token, session, made } = await booked();
    expect(made).not.toHaveProperty("adminKey");
    for (const headers of [{}, { "X-Server-Key": "wrong" }] as Record<string, string>[]) {
      const reply = await service.ask("GET", `/session/${code}`, undefined, token, headers);
      expect(reply.status).toBe(404);
    }
    await service.ask("DELETE", `/bookings/${id}`, undefined, token);
    expect((await session()).status).toBe(404);
    expect(await service.ask("GET", `/link/${code}`)).toEqual({
      status: 404,
      body: { error: "link-cancelled" },
    });
  });

  it.each(["trial", "play"] as const)("opens 10 minutes before a %s starts", async (kind) => {
    const { code } = await booked(kind);
    const link = async () => (await service.ask("GET", `/link/${code}`)).body;
    service.time = Date.parse(at(DAY)) - 10 * MINUTE - 1;
    const opens = new Date(Date.parse(at(DAY)) - 10 * MINUTE).toISOString();
    expect(await link()).toMatchObject({ opens, start: at(DAY), open: false });
    service.time++;
    expect(await link()).toMatchObject({ opens, start: at(DAY), open: true });
  });

  it("can still be cancelled and moved by the lead while the first join", async () => {
    const { code, id, token, session } = await booked();
    service.time = Date.parse(at(DAY)) - 5 * MINUTE;
    const moved = await service.ask("PUT", `/bookings/${id}`, { start: at(2 * DAY) }, token);
    expect(moved.status).toBe(200);
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect((await session()).body).toMatchObject({ start: at(2 * DAY) });
    service.time = Date.parse(at(2 * DAY)) - 5 * MINUTE;
    expect((await service.ask("DELETE", `/bookings/${id}`, undefined, token)).status).toBe(200);
    expect((await service.ask("GET", `/link/${code}`)).body).toEqual({ error: "link-cancelled" });
  });

  it("changes nothing about what comes back: that counts from the booked start", async () => {
    const left = async (minutes: number) => {
      const { id, token, own } = await booked("play");
      const had = (await own()).credits;
      service.time = Date.parse(at(DAY)) - minutes * MINUTE;
      const path = `/bookings/${id}?credit=none`;
      const { status, body } = await service.ask("DELETE", path, undefined, token);
      const back = (await own()).credits;
      service.time = Date.parse(at(0));
      const { late, start } = body.history.at(-1);
      return { status, state: body.state, late, start, had, back };
    };
    const before = await left(11);
    expect(before).toMatchObject({ status: 200, state: "cancelled", start: at(DAY) });
    expect(before.back).toEqual(before.had);
    expect(await left(5)).toEqual(before);
  });

  it("takes money until the booked start, not only until the link opens", async () => {
    await service.open();
    const token = await service.signIn(EMAIL);
    const wish = { kind: "play", size: "full", start: at(DAY) };
    const { id } = (await service.confirmed(token, wish)).body;
    const state = async () =>
      (await service.ask("GET", "/account", undefined, token)).body.bookings[0].state;
    service.time = Date.parse(at(DAY)) - 5 * MINUTE;
    expect(await state()).toBe("awaiting-payment");
    await service.asOperator("POST", "/operator/paid", { booking: id });
    const [paid] = (await service.ask("GET", "/account", undefined, token)).body.bookings;
    expect(paid).toMatchObject({ state: "booked", early: true });
  });

  it("says why it does not open", async () => {
    const { code, id, token } = await booked();
    const why = async (asked: string) => (await service.ask("GET", `/link/${asked}`)).body.error;
    expect(await why(code)).toBeUndefined();
    expect(await why("AAAAAAAA")).toBe("not-found");
    expect(await why("mistyped")).toBe("not-found");
    const move = { start: at(2 * DAY) };
    await service.ask("PUT", `/bookings/${id}`, move, token);
    expect(await why(code)).toBe("link-waiting");
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    service.time = Date.parse(at(2 * DAY)) + HOUR;
    expect(await why(code)).toBe("link-over");
  });

  it("is read by the game server's lookup", async () => {
    const { code } = await booked();
    const lookup = accountBookings(`${service.url}/`, SERVER_KEY);
    expect(await lookup(code)).toMatchObject({
      plan: "trial",
      startsIn: Date.parse(at(DAY)) - service.time,
      start: at(DAY),
    });
    expect(await lookup("AAAAAAAA")).toBeUndefined();
    await expect(accountBookings("http://127.0.0.1:1", SERVER_KEY)(code)).rejects.toThrow();
  });

  it("is looked up once for a team that comes together, and again when AWS refuses", async () => {
    let calls = 0;
    const busy = createServer((_, response) => {
      const refuse = ++calls === 1;
      response.writeHead(refuse ? 429 : 404);
      response.end(
        refuse ? '{"Reason":"ReservedFunctionConcurrentInvocationLimitExceeded"}' : "{}",
      );
    });
    await new Promise<void>((done) => busy.listen(0, "127.0.0.1", done));
    const { port } = busy.address() as AddressInfo;
    const lookup = accountBookings(`http://127.0.0.1:${port}`, SERVER_KEY);
    const team = Array.from({ length: 10 }, () => lookup("AAAAAAAA"));
    expect(await Promise.all(team)).toEqual(Array(10).fill(undefined));
    expect(calls).toBe(2);
    await lookup("AAAAAAAA");
    expect(calls).toBe(3);
    busy.close();
  });

  it("gives the game server a plan for every size", async () => {
    await service.open(3);
    const token = await service.signIn(EMAIL);
    const lookup = accountBookings(service.url, SERVER_KEY);
    for (const [size, plan] of [
      ["small", "small"],
      ["medium", "medium"],
      ["full", "team"],
    ]) {
      await service.grant(EMAIL, size!);
      const { body } = await service.confirmed(token, { kind: "play", start: at(DAY), size });
      const code = new URL(body.link as string).searchParams.get("code")!;
      expect(await lookup(code)).toMatchObject({ plan });
    }
  });

  it("goes out by mail with the account page", async () => {
    const { made } = await booked();
    const { text } = service.mails.at(-1)!.mail;
    expect(text).toContain(made.link);
    expect(text).toContain("https://admin.example.test/account.html");
  });

  it("goes out beside the lead's own to the controls, while it is confirmed and to come", async () => {
    const { id, token } = await booked();
    const own = `Your link, to run the session (sign in first; do not send it to your players):\nhttps://admin.example.test/account.html?session=${id}\n`;
    const last = () => service.mails.filter((m) => m.address === EMAIL).at(-1)!.mail.text;
    expect(last()).toContain("The link for your players: ");
    expect(last()).toContain(own);
    const edited = { id: "moved", subject: "Moved", body: "{time}" };
    expect((await service.asOperator("PUT", "/operator/templates", edited)).status).toBe(204);
    await service.asOperator("PUT", `/operator/bookings/${id}`, { start: at(2 * DAY) });
    expect(last()).toContain(own);
    await service.ask("PUT", `/bookings/${id}`, { start: at(3 * DAY) }, token);
    expect(last()).not.toContain("?session=");
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect(last()).toContain(own);
    await service.ask("DELETE", `/bookings/${id}`, undefined, token);
    expect(last()).toContain("cancelled");
    expect(last()).not.toContain("?session=");
  });

  it("is announced, with the lead's own, in every mail that cannot bring both yet", async () => {
    await service.open(5);
    const token = await service.signIn(EMAIL);
    const last = () => service.mails.filter((m) => m.address === EMAIL).at(-1)!.mail.text;
    const both = "We mail you both links when we confirm the session";
    const apart = "when we confirm it, and the link for your players once it is paid.";
    const there = 'the button "Open the session" there leads to the controls.';
    const ask = async (kind: string, start: number, size?: string): Promise<string> =>
      (await service.ask("POST", "/bookings", { kind, size, start: at(start) }, token)).body.id;

    const trial = await ask("trial", 6 * DAY);
    expect(last()).toContain(both);
    expect(last()).toContain(there);
    const id = await ask("play", 3 * DAY, "small");
    expect(last()).toContain(apart);
    await service.asOperator("PUT", `/operator/bookings/${id}`, { start: at(4 * DAY) });
    expect(last()).toContain(apart);
    expect(last()).not.toContain("?session=");
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    // The payment mail: the one is there, the other is still to come.
    expect(last()).toContain(`?session=${id}`);
    expect(last()).toContain("We mail you the link for your players once it is paid.");
    expect(last()).toContain(there);

    // What it says of the account page: the players' link once booked, the controls at the start.
    const shown = async () =>
      (await service.ask("GET", "/account", undefined, token)).body.bookings.find(
        (b: { id: string }) => b.id === id,
      );
    expect(await shown()).not.toHaveProperty("link");
    await service.ask("POST", "/payments", { booking: id }, token);
    expect(last()).not.toContain("We mail you");
    expect(await shown()).toHaveProperty("link");
    expect(await shown()).not.toHaveProperty("adminKey");

    // Nothing left to pay, so a new time needs our answer only.
    await service.asOperator("POST", "/operator/confirm", { booking: trial });
    await service.ask("PUT", `/bookings/${trial}`, { start: at(7 * DAY) }, token);
    expect(last()).toContain("Until then the link does not work.");
    expect(last()).toContain(both);

    service.time = Date.parse(at(4 * DAY));
    expect(await shown()).toHaveProperty("adminKey");
  });

  it("lists the starts beside the booking that is moved, only for its own lead", async () => {
    const { id, token } = await booked();
    const range = `kind=trial&from=${at(DAY)}&to=${at(DAY)}`;
    const starts = async (query: string, as: string) =>
      (await service.ask("GET", `/starts?${range}${query}`, undefined, as)).body.starts;
    expect(await starts("", token)).toEqual([]);
    expect(await starts(`&booking=${id}`, token)).toEqual([at(DAY)]);
    const other = await service.signIn("other@example.test");
    expect(await starts(`&booking=${id}`, other)).toEqual([]);
  });
});
