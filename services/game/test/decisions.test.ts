/** Mutes, removals and the switch of the shared link outlive a restart of the game server. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  HOST_SLOT,
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  webSocketTransport,
  type AdminCommand,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import type { Booked } from "../src/bookings";
import { DecisionStore } from "../src/decisions";
import { startGameServer, type GameServer } from "../src/server";
import { AUTOPILOT_TICKS, Session } from "../src/session";

const KEY = "admin-key";
const HOST = "host-key";
const CODE = "ABCDEFGH";
const HOUR = 3_600_000;

let dir: string;
let path: string;
/** Those of `start`: their last writes have to be done before the folder goes. */
let stores: DecisionStore[] = [];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "decisions-"));
  path = join(dir, "decisions.json");
});
afterEach(async () => {
  await Promise.all(stores.map((store) => store.settled()));
  stores = [];
  rmSync(dir, { recursive: true });
  vi.restoreAllMocks();
});

const onDisk = (): Record<string, unknown> =>
  JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;

/** Tokens are not given out twice, whichever run of the server makes them. */
let tokens = 0;

/** One run of the game server, with the decisions of the runs before it. */
function start() {
  const store = new DecisionStore(path);
  stores.push(store);
  const network = new MemoryNetwork();
  const session = new Session(CODE, network.server, 5, () => `t${++tokens}`, KEY);
  session.hostKey = HOST;
  session.decisions = store.of(CODE, Date.now() + HOUR);
  const connect = (role: "client" | "admin", hello: string) => {
    const client = network.connect(role);
    const messages: ServerMessage[] = [];
    client.onReliable((text) => messages.push(decodeServerMessage(text)!));
    client.sendReliable(hello);
    network.advance(1);
    const welcome = messages.find((m) => m.type === "welcome");
    const [first] = messages.map((m) => m.type);
    return { client, first, token: welcome?.token, slot: welcome?.slot };
  };
  const enter = (token?: string, takeover = true, host?: string) =>
    connect("client", encodeMessage(joinMessage("P", token, takeover, undefined, undefined, host)));
  const lead = connect("admin", encodeMessage({ type: "auth", key: KEY }));
  const command = (command: AdminCommand, slot?: number): void => {
    lead.client.sendReliable(
      encodeMessage({ type: "admin", command, ...(slot === undefined ? {} : { slot }) }),
    );
    network.advance(1);
  };
  const run = (ticks: number): void => {
    for (let t = 0; t < ticks; t++) {
      session.tick();
      network.advance(1);
    }
  };
  const muted = (): number[] =>
    [...session.players.values(), ...(session.host ? [session.host] : [])]
      .filter(({ member }) => member.muted)
      .map(({ slot }) => slot);
  return { store, session, enter, command, run, muted };
}

/** The server stops, and another run of it begins. */
async function restart({ store }: ReturnType<typeof start>) {
  await store.settled();
  return start();
}

