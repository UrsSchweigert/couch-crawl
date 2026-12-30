/** Counts of booked sessions for the operator's reports. */
import {
  BESTS,
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  webSocketTransport,
  type Played,
  type ServerMessage,
} from "@couch-crawl/protocol";
import {
  ALL_SECRETS,
  ARENA,
  BOSSES,
  CAGES,
  QUESTS,
  RunResult,
  TICK_RATE,
  foundCount,
} from "@couch-crawl/sim";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { startGameServer, type GameServer } from "../src/server";
import { Session } from "../src/session";
import { Tally, TallyReport, savedTally } from "../src/tally";

const ALL_QUESTS = 2 ** QUESTS.length - 1;

function setup() {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("TEST", network.server, 1, () => `t${++tokens}`, "key", ARENA);
  const tally = (session.tally = new Tally(TICK_RATE));
  session.browserOf = () => "firefox";
  const join = (token?: string) => {
    const client = network.connect("client");
    let welcome: ServerMessage | undefined;
    client.onReliable((text) => (welcome ??= decodeServerMessage(text)));
    client.sendReliable(encodeMessage(joinMessage("Ada", token, true)));
    network.advance(1);
    return { client, token: (welcome as { token: string }).token };
  };
  const command = (what: "start" | "restart" | "pause" | "resume" | "end") => {
    const admin = network.connect("admin");
    admin.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    admin.sendReliable(encodeMessage({ type: "admin", command: what }));
    network.advance(1);
  };
  const run = (seconds: number) => {
    for (let tick = 0; tick < seconds * TICK_RATE; tick++) session.tick();
  };
  return { network, session, tally, join, command, run };
}

describe("the counts of a session", () => {
  it("are of all players together", () => {
    const { network, session, tally, join, command, run } = setup();
    const ada = join();
    join();
    run(60);
    // The lobby is not played.
    expect(tally.played).toMatchObject({ players: 2, minutes: 0, runs: 0 });
    command("start");
    run(60);
    command("pause");
    run(60);
    expect(tally.played).toMatchObject({ minutes: 1, runs: 1, browsers: { firefox: 2 } });
    // Comes back on a new connection.
    join(ada.token);
    expect(tally.played).toMatchObject({ players: 2, reconnects: 1, browsers: { firefox: 2 } });
    command("resume");
    session.world.result = RunResult.Wiped;
    session.tick();
    command("restart");
    session.world.result = RunResult.Won;
    session.tick();
    const { runs, won, fell } = tally.played;
    expect({ runs, won, fell }).toEqual({ runs: 2, won: 1, fell: { [ARENA.level ?? 0]: 1 } });
    expect(JSON.stringify(tally.played)).not.toContain("Ada");
    network.advance(1);
  });

  it("have the most bosses, quests and secrets of any run, and go on after a restart", () => {
    const { session, tally, join, command, run } = setup();
    join();
    join();
    // The team lead has unticked them all.
    session.quests = 0;
    command("start");
    run(1);
    expect(tally.played).toMatchObject({ bosses: 0, secrets: 0 });
    // No run has had a quest: that is not the same as none done.
    expect(tally.played.quests).toBeUndefined();
    // All cages, one door of three and one favour.
    Object.assign(session.world, {
      ...{ bossesBeaten: 2, found: 0b1011, deepest: 7 },
      ...{ quests: ALL_QUESTS, questDone: [2 ** CAGES - 1, 0b1, 0b100, 0, 0, 0] },
    });
    run(60);
    command("restart");
    run(1);
    const before = tally.played;
    expect(before).toMatchObject({ bosses: 2, quests: 2, secrets: 3, floor: 7, runs: 2 });
    const kept = savedTally(JSON.parse(JSON.stringify(tally.saved)));
    const after = new Tally(TICK_RATE, kept);
    expect(after.id).toBe(tally.id);
    expect(after.played).toEqual(before);
    after.here(1);
    after.reached(session.world);
    expect(after.played).toEqual(before);
    for (const bad of [undefined, {}, { id: "x", played: before }, { id: tally.id, played: {} }]) {
      expect(savedTally(bad)).toBeUndefined();
    }
  });

  it("say whether the team lead has ended it, also after a restart", () => {
    const { session, tally, join, command } = setup();
    join();
    command("start");
    expect(tally.played.ended).toBe(false);
    command("end");
    expect(tally.played.ended).toBe(true);
    const kept = savedTally(JSON.parse(JSON.stringify(tally.saved)));
    expect(new Tally(TICK_RATE, kept).played.ended).toBe(true);
    // Taken back.
    command("restart");
    expect(tally.played.ended).toBe(false);
    // Its time is up: that is nobody's decision.
    session.now = () => 1e12;
    session.closeBy(0);
    session.checkTime();
    expect(session.phase).toBe("ended");
    expect(tally.played.ended).toBe(false);
  });

  it("have limits that fit the game", () => {
    expect(BESTS).toEqual({
      bosses: Object.keys(BOSSES).length,
      quests: QUESTS.length,
      secrets: foundCount(ALL_SECRETS),
      // All four at once: beaten or not.
      allHands: 1,
    });
  });

  it("hear from each computer once", () => {
    const { network, tally, join } = setup();
    const { client } = join();
    const say = (load: number, slow: boolean) =>
      client.sendReliable(encodeMessage({ type: "health", load, slow }));
    say(25, true);
    say(1, false);
    network.advance(1);
    const { measured, loadSeconds, slowLoads, slowFrames } = tally.played;
    expect([measured, loadSeconds, slowLoads, slowFrames]).toEqual([1, 25, 1, 1]);
  });
});

