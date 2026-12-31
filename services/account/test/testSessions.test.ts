/** The operator's own sessions on the live game server: who can make one, and what knows of it. */
import { describe, expect, it } from "vitest";
import { accountBookings, accountPlayed } from "../../game/src/bookings";
import { startGameServer } from "../../game/src/server";
import { Tally } from "../../game/src/tally";
import { decodeData, emptyData, encodeData } from "../src/database";
import { at, DAY, HOUR, SERVER_KEY, testService, type Reply } from "./helpers";

const service = testService();
const LEAD = "lead@example.test";
const asGame = { "X-Server-Key": SERVER_KEY };

const make = (): Promise<Reply> => service.asOperator("POST", "/operator/tests");
const codeOf = ({ body }: Reply): string => new URL(body.link as string).searchParams.get("code")!;
const session = (code: string, headers = asGame): Promise<Reply> =>
  service.ask("GET", `/session/${code}`, undefined, undefined, headers);
const listed = async () => (await service.asOperator("GET", "/operator/bookings")).body;

describe("a test session", () => {
  it("is made by an operator only", async () => {
    const lead = await service.signIn(LEAD);
    const made = await make();
    expect(made.status).toBe(201);
    const one = `/operator/tests/${made.body.id}`;
    for (const [method, path] of [
      ["POST", "/operator/tests"],
      ["GET", one],
      ["DELETE", one],
    ] as const) {
      expect(await service.ask(method, path, undefined, lead)).toEqual({
        status: 403,
        body: { error: "not-operator" },
      });
      expect((await service.ask(method, path)).status).toBe(401);
      // The game server's key is for the game server's calls.
      expect((await service.ask(method, path, undefined, undefined, asGame)).status).toBe(401);
    }
    // Nor by asking for it as a booking, or with a word of one's own in it.
    for (const kind of ["test", "tests"]) {
      const asked = await service.ask("POST", "/bookings", { kind, start: at(DAY) }, lead);
      expect(asked.status).toBe(400);
    }
    expect((await listed()).tests).toHaveLength(1);
    const own = (await service.ask("GET", "/account", undefined, lead)).body;
    expect(JSON.stringify(own)).not.toContain(codeOf(made));
  });

  it("opens at once for the game server as a full session, for four hours", async () => {
    const made = await make();
    const code = codeOf(made);
    expect(made.body).not.toHaveProperty("adminKey");
    const { body } = await session(code);
    expect(body).toMatchObject({ kind: "play", size: "full", startsIn: 0, endsIn: 4 * HOUR });
    expect(body).toMatchObject({ pictures: "none", opens: body.start, opensIn: 0 });
    expect(body).not.toHaveProperty("hostKey");
    // The key of the controls: for the operator, and the same for the game server.
    expect(body.adminKey).toMatch(/^[0-9a-f]{32}$/);
    const shown = await service.asOperator("GET", `/operator/tests/${made.body.id}`);
    expect(shown.body).toEqual({ ...made.body, adminKey: body.adminKey });
    expect(JSON.stringify(await listed())).not.toContain(body.adminKey);
    expect((await session(code, { "X-Server-Key": "another" })).status).toBe(404);
    // Whoever has the link learns when it is, and no more.
    const { start, end } = made.body;
    const link = (await service.ask("GET", `/link/${code}`)).body;
    expect(link).toEqual({ kind: "play", opens: start, start, end, open: true });
  });

  it("is in no booking, report, mail or account, and takes nobody's place", async () => {
    await service.open(1);
    const lead = await service.signIn(LEAD);
    const report = async () => (await service.asOperator("GET", "/operator/reports")).body;
    const free = async () => {
      const query = new URLSearchParams({ kind: "trial", from: at(HOUR), to: at(6 * HOUR) });
      return (await service.ask("GET", `/starts?${query}`, undefined, lead)).body;
    };
    const [reported, starts, mails] = [await report(), await free(), service.mails.length];
    const made = await make();
    const tell = accountPlayed(service.url, SERVER_KEY);
    const played = { ...new Tally(60).played, players: 4, minutes: 30 };
    // Taken for the crash-free stays alone (stays.test.ts).
    expect(await tell(codeOf(made), "0123456789abcdef", played)).toBe(true);
    await service.sweep();
    expect((await listed()).bookings).toEqual([]);
    expect(await report()).toEqual(reported);
    expect(await free()).toEqual(starts);
    expect(service.mails).toHaveLength(mails);
    const own = (await service.asOperator("GET", "/account")).body;
    expect(own.bookings).toEqual([]);
    // Nothing kept with it says who made it.
    const [kept] = await service.database.atomically((tx) => tx.tests());
    expect(Object.keys(kept!).sort()).toEqual(["code", "id", "start"]);
  });

  it("goes by itself, and nothing of it stays", async () => {
    const made = await make();
    const code = codeOf(made);
    service.time += 4 * HOUR - 1;
    expect((await session(code)).body.endsIn).toBe(1);
    service.time += 1;
    expect((await session(code)).status).toBe(404);
    expect((await service.ask("GET", `/link/${code}`)).status).toBe(404);
    expect((await listed()).tests).toEqual([]);
    const gone = await service.asOperator("GET", `/operator/tests/${made.body.id}`);
    expect(gone).toEqual({ status: 404, body: { error: "no-test" } });
    expect(service.database.dump()).toContain(code);
    await service.sweep();
    expect(service.database.dump()).toContain(code);
    // The game server may still say how it went.
    service.time += 25 * HOUR;
    await service.sweep();
    expect(service.database.dump()).not.toContain(code);
  });

  it("can be ended before that", async () => {
    const made = await make();
    const path = `/operator/tests/${made.body.id}`;
    expect((await service.asOperator("DELETE", path)).status).toBe(204);
    expect((await session(codeOf(made))).status).toBe(404);
    expect((await service.asOperator("DELETE", path)).status).toBe(404);
  });

  it("is one of three at a time and of twenty in a day", async () => {
    for (let i = 0; i < 3; i++) expect((await make()).status).toBe(201);
    expect(await make()).toEqual({ status: 409, body: { error: "too-many-tests" } });
    const { tests } = await listed();
    for (const { id } of tests) await service.asOperator("DELETE", `/operator/tests/${id}`);
    for (let i = 3; i < 20; i++) {
      const { status, body } = await make();
      expect(status).toBe(201);
      await service.asOperator("DELETE", `/operator/tests/${body.id}`);
    }
    expect(await make()).toEqual({ status: 429, body: { error: "tests-used" } });
    service.time += DAY;
    expect((await make()).status).toBe(201);
  });

  it("is a full session on a real game server", async () => {
    const made = await make();
    const code = codeOf(made);
    const game = await startGameServer({
      port: 0,
      createKey: "a key nobody here has",
      bookings: accountBookings(service.url, SERVER_KEY),
    });
    try {
      const url = `http://127.0.0.1:${game.port}/sessions`;
      const opened = await fetch(`${url}/${code}`);
      expect([opened.status, await opened.json()]).toEqual([200, {}]);
      expect(game.sessions.get(code)!.plan).toBe("team");
      // The public server still makes none for whoever asks.
      expect((await fetch(url, { method: "POST" })).status).toBe(403);
    } finally {
      await game.close();
    }
  });
});

describe("the store", () => {
  it("reads what was written before there were test sessions", () => {
    const old = JSON.parse(encodeData(emptyData())) as Record<string, unknown>;
    delete old.tests;
    expect(decodeData(JSON.stringify(old)).tests).toEqual(new Map());
  });
});