describe("after a restart of the game server", () => {
  it("a muted player is muted, by either link, until the lead changes it", async () => {
    const before = start();
    const anna = before.session.seatFor("anna@example.com");
    before.command("mute", before.enter(anna).slot);
    const ben = before.enter();
    before.command("mute", ben.slot);
    const carl = before.enter();

    let after = await restart(before);
    after.enter(carl.token);
    const again = after.enter(ben.token);
    after.enter(anna);
    expect(after.muted()).toEqual([1, 2]);

    // Once more: it holds for the token that Ben has now.
    after = await restart(after);
    const third = after.enter(again.token);
    expect(after.muted()).toEqual([0]);
    after.command("unmute", third.slot);
    after = await restart(after);
    after.enter(third.token);
    expect(after.muted()).toEqual([]);
  });

  it("a removed player stays out, by either link", async () => {
    const before = start();
    const anna = before.session.seatFor("anna@example.com");
    before.command("remove", before.enter(anna).slot);
    const ben = before.enter();
    before.command("remove", ben.slot);
    const after = await restart(before);
    expect(after.enter(anna).first).toBe("removed");
    expect(after.enter(ben.token).first).toBe("removed");
    expect(after.enter().first).toBe("welcome");
  });

  it("the shared link is still off, and whoever had come by it gets back in", async () => {
    const before = start();
    const left = before.enter();
    const here = before.enter();
    left.client.close();
    before.run(AUTOPILOT_TICKS + 5);
    before.command("unshare");
    let after = await restart(before);
    expect(after.session.shared).toBe(false);
    expect(after.enter().first).toBe("personal");
    expect(after.enter("a guess").first).toBe("personal");
    expect(after.enter(after.session.seatFor("anna@example.com")).first).toBe("welcome");
    expect(after.enter(left.token).first).toBe("welcome");
    expect(after.enter(here.token).first).toBe("welcome");
    // Not a second player from the same browser.
    expect(after.enter(here.token, false).first).toBe("personal");
    after = await restart(after);
    expect(after.enter(here.token).first).toBe("welcome");
    after.command("share");
    after = await restart(after);
    expect(after.enter().first).toBe("welcome");
  });

  it("a link that was switched off lets nobody back in whom the end has made a stranger", async () => {
    const before = start();
    const [muted, other] = [before.enter(), before.enter()];
    before.command("mute", muted.slot);
    before.command("unshare");
    before.command("end");
    before.command("restart");
    expect(before.enter(muted.token).first).toBe("personal");
    const after = await restart(before);
    expect(after.enter(muted.token).first).toBe("personal");
    expect(after.enter(other.token).first).toBe("personal");
  });

  it("the host is muted, or out, whichever browser they use", async () => {
    const before = start();
    before.enter(undefined, false, HOST);
    before.command("mute", HOST_SLOT);
    let after = await restart(before);
    expect(after.enter(undefined, false, HOST).slot).toBe(HOST_SLOT);
    expect(after.muted()).toEqual([HOST_SLOT]);
    after.command("remove", HOST_SLOT);
    after = await restart(after);
    expect(after.enter(undefined, false, HOST).first).toBe("noHost");
  });
});

it("a second tab of a muted player's browser is a player of its own, as before", () => {
  const { enter, command, muted } = start();
  const first = enter();
  command("mute", first.slot);
  const second = enter(first.token, false);
  expect(second.token).not.toBe(first.token);
  expect(muted()).toEqual([first.slot]);
});

describe("the file", () => {
  it("holds nothing while nothing is decided, and no token that lets anybody in", async () => {
    const { store, session, enter, command } = start();
    const token = session.seatFor("anna@example.com");
    const { slot } = enter(token);
    const walkIn = enter();
    await store.settled();
    expect(() => statSync(path)).toThrow();
    command("mute", slot);
    command("unshare");
    await store.settled();
    expect(Object.keys(onDisk())).toEqual([CODE]);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    const text = readFileSync(path, "utf8");
    for (const secret of [token, walkIn.token!, KEY, HOST, "anna"]) {
      expect(text).not.toContain(secret);
    }
    command("share");
    command("unmute", slot);
    await store.settled();
    expect(onDisk()).toEqual({});
  });

  it("forgets a session when its time is over, also if the server was off then", async () => {
    let now = 1000;
    const clock = (): number => now;
    const store = new DecisionStore(path, clock);
    store.of("AAAAAAAA", 2000).remove("t1");
    store.of("BBBBBBBB", 3000).remove("t2");
    await store.settled();
    now = 2000;
    store.sweep();
    await store.settled();
    expect(Object.keys(onDisk())).toEqual(["BBBBBBBB"]);
    now = 3000;
    const next = new DecisionStore(path, clock);
    await next.settled();
    expect(onDisk()).toEqual({});
    expect(next.of("BBBBBBBB", 9000).isRemoved("t2")).toBe(false);
  });

  it("that cannot be read does not keep the server from starting", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const text of ["", "{", "null", '{"ABCDEFGH":{"until":9e15,"muted":"t1"}}']) {
      writeFileSync(path, text);
      const store = new DecisionStore(path);
      store.of(CODE, Date.now() + HOUR).remove("t1");
      await store.settled();
      const next = new DecisionStore(path);
      expect(next.of(CODE, Date.now() + HOUR).isRemoved("t1")).toBe(true);
      await next.settled();
    }
    expect(logged).toHaveBeenCalledTimes(4);
    expect(String(logged.mock.calls)).not.toContain(CODE);
  });

  it("that cannot be written is tried again", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const gone = join(dir, "later");
    const store = new DecisionStore(join(gone, "decisions.json"));
    store.of(CODE, Date.now() + HOUR).remove("t1");
    await store.settled();
    expect(logged).toHaveBeenCalledTimes(1);
    mkdirSync(gone);
    store.sweep();
    await store.settled();
    path = join(gone, "decisions.json");
    expect(Object.keys(onDisk())).toEqual([CODE]);
  });
});