describe("telling them", () => {
  const start = (answer: () => Promise<boolean> = async () => true) => {
    const tally = new Tally(TICK_RATE);
    const told: Played[] = [];
    let now = 0;
    const store = (_: string, __: string, played: Played) => (told.push(played), answer());
    const report = new TallyReport("ABCDEFGH", tally, store, () => now);
    return { tally, told, report, pass: (minutes: number) => void (now += minutes * 60_000) };
  };

  it("is done now and then, only with news, and at the end", async () => {
    const { tally, told, report, pass } = start();
    await report.tell(false);
    expect(told).toHaveLength(0);
    tally.here(1);
    await report.tell(false);
    pass(5);
    tally.here(2);
    await report.tell(false);
    expect(told).toHaveLength(1);
    await report.tell(true);
    expect(told).toHaveLength(2);
    pass(20);
    await report.tell(false);
    expect(told).toHaveLength(2);
    tally.here(3);
    await report.tell(true, true);
    expect(told.at(-1)!.players).toBe(3);
  });

  it("stops where nobody wants to know, and tries again after a failure", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let answer = async (): Promise<boolean> => {
      throw new Error("https://account.example.test/session/ABCDEFGH");
    };
    const { tally, told, report, pass } = start(() => answer());
    tally.here(1);
    await report.tell(false);
    expect(String(error.mock.calls)).not.toContain("ABCDEFGH");
    error.mockRestore();
    answer = async () => false;
    pass(10);
    await report.tell(false);
    expect(told).toHaveLength(2);
    tally.here(2);
    pass(10);
    await report.tell(true, true);
    expect(told).toHaveLength(2);
  });
});

describe("the game server", () => {
  let server: GameServer | undefined;
  afterEach(() => server?.close());

  it("hands them over at once when the session ends", async () => {
    const told: Played[] = [];
    const over = Date.now() + 1500;
    server = await startGameServer({
      port: 0,
      bookings: async () => ({
        ...{ plan: "trial", start: "2027-01-05T00:00:00.000Z", startsIn: 0, pictures: "none" },
        ...{ endsIn: over - Date.now(), adminKey: "key" },
      }),
      // Long: what is told comes from the end, not from the look every now and then.
      bookingCheckMs: 3_600_000,
      played: async (_, __, played) => (told.push(played), true),
    });
    await fetch(`http://127.0.0.1:${server.port}/sessions/ABCDEFGH`);
    const socket = new WebSocket(`ws://127.0.0.1:${server.port}/s/ABCDEFGH?role=client`);
    const transport = webSocketTransport(socket, "client");
    transport.sendReliable(encodeMessage(joinMessage("Ada")));
    const session = server.sessions.get("ABCDEFGH")!;
    await vi.waitFor(() => expect(session.players.size).toBe(1));
    expect(told).toHaveLength(0);
    await vi.waitFor(() => expect(session.phase).toBe("ended"), 5000);
    await vi.waitFor(() => expect(told).toHaveLength(1));
    expect(told[0]).toMatchObject({ players: 1 });
  });

  it("hands over the counts of a booked session when it stops, and of no other", async () => {
    const told: [string, string, Played][] = [];
    server = await startGameServer({
      port: 0,
      bookings: async (code) =>
        code === "ABCDEFGH"
          ? {
              ...{ plan: "trial", start: "2027-01-05T00:00:00.000Z", startsIn: 0, endsIn: 60_000 },
              ...{ adminKey: "key", pictures: "none" },
            }
          : undefined,
      played: async (...given) => (told.push(given), true),
    });
    await fetch(`http://127.0.0.1:${server.port}/sessions/ABCDEFGH`);
    const other = await fetch(`http://127.0.0.1:${server.port}/sessions`, { method: "POST" });
    const { code } = (await other.json()) as { code: string };
    for (const session of ["ABCDEFGH", code]) {
      const socket = new WebSocket(`ws://127.0.0.1:${server.port}/s/${session}?role=client`, {
        headers: { "User-Agent": "Mozilla/5.0 Firefox/140.0" },
      });
      const transport = webSocketTransport(socket, "client");
      transport.sendReliable(encodeMessage(joinMessage("Ada")));
      await new Promise<void>((done) => transport.onReliable(() => done()));
    }
    await server.close();
    server = undefined;
    expect(told).toHaveLength(1);
    const [session, id, played] = told[0]!;
    expect(session).toBe("ABCDEFGH");
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(played).toMatchObject({ players: 1, browsers: { firefox: 1 } });
  });
});
