/** For how many people the game failed: each kind of failure is forced and counted once. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PAGE_FAILURES,
  encodeMessage,
  joinMessage,
  webSocketTransport,
  type FailureMessage,
  type PageFailure,
  type Played,
  type StayCounts,
} from "@couch-crawl/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { startGameServer, type GameServer, type GameServerOptions } from "../src/server";
import { Stays, savedStays } from "../src/stays";

const CODE = "ABCDEFGH";
const KEY = "admin-key";
let folder: string;
let server: GameServer;
let told: Played[];
let logged: string[];

const boot = async (more: GameServerOptions = {}): Promise<void> => {
  server = await startGameServer({
    ...{ port: 0, bookingCheckMs: 10, runFolder: folder },
    bookings: async () => ({
      ...{ plan: "team", start: "2027-01-05T00:00:00.000Z", startsIn: 0, endsIn: 3_600_000 },
      ...{ adminKey: KEY, pictures: "none" },
    }),
    played: async (_, __, played) => (told.push(played), true),
    ...more,
  });
};
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "stays-"));
  told = [];
  logged = [];
  vi.spyOn(console, "error").mockImplementation((...args) => void logged.push(args.join(" ")));
  await boot();
});
afterEach(async () => {
  await server.close();
  rmSync(folder, { recursive: true });
  vi.restoreAllMocks();
});

const open = async () => {
  await fetch(`http://127.0.0.1:${server.port}/sessions/${CODE}`);
  return server.sessions.get(CODE)!;
};
const enter = async (name = "Ada", token?: string) => {
  await open();
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/s/${CODE}?role=client`, {
    headers: { "User-Agent": "Mozilla/5.0 Firefox/140.0" },
  });
  const transport = webSocketTransport(socket, "client");
  transport.sendReliable(encodeMessage(joinMessage(name, token, true)));
  const own = await new Promise<string>((done) =>
    transport.onReliable((text) => {
      const message = JSON.parse(text) as { type: string; token: string };
      if (message.type === "welcome") done(message.token);
    }),
  );
  return { token: own, say: (failure: object) => transport.sendReliable(JSON.stringify(failure)) };
};
const run = async (): Promise<void> => {
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/s/${CODE}?role=admin`);
  const lead = webSocketTransport(socket, "admin");
  lead.sendReliable(encodeMessage({ type: "auth", key: KEY }));
  lead.sendReliable(encodeMessage({ type: "admin", command: "start" }));
  await vi.waitFor(() => expect(server.sessions.get(CODE)!.phase).toBe("running"));
};
const failure = (kind: PageFailure, id = "0123456789abcdef"): FailureMessage => ({
  ...{ type: "failure", id, kind, version: "v0.1.33" },
  ...{ text: `Error: Ada at https://x.test/?code=${CODE}`, place: "main.js:1:2" },
});
const post = (body: string, code = CODE) =>
  fetch(`http://127.0.0.1:${server.port}/sessions/${code}/failures`, { method: "POST", body });
const counts = (): StayCounts => server.sessions.get(CODE)!.tally!.stays.counts;
/** As a killed server leaves its folder: the file as it is now, whatever closing writes later. */
const kill = async (): Promise<void> => {
  const file = join(folder, `${CODE}.json`);
  await vi.waitFor(() => expect(JSON.parse(readFileSync(file, "utf8")).tally.stays.here).toHaveLength(counts().n)); // prettier-ignore
  const left = readFileSync(file);
  await server.close();
  writeFileSync(file, left);
};

