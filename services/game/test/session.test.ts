import { describe, expect, it } from "vitest";
import { Button, MAX_PLAYERS, MemoryNetwork, encodeInput } from "@couch-crawl/protocol";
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

  it("stops the hero when a player goes silent", () => {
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
