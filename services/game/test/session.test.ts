import { describe, expect, it } from "vitest";
import {
  Button,
  EntityKind,
  MAX_PLAYERS,
  MAX_SNAPSHOT_BYTES,
  MemoryNetwork,
  decodeSnapshot,
  encodeInput,
} from "@couch-crawl/protocol";
import { ARENA_WIDTH } from "@couch-crawl/sim";
import { MAX_QUEUED_INPUTS, STALE_INPUT_TICKS, Session } from "../src/session";

function setup() {
  const network = new MemoryNetwork();
  const session = new Session("TEST", network.server, 1);
  const client = network.connect("client");
  network.advance(1);
  const player = [...session.players.values()][0]!;
  const send = (seq: number, stickX = 1): void => {
    client.sendUnreliable(new Uint8Array(encodeInput({ seq, stickX, stickY: 0, buttons: 0 })));
    network.advance(1);
  };
  return { network, session, client, player, send };
}

describe("session input", () => {
  it("applies one input per tick in order and repeats the last one", () => {
    const { session, player, send } = setup();
    send(1, 1);
    send(2, -1);
    session.tick();
    expect(player.current?.seq).toBe(1);
    session.tick();
    session.tick();
    expect(player.current?.seq).toBe(2);
  });

  it("ignores old and repeated packets and garbage", () => {
    const { network, client, player, send } = setup();
    send(5);
    send(5);
    send(4);
    client.sendUnreliable(new Uint8Array([1, 2, 3]));
    network.advance(1);
    expect(player.queue.map((p) => p.seq)).toEqual([5]);
  });

  it("drops the oldest inputs of a burst so delay cannot build up", () => {
    const { player, send } = setup();
    for (let seq = 1; seq <= MAX_QUEUED_INPUTS + 3; seq++) send(seq);
    expect(player.queue).toHaveLength(MAX_QUEUED_INPUTS);
    expect(player.queue[0]!.seq).toBe(4);
  });

  it("removes the hero when the player disconnects and ignores the admin role", () => {
    const { network, session, client } = setup();
    network.connect("admin");
    network.advance(1);
    expect(session.players.size).toBe(1);
    client.close();
    network.advance(1);
    expect(session.players.size).toBe(0);
    expect(session.world.heroes[0]).toBeUndefined();
  });

  it("drains a backlog at double speed without losing a button press", () => {
    const { session, player, client, network, send } = setup();
    client.sendUnreliable(
      new Uint8Array(encodeInput({ seq: 1, stickX: 0, stickY: 0, buttons: Button.Dodge })),
    );
    network.advance(1);
    for (let seq = 2; seq <= 6; seq++) send(seq);
    session.tick();
    expect(player.current?.seq).toBe(2);
    expect(player.current!.buttons & Button.Dodge).toBeTruthy();
    session.tick();
    session.tick();
    expect(player.queue.length).toBeLessThanOrEqual(1);
  });

  it("stops the hero soon after a player goes silent", () => {
    const { session, player, send } = setup();
    send(1);
    for (let t = 0; t <= STALE_INPUT_TICKS; t++) session.tick();
    const x = session.world.heroes[player.slot]!.x;
    session.tick();
    expect(player.current).toBeUndefined();
    expect(session.world.heroes[player.slot]!.x).toBe(x);
  });

  it("disconnects a player who does not fit", () => {
    const { network, session } = setup();
    const extra = [];
    for (let i = 0; i < MAX_PLAYERS; i++) extra.push(network.connect("client"));
    network.advance(1);
    network.advance(1);
    expect(session.players.size).toBe(MAX_PLAYERS);
    expect(extra.filter((peer) => !peer.connected)).toHaveLength(1);
  });
});

describe("session snapshots", () => {
  it("sends 20 per second with the ack and only the enemies near the player", () => {
    const { network, session, client, player, send } = setup();
    const received: Uint8Array[] = [];
    client.onUnreliable((data) => received.push(data));
    const own = session.world.heroes[player.slot]!;
    session.world.enemies.push(
      { id: 1, x: own.x + 50, y: own.y },
      { id: 2, x: own.x + 5000, y: own.y },
    );
    send(9, 0);
    for (let t = 0; t < 60; t++) session.tick();
    network.advance(1);
    expect(received).toHaveLength(20);
    const last = decodeSnapshot(received.at(-1)!)!;
    expect(last.tick).toBe(60);
    expect(decodeSnapshot(received[0]!)!.ackSeq).toBe(9);
    // The ack stays after the hero has stopped for lack of input.
    expect(last.ackSeq).toBe(9);
    expect(last.entities.map((e) => [e.kind, e.id])).toEqual([
      [EntityKind.Hero, player.slot],
      [EntityKind.Enemy, 1],
    ]);
  });

  it("stays within the size limit with 10 players and 100 enemies", () => {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 1);
    const sizes: number[] = [];
    for (let i = 0; i < MAX_PLAYERS; i++) {
      network.connect("client").onUnreliable((data) => sizes.push(data.byteLength));
    }
    network.advance(1);
    const hero = session.world.heroes[0]!;
    for (let i = 0; i < 100; i++) session.world.enemies.push({ id: i, x: hero.x + i, y: hero.y });
    for (let t = 0; t < 3; t++) session.tick();
    network.advance(1);
    expect(sizes).toHaveLength(MAX_PLAYERS);
    // 12 header bytes and 110 entities of 10 bytes: nothing was left out.
    expect(sizes).toEqual(Array(MAX_PLAYERS).fill(1112));
    expect(MAX_SNAPSHOT_BYTES).toBeGreaterThanOrEqual(1112);
  });

  it("gives far apart players their own enemies and keeps the nearest when full", () => {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 1);
    const inboxes = [0, 1].map(() => {
      const inbox: Uint8Array[] = [];
      network.connect("client").onUnreliable((data) => inbox.push(data));
      return inbox;
    });
    network.advance(1);
    const [a, b] = [session.world.heroes[0]!, session.world.heroes[1]!];
    // Opposite ends of the arena, which is wider than the view radius.
    a.x = 12;
    b.x = ARENA_WIDTH - 12;
    b.y = a.y;
    for (let i = 0; i < 200; i++) session.world.enemies.push({ id: i, x: a.x + 200 - i, y: a.y });
    session.world.enemies.push({ id: 999, x: b.x, y: b.y });
    for (let t = 0; t < 3; t++) session.tick();
    network.advance(1);
    const [seenByA, seenByB] = inboxes.map((inbox) => decodeSnapshot(inbox[0]!)!.entities);
    const enemyIds = (list: typeof seenByA): number[] =>
      list!.filter((e) => e.kind === EntityKind.Enemy).map((e) => e.id);
    expect(seenByA!.filter((e) => e.kind === EntityKind.Hero)).toHaveLength(2);
    expect(enemyIds(seenByA)).toContain(199);
    expect(enemyIds(seenByA)).not.toContain(0);
    expect(enemyIds(seenByB)).toEqual([999]);
  });
});