describe("a failure on a page", () => {
  it.each(PAGE_FAILURES)("is counted once, however often it is said: %s", async (kind) => {
    const { say, token } = await enter();
    await enter("Bo");
    for (let i = 0; i < 3; i++) say(failure(kind));
    say(failure(kind, "fedcba9876543210"));
    await vi.waitFor(() => expect(counts().failed).toBe(1));
    // Said again once the page is back.
    (await enter("Ada", token)).say(failure(kind));
    await new Promise((done) => setTimeout(done, 50));
    expect(counts()).toMatchObject({ n: 2, failed: 1, kinds: { [kind]: 1 }, crashes: 0 });
    expect(counts().latest).toEqual([
      {
        ...{ at: expect.stringMatching(/T\d\d:00:00\.000Z$/), kind, version: "v0.1.33" },
        ...{ browser: "firefox", n: 1 },
      },
    ]);
    // For the log only, and there without the name, the link and the code.
    expect(logged).toEqual([
      `failure: ${kind}, v0.1.33, firefox: Error: [name] at [link] (main.js:1:2)`,
    ]);
    await server.close();
    expect(told.at(-1)!.stays).toMatchObject({ n: 2, failed: 1 });
    expect(JSON.stringify(told)).not.toMatch(/Ada|Error|main\.js/);
  });

  it("before anybody is let in is counted too, and not again once they are", async () => {
    await open();
    const body = JSON.stringify(failure("start"));
    expect((await post(body)).status).toBe(204);
    expect((await post(body)).status).toBe(204);
    expect(counts()).toMatchObject({ n: 1, failed: 1, kinds: { start: 1 } });
    const { say } = await enter();
    say(failure("start"));
    await vi.waitFor(() => expect(counts().n).toBe(1));
    expect(counts()).toMatchObject({ n: 1, failed: 1, kinds: { start: 1 } });
    expect(counts().latest).toHaveLength(1);
    expect(logged).toHaveLength(1);
  });

  it("cannot be made up without end", async () => {
    expect((await post(JSON.stringify(failure("start")))).status).toBe(404);
    await open();
    expect((await post("x".repeat(3000))).status).toBe(400);
    expect((await post("nonsense")).status).toBe(204);
    expect(counts().n).toBe(0);
    for (let i = 0; i < 30; i++) {
      await post(JSON.stringify(failure("start", String(i).padStart(16, "0"))));
    }
    expect(counts()).toMatchObject({ n: 10, failed: 10 });
    expect(logged).toHaveLength(10);
    // Nor does it take the place of those who come.
    await enter();
    expect(counts()).toMatchObject({ n: 11, failed: 10 });
  });
});

describe("a failure of the server", () => {
  it.each([
    ["in the lobby", false],
    ["in a run", true],
  ])("is counted once for everybody who was in, %s", async (_, running) => {
    const ada = await enter();
    const bo = await enter("Bo");
    if (running) await run();
    await kill();
    await boot();
    await enter("Ada", ada.token);
    await enter("Bo", bo.token);
    expect(counts()).toMatchObject({ n: 2, failed: 2, crashes: 1, kinds: { crash: 2 } });
    expect(counts().latest).toMatchObject([{ kind: "crash", n: 2 }]);
    expect(logged).toContain("failure: crash, dev, 2 connected");
    // They are the same two people after yet another one, which was planned.
    await vi.waitFor(
      () =>
      expect(JSON.parse(readFileSync(join(folder, `${CODE}.json`), "utf8")).tally.stays.here).toHaveLength(2), // prettier-ignore
    );
    await server.close();
    await boot();
    await open();
    expect(counts()).toMatchObject({
      n: 2,
      failed: 2,
      crashes: 1,
      kinds: { crash: 2, restart: 2 },
    });
  });

  it("is none for those who had left before", async () => {
    await enter();
    const session = await open();
    for (const peer of session.players.keys()) {
      (session as unknown as { transport: { disconnectPeer(peer: number): void } }).transport.disconnectPeer(peer); // prettier-ignore
    }
    await vi.waitFor(() => expect(session.players.size).toBe(0));
    await server.close();
    await boot();
    await open();
    expect(counts()).toMatchObject({ n: 1, failed: 0, crashes: 0, kinds: {} });
  });

  it("is a session that broke, too", async () => {
    const { token } = await enter();
    const session = await open();
    await run();
    session.keepCounts();
    Object.defineProperty(session.world, "drops", {
      get: () => {
        throw new Error("broken");
      },
    });
    await vi.waitFor(() => expect(server.sessions.has(CODE)).toBe(false));
    await enter("Ada", token);
    expect(counts()).toMatchObject({ n: 1, failed: 1, crashes: 1, kinds: { crash: 1 } });
  });

  it("is noticed when the tick stands still, once, and fails no stay", async () => {
    await server.close();
    await boot({ stallMs: 300 });
    await enter();
    const until = performance.now() + 400;
    while (performance.now() < until);
    await vi.waitFor(() => expect(counts().stalls).toBe(1));
    await new Promise((done) => setTimeout(done, 50));
    expect(counts()).toMatchObject({ n: 1, failed: 0, stalls: 1, kinds: { stall: 1 } });
    expect(logged).toHaveLength(1);
  });
});

describe("what is kept on the disk", () => {
  it("names nobody, and nonsense is not taken", async () => {
    const { say, token } = await enter();
    say(failure("error"));
    await vi.waitFor(() => expect(counts().failed).toBe(1));
    const text = JSON.stringify(server.sessions.get(CODE)!.savedTally);
    expect(text).not.toContain("Ada");
    expect(text).not.toContain(token);
    const saved = new Stays().saved;
    expect(savedStays(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    for (const bad of [undefined, {}, { ...saved, people: [5] }, { ...saved, counts: {} }]) {
      expect(savedStays(bad)).toBeUndefined();
    }
  });
});
