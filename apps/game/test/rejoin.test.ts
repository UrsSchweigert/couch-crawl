/** A tab that loses the connection, against the real session over the in-memory network. */
import { MemoryNetwork } from "@couch-crawl/protocol";
import { ARENA } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { AUTOPILOT_TICKS, Session } from "../../../services/game/src/session";
import { ClientNet } from "../src/netcode";
import { ATTEMPT_MS, CHECK_MS, Rejoin, SILENCE_MS } from "../src/rejoin";
import { outForGood, troubleOf } from "../src/trouble";
import type { AccountAnswer, Later, ServerAnswer } from "../src/waiting";

const TICK_MS = 1000 / 60;
const later = (start: Date): Later => ({ opens: start, start });

function setup(account?: () => AccountAnswer) {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("TEST", network.server, 1, () => `t${++tokens}`, "key", ARENA);
  let now = 100_000;
  const state = {
    /** Whether anything gets through. */
    up: true,
    server: "join" as ServerAnswer,
    joins: 0,
    accountCalls: 0,
    failed: 0,
  };
  const net = new ClientNet(network.connect("client"), () => now, ARENA);
  net.join("Ada");
  const rejoin = new Rejoin(net, {
    server: async () => (state.up ? state.server : undefined),
    account: account && (async () => (state.accountCalls++, account())),
    join: () => {
      state.joins++;
      net.reconnect(network.connect("client"));
      net.join("Ada", net.token, net.token !== undefined);
    },
    failed: () => void state.failed++,
    now: () => now,
  });
  const run = async (ms: number): Promise<void> => {
    for (let t = 0; t < ms; t += CHECK_MS) {
      for (let i = 0; i < CHECK_MS / TICK_MS; i++) {
        now += TICK_MS;
        if (state.up) network.advance(TICK_MS);
        session.tick();
        net.sendInput({ stickX: 0, stickY: 0, buttons: 0 });
      }
      rejoin.check();
      // The answers of the server come between two checks.
      await new Promise((done) => setTimeout(done, 0));
    }
  };
  const dropAll = (): void => {
    for (const peer of session.players.keys()) network.server.disconnectPeer(peer);
  };
  return { network, session, net, rejoin, state, run, dropAll };
}

