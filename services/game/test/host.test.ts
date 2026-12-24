/** The host of a kick-off: comes by a link of their own, talks and walks, and is not of the party. */
import {
  Button,
  EntityKind,
  HOST_SLOT,
  MemoryNetwork,
  decodeServerMessage,
  decodeSnapshot,
  encodeInput,
  encodeMessage,
  joinMessage,
  type AdminCommand,
  type ServerMessage,
  type Snapshot,
} from "@couch-crawl/protocol";
import { generateFloor, heroCount } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { AUTOPILOT_TICKS, SETTLING_TICKS, Session } from "../src/session";

const KEY = "host-key";

function setup(level = 0) {
  const network = new MemoryNetwork();
  let tokens = 0;
  const makeToken = (): string => `t${++tokens}`;
  const session = new Session("C", network.server, 5, makeToken, "key", generateFloor(5, level));
  session.hostKey = KEY;
  const connect = (role: "client" | "admin", hello: string) => {
    const client = network.connect(role);
    const messages: ServerMessage[] = [];
    const snapshots: Snapshot[] = [];
    let gone = false;
    client.onReliable((text) => messages.push(decodeServerMessage(text)!));
    client.onUnreliable((data) => snapshots.push(decodeSnapshot(data)!));
    client.onPeerDisconnected(() => (gone = true));
    client.sendReliable(hello);
    network.advance(1);
    const all = <T extends ServerMessage["type"]>(type: T) =>
      messages.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
    let seq = 0;
    return {
      client,
      messages,
      all,
      snapshots,
      isGone: () => gone,
      say: (message: Parameters<typeof encodeMessage>[0]) => {
        client.sendReliable(encodeMessage(message));
        network.advance(1);
      },
      steer: (stickX: number, stickY: number, buttons = 0) => {
        const packet = encodeInput({ seq: ++seq, stickX, stickY, buttons });
        client.sendUnreliable(new Uint8Array(packet));
        network.advance(1);
      },
    };
  };
  const player = (name = "P", token?: string) =>
    connect("client", encodeMessage(joinMessage(name, token, token !== undefined)));
  const host = (key = KEY, token?: string, name = "Vera") =>
    connect(
      "client",
      encodeMessage(joinMessage(name, token, token !== undefined, undefined, undefined, key)),
    );
  const lead = connect("admin", encodeMessage({ type: "auth", key: "key" }));
  const command = (command: AdminCommand, slot?: number): void =>
    lead.say({ type: "admin", command, ...(slot === undefined ? {} : { slot }) });
  const run = (ticks: number): void => {
    for (let t = 0; t < ticks; t++) {
      session.tick();
      network.advance(1);
    }
  };
  return { session, network, player, host, lead, command, run };
}

const tokenOf = ({ all }: ReturnType<ReturnType<typeof setup>["host"]>): string =>
  all("welcome")[0]!.token;

describe("the host's link", () => {
  it("lets one in beside ten players, also into a locked session", () => {
    const { session, player, host, command, run } = setup();
    const ten = Array.from({ length: 10 }, (_, i) => player(`P${i}`));
    command("lock");
    const vera = host();
    expect(vera.all("welcome")[0]).toMatchObject({ slot: HOST_SLOT });
    expect(session.players.size).toBe(10);
    expect(heroCount(session.world)).toBe(10);
    // The party is as full as before.
    expect(player("Late").messages.map((m) => m.type)).toEqual(["locked"]);
    command("unlock");
    expect(player("Late").messages.map((m) => m.type)).toEqual(["full"]);
    run(6);
    const roster = ten[0]!.all("roster").at(-1)!.players;
    expect(roster).toHaveLength(11);
    expect(roster.at(-1)).toMatchObject({ slot: HOST_SLOT, name: "Vera", bot: false });
    for (const each of [...ten, vera]) {
      const kinds = each.snapshots.at(-1)!.entities.map((e) => e.kind);
      expect(kinds.filter((kind) => kind === EntityKind.Ghost)).toHaveLength(1);
      expect(kinds.filter((kind) => kind === EntityKind.Hero)).toHaveLength(10);
    }
  });

  it("opens nothing with a wrong key, nor where the booking has no host", () => {
    const { session, host } = setup();
    expect(host("guess").messages.map((m) => m.type)).toEqual(["noHost"]);
    session.hostKey = undefined;
    expect(host(KEY).messages.map((m) => m.type)).toEqual(["noHost"]);
    expect(host("").messages.map((m) => m.type)).toEqual(["noHost"]);
    expect([session.host, session.world.ghost]).toEqual([undefined, undefined]);
  });

  it("is for one at a time; a tab loaded anew takes over where it was", () => {
    const { session, host, run } = setup();
    const first = host();
    for (let i = 0; i < 20; i++) {
      first.steer(1, 0);
      run(1);
    }
    const { x } = session.world.ghost!;
    expect(x).toBeGreaterThan(session.world.room.stage!.x + 20);
    expect(host().messages.map((m) => m.type)).toEqual(["hosted"]);
    const again = host(KEY, tokenOf(first));
    expect(first.isGone()).toBe(true);
    expect(again.all("welcome")).toHaveLength(1);
    expect(session.world.ghost!.x).toBe(x);
  });

  it("is of no more use once the lead has removed the host", () => {
    const { session, host, command } = setup();
    const vera = host();
    command("remove", HOST_SLOT);
    expect(vera.messages.at(-1)!.type).toBe("removed");
    expect(session.world.ghost).toBeUndefined();
    expect(host().messages.map((m) => m.type)).toEqual(["noHost"]);
  });
});