describe("a game server with booked sessions", () => {
  const booking: Booked = {
    plan: "team",
    start: "2027-01-05T00:00:00.000Z",
    startsIn: 0,
    endsIn: HOUR,
    adminKey: KEY,
    pictures: "none",
  };
  let booked: Booked | undefined;
  let server: GameServer | undefined;
  beforeEach(() => void (booked = booking));
  afterEach(() => server?.close());

  const run = async (): Promise<Response> => {
    server = await startGameServer({
      port: 0,
      bookings: async () => booked,
      bookingCheckMs: 10,
      decisionFile: path,
    });
    return ask();
  };
  const ask = (): Promise<Response> => fetch(`http://127.0.0.1:${server!.port}/sessions/${CODE}`);
  /** The first message after `hello`, and the connection. */
  const connect = (role: "client" | "admin", hello: string) => {
    const socket = new WebSocket(`ws://127.0.0.1:${server!.port}/s/${CODE}?role=${role}`);
    const transport = webSocketTransport(socket, role);
    transport.sendReliable(hello);
    return new Promise<{ transport: typeof transport; message: ServerMessage }>((done, reject) => {
      socket.on("error", reject);
      transport.onReliable((text) => {
        const message = decodeServerMessage(text);
        if (message && message.type !== "roster") done({ transport, message });
      });
    });
  };
  const enter = async (token?: string) =>
    (await connect("client", encodeMessage(joinMessage("P", token, true)))).message;
  const decide = async (): Promise<string> => {
    const welcome = await enter();
    if (welcome.type !== "welcome") throw new Error(welcome.type);
    const { transport } = await connect("admin", encodeMessage({ type: "auth", key: KEY }));
    transport.sendReliable(encodeMessage({ type: "admin", command: "remove", slot: welcome.slot }));
    transport.sendReliable(encodeMessage({ type: "admin", command: "unshare" }));
    await vi.waitFor(() => expect(server!.sessions.get(CODE)!.shared).toBe(false));
    return welcome.token;
  };

  it("knows after a restart whom the lead has removed and that the link is off", async () => {
    await run();
    const token = await decide();
    await server!.close();
    expect(await (await run()).json()).toEqual({ personal: true });
    expect((await enter(token)).type).toBe("removed");
    expect((await enter()).type).toBe("personal");
  });

  it("forgets a booking that is cancelled, while it runs or while the server is off", async () => {
    await run();
    await decide();
    booked = undefined;
    await vi.waitFor(() => expect(onDisk()).toEqual({}));
    await server!.close();
    booked = booking;
    await run();
    await decide();
    await server!.close();
    expect(Object.keys(onDisk())).toEqual([CODE]);
    booked = undefined;
    expect((await run()).status).toBe(404);
    await vi.waitFor(() => expect(onDisk()).toEqual({}));
  });

  it("forgets a booking cancelled while it was off, though nobody asks for the link", async () => {
    await run();
    await decide();
    await server!.close();
    booked = undefined;
    server = await startGameServer({
      port: 0,
      bookings: async () => booked,
      bookingCheckMs: 10,
      decisionFile: path,
    });
    await vi.waitFor(() => expect(onDisk()).toEqual({}));
  });
});