describe("a lost connection", () => {
  it("comes back by itself with the same hero", async () => {
    const { session, net, state, run, dropAll } = setup();
    await run(2000);
    const { slot, token } = net;
    session.world.heroes[slot!]!.gear[0] = 3;
    dropAll();
    await run(CHECK_MS);
    expect(net.status).toBe("disconnected");
    await run(1000);
    expect(net).toMatchObject({ status: "playing", slot, token });
    expect(state.joins).toBe(1);
    expect(session.players.size).toBe(1);
    expect(session.world.heroes[slot!]!.gear[0]).toBe(3);
    // Drawn and steered as before.
    await run(500);
    expect(net.view()).toBeDefined();
    expect(net.lostFor()).toBeUndefined();
  });

  it("is noticed where the browser says nothing, and outlasts the hero's leaving", async () => {
    const { network, session, net, state, run } = setup();
    await run(1000);
    const { slot } = net;
    session.world.heroes[slot!]!.gear[0] = 3;
    state.up = false;
    await run(SILENCE_MS - 1000);
    expect(net.status).toBe("playing");
    await run(2000);
    expect(net.status).toBe("disconnected");
    await run(60_000);
    expect(net.lostFor()).toBeGreaterThan(50);
    // The server had noticed long before, and the hero has left.
    network.advance(1);
    for (let i = 0; i <= AUTOPILOT_TICKS; i++) session.tick();
    expect(session.world.heroes[slot!]).toBeUndefined();
    state.up = true;
    await run(10_000);
    expect(net.status).toBe("playing");
    expect(session.world.heroes[net.slot!]!.gear[0]).toBe(3);
  });

  it("gives up a connection that never gets an answer", async () => {
    const { network, net, state, run, dropAll } = setup();
    await run(1000);
    dropAll();
    network.advance(1);
    const { server } = network;
    const connect = network.connect.bind(network);
    // Connected to nothing.
    network.connect = (role) => new MemoryNetwork().connect(role);
    await run(ATTEMPT_MS + 4000);
    expect(net.status).toBe("disconnected");
    expect(state.joins).toBe(2);
    network.connect = connect;
    await run(ATTEMPT_MS + 4000);
    expect(net.status).toBe("playing");
    expect(server.connected).toBe(true);
  });

  it("is our fault after a minute if only the game server does not answer, once", async () => {
    const { state, run } = setup(() => later(new Date()));
    await run(1000);
    state.up = false;
    await run(55_000);
    expect(state.failed).toBe(0);
    await run(60_000);
    expect(state.failed).toBe(1);
    state.up = true;
    await run(20_000);
    state.up = false;
    await run(120_000);
    expect(state.failed).toBe(2);
  });

  it("is not our fault without a network, or if it was short", async () => {
    const { state, run } = setup(() => undefined);
    await run(1000);
    state.up = false;
    await run(200_000);
    state.up = true;
    await run(10_000);
    const short = setup(() => later(new Date()));
    await short.run(1000);
    short.state.up = false;
    await short.run(50_000);
    short.state.up = true;
    await short.run(60_000);
    expect([state.failed, short.state.failed]).toEqual([0, 0]);
  });

  it("is our fault if the server answers and still lets nobody in", async () => {
    const { network, net, state, run, dropAll } = setup();
    await run(1000);
    dropAll();
    network.advance(1);
    network.connect = (role) => new MemoryNetwork().connect(role);
    await run(90_000);
    expect(net.status).toBe("disconnected");
    expect(state.failed).toBe(1);
  });

  it("ends when the session is gone, and says why where that is known", async () => {
    for (const [account, dead] of [
      [undefined, "not-found"],
      [(): AccountAnswer => "link-over", "link-over"],
      // Closed before its start: the players read that, and not that it is over.
      [(): AccountAnswer => "link-waiting", "link-waiting"],
      [(): AccountAnswer => "link-cancelled", "link-cancelled"],
    ] as const) {
      const { net, state, run, dropAll } = setup(account);
      await run(1000);
      state.server = "none";
      dropAll();
      await run(2000);
      expect(net).toMatchObject({ status: "gone", dead });
      await run(20_000);
      expect(state.joins).toBe(0);
    }
  });

  it("says that the session was moved if the link now waits for another time", async () => {
    const { net, state, run, dropAll } = setup();
    await run(1000);
    state.server = later(new Date(0));
    dropAll();
    await run(2000);
    expect(net).toMatchObject({ status: "gone", dead: "link-moved" });
  });

  it("asks the account service seldom while the server does not answer", async () => {
    const { net, state, run, dropAll } = setup(() => later(new Date(0)));
    await run(1000);
    dropAll();
    await run(CHECK_MS);
    state.server = undefined;
    net.cut();
    await run(4 * 60_000);
    expect(state.accountCalls).toBe(1);
    expect(net.status).not.toBe("gone");
  });

  it("does not come back after a removal or the end", async () => {
    for (const command of ["remove", "end"] as const) {
      const { network, net, state, run } = setup();
      await run(1000);
      const lead = network.connect("admin");
      lead.sendReliable(JSON.stringify({ type: "auth", key: "key" }));
      lead.sendReliable(JSON.stringify({ type: "admin", command, slot: 0 }));
      await run(20_000);
      expect(net.status).toBe(command === "end" ? "ended" : "removed");
      expect(state.joins).toBe(0);
    }
  });
});

describe("the words for it", () => {
  it("counts as out for good only where the page has stopped trying", () => {
    for (const status of ["connecting", "playing", "disconnected"] as const) {
      expect(outForGood(status)).toBe(false);
    }
    for (const status of ["removed", "moved", "full", "ended", "gone", "unreachable"] as const) {
      expect(outForGood(status)).toBe(true);
    }
  });

  it("say what to do, and are silent while all is well", () => {
    expect(troubleOf("playing")).toBeUndefined();
    expect(troubleOf("connecting")).toBeUndefined();
    expect(troubleOf("disconnected", 3)!.text).toContain("your hero stays");
    expect(troubleOf("disconnected", 90)!.text).toContain("keeps trying");
    // Who has never been in has no hero to come back to.
    expect(troubleOf("disconnected", 3, undefined, false)!.text).not.toContain("hero");
    expect(troubleOf("gone", 0, "link-over")!.title).toContain("over");
    for (const status of ["full", "locked", "removed", "unreachable"] as const) {
      expect(troubleOf(status)!.text).toMatch(/team lead/);
    }
  });
});