describe("the host in the session", () => {
  it("walks from the stage and touches nothing, whatever is pressed", () => {
    const { session, player, host, command, run } = setup();
    player();
    const vera = host();
    command("start");
    expect(session.world.ghost).toMatchObject(session.world.room.stage!);
    const hero = { ...session.world.heroes[0]! };
    for (let i = 0; i < 30; i++) {
      vera.steer(-1, 0, 0xff);
      run(1);
    }
    expect(session.world.ghost!.x).toBeLessThan(session.world.room.stage!.x - 40);
    expect(session.world.heroes[0]).toMatchObject({ x: hero.x, y: hero.y, health: hero.health });
    expect(vera.snapshots.at(-1)!.ackSeq).toBeDefined();
    expect(vera.all("self")).toEqual([]);
    expect(vera.all("floor").length).toBeGreaterThan(0);
    for (const act of ["bot", "bring"] as const) command(act, HOST_SLOT);
    expect(session.host!.member.bot).toBe(false);
  });

  it("is not waited for at the stairs, and comes along", () => {
    const { session, player, host, command, run } = setup();
    session.spawnPacks = true;
    const one = player();
    host();
    command("start");
    run(3);
    const { exit } = session.world.room;
    Object.assign(session.world.heroes[0]!, { x: exit!.x, y: exit!.y });
    for (let i = 0; i < 600 && session.world.room.level === 0; i++) {
      one.steer(0, 0, i % 20 < 5 ? Button.Use : 0);
      run(1);
    }
    expect(session.world.room.level).toBe(1);
    const { ghost, room } = session.world;
    expect(Math.hypot(ghost!.x - room.up!.x, ghost!.y - room.up!.y)).toBeLessThan(150);
  });

  it("writes and calls to everybody, and hears everybody", () => {
    const { player, host, command } = setup();
    const one = player("One");
    const vera = host();
    vera.say({ type: "chat", text: "Welcome!" });
    one.say({ type: "chat", text: "Hello" });
    for (const each of [one, vera]) {
      expect(each.all("chat").map(({ slot, text }) => [slot, text])).toEqual([
        [HOST_SLOT, "Welcome!"],
        [0, "Hello"],
      ]);
    }
    vera.say({ type: "signal", signal: "here", on: true });
    expect(one.all("signal").at(-1)).toMatchObject({ slot: HOST_SLOT, signal: "here", on: true });
    // Nothing can happen to a ghost.
    vera.say({ type: "signal", signal: "help", on: true });
    expect(one.all("signal")).toHaveLength(1);
    command("mute", HOST_SLOT);
    vera.say({ type: "chat", text: "Psst" });
    expect(vera.messages.at(-1)!.type).toBe("chatRefused");
    expect(one.all("chat")).toHaveLength(2);
  });

  it("leaves without a pause, a wait or a hero left behind", () => {
    const { session, player, host, command, run } = setup();
    const one = player();
    const vera = host();
    vera.say({ type: "signal", signal: "here", on: true });
    command("start");
    vera.client.close();
    run(3);
    expect(session.phase).toBe("running");
    expect([session.host, session.world.ghost]).toEqual([undefined, undefined]);
    expect(
      one
        .all("roster")
        .at(-1)!
        .players.map((p) => p.slot),
    ).toEqual([0]);
    expect(one.all("signal").at(-1)).toMatchObject({ slot: HOST_SLOT, on: false });
    run(AUTOPILOT_TICKS + 5);
    expect(heroCount(session.world)).toBe(1);
  });

  it("can be there first, and waits with the run standing when all others have gone", () => {
    const { session, player, host, command, run } = setup(1);
    const vera = host();
    vera.steer(1, 0);
    run(3);
    expect(session.active).toBe(true);
    expect(vera.snapshots.at(-1)!.entities.map((e) => e.kind)).toEqual([EntityKind.Ghost]);
    const one = player();
    command("start");
    run(SETTLING_TICKS);
    one.client.close();
    run(AUTOPILOT_TICKS + 5);
    expect(heroCount(session.world)).toBe(0);
    const { runTicks, tick } = session.world;
    run(60);
    expect(session.world.runTicks).toBe(runTicks);
    expect(session.world.tick).toBe(tick + 60);
    expect(session.phase).toBe("running");
  });

  it("stays through a new run, and is sent home with everybody at the end", () => {
    const { session, player, host, command, run } = setup();
    player();
    const vera = host();
    command("start");
    run(3);
    command("restart");
    expect(session.world.ghost).toBeDefined();
    run(3);
    command("pause");
    const { x } = session.world.ghost!;
    vera.steer(1, 0);
    run(10);
    expect(session.world.ghost!.x).toBe(x);
    command("end");
    expect(vera.messages.at(-1)!.type).toBe("ended");
    expect(session.host).toBeUndefined();
    expect(host().messages.at(-1)!.type).toBe("ended");
  });
});
