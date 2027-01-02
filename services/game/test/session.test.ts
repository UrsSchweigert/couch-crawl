import { Action, Missile, QUEST_HINT_TICKS, dummyEnemy, RunResult } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import {
  ALL_QUESTS,
  Button,
  EntityKind,
  HeroClass,
  MAX_PLAYERS,
  MAX_SNAPSHOT_BYTES,
  DEFAULT_REWARD,
  MAX_REWARD_LENGTH,
  MemoryNetwork,
  cleanName,
  decodeServerMessage,
  decodeSnapshot,
  facingAsSlot,
  encodeInput,
  encodeMessage,
  fromRuns,
  joinMessage,
  toRuns,
  type AdminCommand,
  type FloorState,
  type MemoryTransport,
  type ServerMessage,
} from "@couch-crawl/protocol";
import {
  AILMENT_TICKS,
  ARENA,
  Ailment,
  BELL_RADIUS,
  HELP_TICKS,
  Marked,
  inflict,
  ARENA_WIDTH,
  EnemyState,
  Shrine,
  FINAL_FLOOR,
  POTIONS_MOST,
  STAIR_TICKS,
  addHero,
  createWorld,
  generateFloor,
  lineOfSight,
  openWay,
  Ware,
  goDeeper,
  keeperSpot,
} from "@couch-crawl/sim";
import {
  AUTOPILOT_TICKS,
  JOIN_TIMEOUT_TICKS,
  MAX_QUEUED_INPUTS,
  STALE_INPUT_TICKS,
  Session,
} from "../src/session";

let tokens = 0;
const enemy = (id: number, x: number, y: number) => dummyEnemy(id, x, y);
const makeToken = (): string => `token-${++tokens}`;

const tokenOf = (welcome: ServerMessage | undefined): string =>
  (welcome as { token: string }).token;

/** A connected client that has asked to join, with what the server told it. */
function joined(network: MemoryNetwork, name = "", token?: string, takeover?: boolean) {
  const client: MemoryTransport = network.connect("client");
  const messages: ServerMessage[] = [];
  client.onReliable((text) => messages.push(decodeServerMessage(text)!));
  client.sendReliable(encodeMessage(joinMessage(name, token, takeover)));
  network.advance(1);
  const welcome = messages.find((m) => m.type === "welcome");
  return { client, messages, welcome };
}

function setup() {
  const network = new MemoryNetwork();
  const session = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
  const { client } = joined(network);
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

  it("ignores the admin role", () => {
    const { network, session } = setup();
    network.connect("admin");
    network.advance(1);
    expect(session.players.size).toBe(1);
    expect(session.world.heroes.filter(Boolean)).toHaveLength(1);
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
    for (let i = 0; i < MAX_PLAYERS; i++) extra.push(joined(network).client);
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
    session.world.enemies.push(enemy(1, own.x + 50, own.y), enemy(2, own.x + 5000, own.y));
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
    const session = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
    const sizes: number[] = [];
    for (let i = 0; i < MAX_PLAYERS; i++) {
      joined(network).client.onUnreliable((data) => sizes.push(data.byteLength));
    }
    network.advance(1);
    const hero = session.world.heroes[0]!;
    for (let i = 0; i < 100; i++) session.world.enemies.push(enemy(i, hero.x + i, hero.y));
    for (let t = 0; t < 3; t++) session.tick();
    network.advance(1);
    expect(sizes).toHaveLength(MAX_PLAYERS);
    // 12 header bytes and 110 entities of 10 bytes: nothing was left out.
    expect(sizes).toEqual(Array(MAX_PLAYERS).fill(1112));
    expect(MAX_SNAPSHOT_BYTES).toBeGreaterThanOrEqual(1112);
  });

  it("gives far apart players their own enemies and keeps the nearest when full", () => {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
    const inboxes = [0, 1].map(() => {
      const inbox: Uint8Array[] = [];
      joined(network).client.onUnreliable((data) => inbox.push(data));
      return inbox;
    });
    network.advance(1);
    const [a, b] = [session.world.heroes[0]!, session.world.heroes[1]!];
    // Opposite ends of the arena, which is wider than the view radius.
    a.x = 12;
    b.x = ARENA_WIDTH - 12;
    b.y = a.y;
    for (let i = 0; i < 200; i++) session.world.enemies.push(enemy(i, a.x + 200 - i, a.y));
    session.world.enemies.push(enemy(999, b.x, b.y));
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

describe("join and leave", () => {
  function session() {
    const network = new MemoryNetwork();
    return { network, session: new Session("TEST", network.server, 1, makeToken, "key", ARENA) };
  }
  const roster = (messages: ServerMessage[]) =>
    messages.filter((m) => m.type === "roster").at(-1)!.players;
  const run = (s: Session, network: MemoryNetwork, ticks: number): void => {
    for (let t = 0; t < ticks; t++) s.tick();
    network.advance(1);
  };

  it("names players, cleans the names and tells everyone who is there", () => {
    const { network } = session();
    const a = joined(network, "  Ada <b>  Lovelace the Great ");
    const b = joined(network, "");
    expect(a.welcome).toMatchObject({ slot: 0 });
    expect(roster(a.messages)).toEqual([
      { slot: 0, name: "Ada b Lovelace t", away: false, color: 0, muted: false, bot: false },
      { slot: 1, name: "Player 2", away: false, color: 1, muted: false, bot: false },
    ]);
    expect(roster(b.messages)).toEqual(roster(a.messages));
  });

  it("tells everybody whose boon is near its end, once for each step", () => {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
    const { messages } = joined(network);
    const hero = session.world.heroes.find(Boolean)!;
    const run = (ticks: number): number[] => {
      messages.length = 0;
      for (let i = 0; i < ticks; i++) session.tick();
      network.advance(5);
      return messages.flatMap((m) => (m.type === "party" ? m.heroes.map((row) => row[3]) : []));
    };
    run(10);
    hero.shrine = Shrine.Ember;
    hero.shrineTicks = 1200;
    expect(run(200)).toEqual([4]);
    expect(run(1100)).toEqual([3, 2, 1, 0]);
  });

  it("follows the party on autopilot for 30 seconds, then leaves", () => {
    const { network, session: s } = session();
    const a = joined(network);
    const b = joined(network, "Bo");
    const gone = s.world.heroes[1]!;
    gone.x = 100;
    gone.y = 100;
    b.client.close();
    network.advance(1);
    expect(roster(a.messages)[1]).toEqual({
      slot: 1,
      name: "Bo",
      away: true,
      color: 1,
      muted: false,
      bot: false,
    });
    const leader = s.world.heroes[0]!;
    run(s, network, 300);
    expect(Math.hypot(gone.x - leader.x, gone.y - leader.y)).toBeLessThan(65);
    run(s, network, AUTOPILOT_TICKS - 301);
    expect(s.world.heroes[1]).toBeDefined();
    run(s, network, 1);
    expect(s.world.heroes[1]).toBeUndefined();
    expect(roster(a.messages)).toHaveLength(1);
  });

  it("goes round slag on autopilot, over which one sees the party", () => {
    const network = new MemoryNetwork();
    const room = generateFloor(7, 11);
    const s = new Session("TEST", network.server, 1, makeToken, "key", room);
    joined(network);
    const b = joined(network, "Bo");
    const [leader, gone] = [s.world.heroes[0]!, s.world.heroes[1]!];
    s.world.spawnPacks = false;
    Object.assign(s.world.room, { traps: [] });
    // On either side of a runnel, away from the plate over it.
    const plate = room.bridges!.find((p) => {
      const sides = [-40, 40].map((dx) => ({ x: p.x + dx, y: p.y + 50 }));
      return (
        p.along === "x" &&
        lineOfSight(room, sides[0]!, sides[1]!) &&
        !openWay(room, sides[0]!, sides[1]!)
      );
    })!;
    Object.assign(leader, { x: plate.x + 120, y: plate.y + 50 });
    Object.assign(gone, { x: plate.x - 40, y: plate.y + 50 });
    b.client.close();
    network.advance(1);
    run(s, network, 300);
    expect(Math.hypot(gone.x - leader.x, gone.y - leader.y)).toBeLessThan(65);
  });

  it("restores the hero on rejoin, during autopilot and after having left", () => {
    const { network, session: s } = session();
    const a = joined(network, "Ada");
    const token = (a.welcome as { token: string }).token;
    s.world.heroes[0]!.x = 111;
    a.client.close();
    network.advance(1);
    const again = joined(network, "", token);
    expect(again.welcome).toMatchObject({ slot: 0, token });
    expect(s.world.heroes[0]!.x).toBe(111);
    expect(roster(again.messages)).toEqual([
      { slot: 0, name: "Ada", away: false, color: 0, muted: false, bot: false },
    ]);

    again.client.close();
    network.advance(1);
    run(s, network, AUTOPILOT_TICKS);
    expect(s.world.heroes[0]).toBeUndefined();
    expect(s.active).toBe(false);
    const late = joined(network, "", token);
    expect(late.welcome).toMatchObject({ slot: 0 });
    expect(s.world.heroes[0]!.x).toBe(111);
  });

  it("still has the chest of somebody who comes back after all had gone", () => {
    const { network, session: s } = session();
    const a = joined(network, "Ada");
    const token = (a.welcome as { token: string }).token;
    // Far off, so that it stays shut.
    s.world.chests.push({ x: 9999, y: 9999, owner: 0, wait: 0, opened: false });
    a.client.close();
    network.advance(1);
    run(s, network, AUTOPILOT_TICKS);
    expect(s.world.heroes[0]).toBeUndefined();
    expect(s.world.chests).toEqual([]);
    joined(network, "", token);
    expect(s.world.heroes[0]!.gear).toEqual([1, 0, 0]);
  });

  it("lets a reloaded tab replace its own connection, but not a second tab", () => {
    const { network, session: s } = session();
    const a = joined(network, "Ada");
    const token = (a.welcome as { token: string }).token;
    const second = joined(network, "Ada", token);
    expect(second.welcome).toMatchObject({ slot: 1 });
    const reload = joined(network, "Ada", token, true);
    network.advance(1);
    expect(reload.welcome).toMatchObject({ slot: 0 });
    expect(a.client.connected).toBe(false);
    expect(s.world.heroes.filter(Boolean)).toHaveLength(2);
  });

  it("gives no hero for a made-up token, an old version or silence", () => {
    const { network, session: s } = session();
    expect(joined(network, "", "guess").welcome).toMatchObject({ slot: 0 });
    const old = network.connect("client");
    const answers: string[] = [];
    old.onReliable((text) => answers.push(decodeServerMessage(text)!.type));
    old.sendReliable(JSON.stringify({ type: "join", version: 1, name: "x" }));
    network.advance(1);
    network.advance(1);
    expect(answers).toEqual(["outdated"]);
    const silent = network.connect("client");
    network.advance(1);
    run(s, network, JOIN_TIMEOUT_TICKS);
    network.advance(1);
    expect(silent.connected).toBe(false);
    expect(s.world.heroes.filter(Boolean)).toHaveLength(1);
  });

  it("restores a left hero's state in another slot, and nobody past ten", () => {
    const { network, session: s } = session();
    const a = joined(network);
    const token = (a.welcome as { token: string }).token;
    const hero = s.world.heroes[0]!;
    hero.health = 80;
    // Something close by, or the hero would rest and heal while on autopilot.
    s.world.enemies.push(dummyEnemy(1, hero.x, hero.y));
    a.client.close();
    network.advance(1);
    run(s, network, AUTOPILOT_TICKS);
    const newcomer = joined(network);
    expect(newcomer.welcome).toMatchObject({ slot: 0 });
    const back = joined(network, "", token);
    expect(back.welcome).toMatchObject({ slot: 1 });
    expect(s.world.heroes[1]).toMatchObject({ slot: 1, health: 80 });
    expect(roster(back.messages).map((p) => p.name)).toEqual(["Player 1", "Player 2"]);
    for (let i = 2; i < MAX_PLAYERS; i++) joined(network);
    expect(joined(network).messages).toEqual([{ type: "full" }]);
  });

  it("drops a newcomer in beside the party", () => {
    const { network, session: s } = session();
    joined(network);
    Object.assign(s.world.heroes[0]!, { x: 100, y: 120 });
    joined(network);
    expect(s.world.heroes[1]).toMatchObject({ x: 100, y: 120 });
  });
});

describe("team lead controls", () => {
  function session() {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
    return { network, session: s };
  }
  function admin(network: MemoryNetwork, key = "key") {
    const transport = network.connect("admin");
    const messages: ServerMessage[] = [];
    transport.onReliable((text) => messages.push(decodeServerMessage(text)!));
    transport.sendReliable(encodeMessage({ type: "auth", key }));
    network.advance(1);
    const send = (command: AdminCommand, slot?: number): void => {
      transport.sendReliable(
        encodeMessage({ type: "admin", command, ...(slot === undefined ? {} : { slot }) }),
      );
      network.advance(1);
    };
    return { transport, messages, send };
  }

  it("obeys only the owner", () => {
    const { network, session: s } = session();
    const thief = admin(network, "guess");
    expect(thief.messages).toEqual([{ type: "denied" }]);
    network.advance(1);
    expect(thief.transport.connected).toBe(false);
    const player = joined(network);
    player.client.sendReliable(encodeMessage({ type: "admin", command: "end" }));
    const silent = network.connect("admin");
    silent.sendReliable(encodeMessage({ type: "admin", command: "end" }));
    network.advance(1);
    expect(s.phase).toBe("lobby");
    expect(s.players.size).toBe(1);
  });

  it("does not start the run before the booked start, whatever is asked for", () => {
    let time = 0;
    const { network, session: s } = session();
    s.now = () => time;
    s.holdUntil(1000, "2027-01-05T10:00:00.000Z");
    const lead = admin(network);
    joined(network);
    for (const command of ["start", "restart", "retry", "resume"] as const) lead.send(command);
    s.checkTime();
    expect(s.phase).toBe("lobby");
    time = 1000;
    // Tapped before the clock was looked at.
    lead.send("start");
    expect(s.phase).toBe("running");
  });

  it("starts, pauses, resumes and restarts the run", () => {
    const { network, session: s } = session();
    const lead = admin(network);
    const player = joined(network);
    network.advance(1);
    expect(lead.messages).toContainEqual({
      type: "roster",
      players: [{ slot: 0, name: "Player 1", away: false, color: 0, muted: false, bot: false }],
    });
    s.world.heroes[0]!.health = 3;
    lead.send("start");
    expect(s.phase).toBe("running");
    expect(s.world.heroes[0]!.health).toBe(180);

    lead.send("pause");
    const { x } = s.world.heroes[0]!;
    player.client.sendUnreliable(
      new Uint8Array(encodeInput({ seq: 9, stickX: 1, stickY: 0, buttons: 0 })),
    );
    network.advance(1);
    const tick = s.world.tick;
    s.tick();
    expect(s.world.heroes[0]!.x).toBe(x);
    expect(s.world.tick).toBe(tick + 1);
    expect([...s.players.values()][0]!.appliedSeq).toBe(9);

    lead.send("resume");
    lead.send("restart");
    expect(s.phase).toBe("running");
    expect(s.world.tick).toBeGreaterThanOrEqual(tick);
    expect(s.world.heroes.filter(Boolean)).toHaveLength(1);
  });

  it("locks out newcomers but lets members come back", () => {
    const { network, session: s } = session();
    const lead = admin(network);
    const a = joined(network);
    lead.send("lock");
    expect(joined(network).messages).toEqual([{ type: "locked" }]);
    a.client.close();
    network.advance(1);
    expect(joined(network, "", tokenOf(a.welcome)).welcome).toMatchObject({ slot: 0 });
    lead.send("unlock");
    expect(joined(network).welcome).toMatchObject({ slot: 1 });
    expect(s.players.size).toBe(2);
  });

  it("removes a player for good, connected or away", () => {
    const { network, session: s } = session();
    const lead = admin(network);
    const a = joined(network);
    const b = joined(network);
    lead.send("remove", 0);
    network.advance(1);
    expect(a.messages.at(-1)).toEqual({ type: "removed" });
    expect(a.client.connected).toBe(false);
    expect(s.world.heroes[0]).toBeUndefined();
    expect(joined(network, "", tokenOf(a.welcome)).messages).toEqual([{ type: "removed" }]);

    b.client.close();
    network.advance(1);
    lead.send("remove", 1);
    expect(s.world.heroes[1]).toBeUndefined();
    expect(s.active).toBe(false);
  });

  it("ends the session for everyone", () => {
    const { network, session: s } = session();
    const lead = admin(network);
    const a = joined(network);
    lead.send("end");
    network.advance(1);
    expect(a.messages.at(-1)).toEqual({ type: "ended" });
    expect(a.client.connected).toBe(false);
    expect(lead.messages).toContainEqual({
      type: "state",
      phase: "ended",
      locked: false,
      shared: true,
      decorations: true,
      quests: ALL_QUESTS,
      pictures: "none",
      website: true,
    });
    lead.send("start");
    expect(s.phase).toBe("ended");
    expect(joined(network).messages).toEqual([{ type: "ended" }]);
  });

  it("shows how the run went to everybody at the end, and to who comes after it", () => {
    const { network, session: s } = session();
    const lead = admin(network);
    const a = joined(network, "Ada");
    lead.send("start");
    a.messages.length = 0;
    lead.send("end");
    network.advance(1);
    const ending = [
      expect.objectContaining({ type: "state", phase: "ended" }),
      { type: "roster", players: [expect.objectContaining({ slot: 0, name: "Ada" })] },
      expect.objectContaining({ type: "summary", won: false, awards: [[0, 6, 0]] }),
      { type: "ended" },
    ];
    expect(a.messages).toEqual(ending);
    // Reloaded, or opened for the first time.
    expect(joined(network, "", tokenOf(a.welcome)).messages).toEqual(ending);
    expect(joined(network, "Bob").messages).toEqual(ending);
    expect(s.players.size).toBe(0);
  });

  it("names the website at the end unless the lead has switched that off, also after the win", () => {
    const { network, session: s } = session();
    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    network.advance(1);
    const turn = (on: boolean, by = lead): void => {
      by.sendReliable(encodeMessage({ type: "website", on }));
      network.advance(1);
    };
    const command = (name: AdminCommand): void => {
      lead.sendReliable(encodeMessage({ type: "admin", command: name }));
      network.advance(1);
    };
    const told = (messages: ServerMessage[]) => messages.filter((m) => m.type === "state").at(-1);
    const a = joined(network, "Ada");
    expect(told(a.messages)).toMatchObject({ website: true });
    // Not for a player to decide.
    turn(false, a.client);
    expect(told(a.messages)).toMatchObject({ website: true });
    command("start");
    s.world.result = RunResult.Won;
    s.tick();
    network.advance(1);
    expect(told(a.messages)).toMatchObject({ phase: "over", website: true });
    turn(false);
    expect(told(a.messages)).toMatchObject({ phase: "over", website: false });
    command("end");
    expect(told(a.messages)).toMatchObject({ phase: "over", website: false });
    // Whoever opens the link afterwards.
    expect(told(joined(network, "Bob").messages)).toMatchObject({ website: false });
    command("restart");
    expect(told(joined(network, "Ada").messages)).toMatchObject({ phase: "lobby", website: false });
  });

  it("lets the lead take the end back while there is time", () => {
    const { network, session: s } = session();
    let clock = 0;
    s.now = () => clock;
    s.closeBy(1000);
    const lead = admin(network);
    joined(network, "Ada");
    lead.send("start");
    lead.send("lock");
    lead.send("end");
    lead.send("restart");
    expect([s.phase, s.locked]).toEqual(["lobby", false]);
    expect(joined(network, "Ada").welcome).toBeDefined();
    lead.send("start");
    expect(s.phase).toBe("running");
    lead.send("end");
    clock = 1000;
    lead.send("restart");
    expect(s.phase).toBe("ended");
  });

  it("stays ended when the booking is gone, also if the lead had ended it before", () => {
    for (const endedBefore of [false, true]) {
      const { network, session: s } = session();
      s.closeBy(1000 * 1000);
      const lead = admin(network);
      if (endedBefore) lead.send("end");
      s.cancel();
      network.advance(1);
      // The controls offer nothing where no time is left.
      expect(lead.messages.at(-1)).toEqual({ type: "timeLeft", seconds: 0 });
      lead.send("restart");
      expect(s.phase).toBe("ended");
    }
  });

  it("restarts with away players in place and forgets the state of those gone", () => {
    const { network, session: s } = session();
    const lead = admin(network);
    const a = joined(network);
    const b = joined(network);
    lead.send("start");
    s.world.heroes[0]!.health = 3;
    a.client.close();
    network.advance(1);
    for (let t = 0; t < AUTOPILOT_TICKS; t++) s.tick();
    b.client.close();
    network.advance(1);
    lead.send("restart");
    expect(s.world.heroes[0]).toBeUndefined();
    expect(s.world.heroes[1]).toBeDefined();
    expect(joined(network, "", tokenOf(a.welcome)).welcome).toMatchObject({ slot: 0 });
    expect(s.world.heroes[0]!.health).toBe(180);
  });

  it.each([
    ["the same floor with what they left with", 0, 1],
    ["a deeper floor with the potions of its camp", 1, POTIONS_MOST],
  ])("lets somebody back in on %s", (_, down, potions) => {
    const { network, session: s } = session();
    s.world.room = { ...generateFloor(5, 2), traps: [] };
    s.world.deepest = 2;
    joined(network);
    const b = joined(network);
    expect(s.world.heroes[1]!.potions).toBe(POTIONS_MOST);
    s.world.heroes[1]!.potions = 1;
    b.client.close();
    network.advance(1);
    for (let t = 0; t < AUTOPILOT_TICKS; t++) s.tick();
    expect(s.world.heroes[1]).toBeUndefined();
    if (down) {
      s.world.room = { ...generateFloor(6, 3), traps: [] };
      s.world.deepest = 3;
    }
    expect(joined(network, "", tokenOf(b.welcome)).welcome).toMatchObject({ slot: 1 });
    expect(s.world.heroes[1]!.potions).toBe(potions);
  });
});

describe("own state and actions", () => {
  it("tells a player on change only, also a newcomer during a pause", () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
    const own = (messages: ServerMessage[]) => messages.filter((m) => m.type === "self");
    const run = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) s.tick();
      network.advance(1);
    };
    const a = joined(network);
    run(60);
    expect(own(a.messages)).toEqual([
      {
        type: "self",
        resource: 100,
        ready: [0, 0, 0, 0, 0, 0, 0],
        potions: 2,
        running: [0, 0],
        stealthUntil: 0,
        windUntil: 0,
        boons: Array(19).fill(0),
        offer: [],
        picked: -1,
        gear: [0, 0, 0],
        speed: 100,
        shrine: 0,
        shrineUntil: 0,
        ailmentUntil: 0,
      },
    ]);
    s.phase = "paused";
    const b = joined(network);
    run(30);
    expect(own(b.messages)).toHaveLength(1);
    expect(own(a.messages)).toHaveLength(1);
  });

  it("sends the action, the dodge before any other", () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
    const inbox: Uint8Array[] = [];
    joined(network).client.onUnreliable((data) => inbox.push(data));
    const hero = s.world.heroes[0]!;
    const sent = (): number => {
      for (let t = 0; t < 3; t++) s.tick();
      network.advance(1);
      return decodeSnapshot(inbox.at(-1)!)!.entities[0]!.action;
    };
    Object.assign(hero, { action: Action.Swing, actionTicks: 20 });
    expect(sent()).toBe(Action.Swing);
    hero.dodgeTicks = 9;
    expect(sent()).toBe(Action.Dodge);
  });
});

describe("classes", () => {
  const surface = () => {
    const network = new MemoryNetwork();
    return { network, s: new Session("TEST", network.server, 1, makeToken, "key") };
  };
  const classes = (s: Session) => s.world.heroes.filter((h) => !!h).map((h) => h.heroClass);

  it("gives each role in turn to who does not choose, and the chosen class to who does", () => {
    const { network, s } = surface();
    for (let i = 0; i < 9; i++) joined(network);
    const given = classes(s);
    expect(given.map((c) => Math.min(c, 2))).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2]);
    // For the damage each of the three, in the order of this run.
    expect([given[2], given[5], given[8]].sort()).toEqual([2, 3, 4]);
    const client = network.connect("client");
    client.sendReliable(encodeMessage(joinMessage("", undefined, undefined, HeroClass.Ranger)));
    network.advance(1);
    expect(classes(s)[9]).toBe(HeroClass.Ranger);
  });

  it("gives who does not choose what the party has the fewest of", () => {
    const { network, s } = surface();
    for (const heroClass of [HeroClass.Warrior, HeroClass.Warrior, HeroClass.Ranger]) {
      const client = network.connect("client");
      client.sendReliable(encodeMessage(joinMessage("", undefined, undefined, heroClass)));
      network.advance(1);
    }
    joined(network);
    expect(classes(s)[3]).toBe(HeroClass.Cleric);
  });

  it("changes on the surface only, and keeps the choice for the next run", () => {
    const { network, s } = surface();
    const { client } = joined(network);
    const wish = (heroClass: 0 | 1 | 2): void => {
      client.sendReliable(encodeMessage({ type: "class", heroClass }));
      network.advance(1);
    };
    wish(HeroClass.Cleric);
    expect(s.world.heroes[0]).toMatchObject({ heroClass: HeroClass.Cleric, health: 85 });
    client.sendReliable('{"type":"class","heroClass":7}');
    s.world.room.level = 1;
    wish(HeroClass.Ranger);
    expect(classes(s)).toEqual([HeroClass.Cleric]);
    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    lead.sendReliable(encodeMessage({ type: "admin", command: "start" }));
    network.advance(1);
    expect(classes(s)).toEqual([HeroClass.Cleric]);
  });

  it("tells everybody the class, Stealth, bolts and circles", () => {
    const { network, s } = surface();
    const inbox: Uint8Array[] = [];
    const { client, messages } = joined(network);
    client.onUnreliable((data) => inbox.push(data));
    const hero = s.world.heroes[0]!;
    Object.assign(hero, { heroClass: HeroClass.Ranger, stealthTicks: 500, gear: [5, 3, 0] });
    const at = { x: hero.x, y: hero.y };
    s.world.bolts.push({
      id: 900,
      kind: Missile.Arrow,
      ...at,
      dx: 0,
      dy: 1,
      ticks: 99,
      damage: 1,
      owner: 0,
    });
    s.world.zones.push({
      id: 901,
      kind: Missile.Circle,
      ...at,
      ticks: 153,
      total: 306,
      radius: 90,
      might: 100,
      owner: 0,
    });
    for (let t = 0; t < 3; t++) s.tick();
    network.advance(1);
    const { entities, tick } = decodeSnapshot(inbox.at(-1)!)!;
    expect(entities[0]).toMatchObject({ id: 0, variant: HeroClass.Ranger, hidden: true });
    expect(entities[0]!.looks).toEqual([2, 1]);
    expect(entities[1]).toMatchObject({ id: 901, action: Missile.Circle, health: 125, radius: 90 });
    expect(entities[2]).toMatchObject({ id: 900, action: Missile.Arrow, health: 2 });
    expect(entities[2]!.facing).toBeCloseTo(Math.PI / 2, 2);
    const self = messages.filter((m) => m.type === "self").at(-1)!;
    expect(self.stealthUntil).toBe(tick + 497);
  });
});

describe("ailments and the bell", () => {
  it("go out in the snapshot, with the time left for their hero alone", () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
    const inbox: Uint8Array[] = [];
    const { client, messages } = joined(network);
    client.onUnreliable((data) => inbox.push(data));
    joined(network);
    const [ada, bo] = s.world.heroes;
    Object.assign(ada!, { x: 100, y: 100 });
    Object.assign(bo!, { x: 500, y: 100 });
    inflict(ada!, Ailment.Snuffed);
    bo!.slowTicks = 100;
    const shot = { fuse: 180, targetSlot: 1, power: 100, radius: BELL_RADIUS };
    s.world.shots.push({ id: 900, x: 500, y: 100, bell: true, ...shot });
    s.world.shots.push({ ...shot, id: 901, x: 300, y: 300, ailment: Ailment.Snuffed });
    const told = () => messages.flatMap((m) => (m.type === "self" ? [m.ailmentUntil] : []));
    const until = s.world.tick + AILMENT_TICKS[Ailment.Snuffed]!;
    for (let t = 0; t < 30; t++) s.tick();
    network.advance(1);
    const { entities } = decodeSnapshot(inbox.at(-1)!)!;
    expect(entities[0]).toMatchObject({ id: 0, ailment: Ailment.Snuffed });
    expect([entities[0]!.slowed, entities[1]!.slowed]).toEqual([undefined, true]);
    const bell = entities.find((e) => e.id === 900)!;
    expect([bell.action, facingAsSlot(bell.facing)]).toEqual([Marked.Bell, 1]);
    expect(entities.find((e) => e.id === 901)!.action).toBe(Marked.Smoke);
    // Once, and not with every tick.
    expect(told()).toEqual([until]);
    // Somebody comes to help, and then it is gone.
    Object.assign(bo!, { x: 130 });
    const last = () => decodeSnapshot(inbox.at(-1)!)!.entities[0]!;
    for (let t = 0; t < 30; t++) s.tick();
    network.advance(1);
    expect(last().helped).toBe(true);
    for (let t = 0; t < HELP_TICKS; t++) s.tick();
    network.advance(1);
    expect([last().helped, last().ailment, told().at(-1)]).toEqual([undefined, undefined, 0]);
  });
});

describe("decoding own state", () => {
  it("rejects anything but seven ready ticks, two that run and a few potions", () => {
    const rest =
      '"stealthUntil":0,"windUntil":0,"boons":[0,1],"offer":[],"picked":-1,"gear":[0,3,1],"speed":105,"shrine":0,"shrineUntil":0,"ailmentUntil":7,"potions":3,"running":[0,9]';
    const good = `{"type":"self","resource":3,"ready":[1,2,3,4,5,6,7],${rest}}`;
    expect(decodeServerMessage(good)).toEqual(JSON.parse(good));
    for (const bad of [
      '"ready":[1]',
      '"ready":[1,2,3,4,5]',
      '"ready":[1,2,3,4,5,6,"7"]',
      '"ready":7',
    ]) {
      expect(decodeServerMessage(`{"type":"self","resource":3,${rest},${bad}}`)).toBeUndefined();
    }
    for (const bad of ['"potions":-1', '"potions":10', '"running":[1]', '"running":[1,"2"]']) {
      expect(decodeServerMessage(good.replace("}", `,${bad}}`))).toBeUndefined();
    }
  });
});

describe("names and colours", () => {
  const setup = () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", generateFloor(1, 0));
    const a = joined(network, "Ada");
    const b = joined(network, "Bo");
    const players = () => {
      network.advance(1);
      const { players } = a.messages.filter((m) => m.type === "roster").at(-1)!;
      return players.map((p) => [p.name, p.color]);
    };
    return { s, a, b, network, players };
  };

  it("are changed on the surface, but nobody gets the colour of another", () => {
    const { s, a, b, players } = setup();
    b.client.sendReliable(encodeMessage({ type: "profile", color: 12, name: "Bob" }));
    expect(players()).toEqual([
      ["Ada", 0],
      ["Bob", 12],
    ]);
    a.client.sendReliable(encodeMessage({ type: "profile", color: 12 }));
    expect(players()[0]).toEqual(["Ada", 0]);
    s.world.room.level = 1;
    a.client.sendReliable(encodeMessage({ type: "profile", color: 3, name: "Eve" }));
    expect(players()[0]).toEqual(["Ada", 0]);
  });

  it("take only a number of the palette and a short plain name", () => {
    const { a, players } = setup();
    for (const color of ["16", "-1", "1.5", '"3"', '"#ff0000"', "null"]) {
      a.client.sendReliable(`{"type":"profile","color":${color}}`);
    }
    expect(players()[0]).toEqual(["Ada", 0]);
    const name = `<b>${"x".repeat(50)}`;
    a.client.sendReliable(encodeMessage({ type: "profile", name }));
    expect(players()[0]).toEqual([cleanName(name), 0]);
    expect(cleanName(name)).not.toMatch(/[<>]/);
    expect(cleanName(name).length).toBeLessThanOrEqual(16);
  });

  it("gives the wished colour on joining, or the next free one", () => {
    const { network, players } = setup();
    for (const name of ["Cy", "Di"]) {
      const client = network.connect("client");
      client.sendReliable(encodeMessage(joinMessage(name, undefined, false, undefined, 14)));
    }
    expect(players().slice(2)).toEqual([
      ["Cy", 14],
      ["Di", 15],
    ]);
  });
});

describe("a boss's introduction in a session", () => {
  function reached() {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", generateFloor(4, 3));
    s.spawnPacks = true;
    s.intros = 1;
    const lead = network.connect("admin");
    const told: ServerMessage[] = [];
    lead.onReliable((text) => told.push(decodeServerMessage(text)!));
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    const player = joined(network);
    const send = (command: AdminCommand): void => {
      lead.sendReliable(encodeMessage({ type: "admin", command }));
      network.advance(1);
    };
    const run = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) s.tick();
      network.advance(1);
    };
    send("start");
    run(3);
    Object.assign(s.world.heroes[0]!, { x: s.world.room.arena!.x, y: s.world.room.arena!.y + 150 });
    run(3);
    const ends = (): number =>
      (player.messages.filter((m) => m.type === "floor").at(-1) as { intro: number }).intro;
    const progress = () => told.filter((m) => m.type === "progress").at(-1);
    return { network, s, player, send, run, ends, progress };
  }

  it("is told to everybody with its end, and to the lead", () => {
    const { s, run, ends, progress } = reached();
    expect(s.world.introTicks).toBeGreaterThan(0);
    expect(ends()).toBe(s.world.tick + s.world.introTicks);
    expect(progress()).toMatchObject({ intro: s.world.room.arena!.bosses[0] });
    run(s.world.introTicks + 3);
    expect(ends()).toBe(0);
    expect(progress()).toMatchObject({ intro: 0 });
  });

  it("is ended by the lead for everybody, and by nobody else", () => {
    const { network, s, player, send, run, ends } = reached();
    player.client.sendReliable(encodeMessage({ type: "admin", command: "skip" }));
    network.advance(1);
    run(3);
    expect(s.world.introTicks).toBeGreaterThan(0);
    send("skip");
    expect(s.world.introTicks).toBe(0);
    run(3);
    expect(ends()).toBe(0);
  });

  it("stands still in a pause, in which it can be skipped too", () => {
    const { s, send, run, ends } = reached();
    send("pause");
    const left = s.world.introTicks;
    run(60);
    expect(s.world.introTicks).toBe(left);
    send("resume");
    // Told at once: until then it would seem to have run on.
    expect(ends()).toBe(s.world.tick + left);
    send("pause");
    send("skip");
    run(3);
    expect(ends()).toBe(0);
    expect(s.phase).toBe("paused");
  });
});

describe("the quest marks on the map", () => {
  it("are told to the players once the party has been ten minutes on the floor", () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", generateFloor(1, 1));
    const a = joined(network);
    s.phase = "running";
    const run = (): void => {
      for (let t = 0; t < 3; t++) s.tick();
      network.advance(1);
    };
    const told = (): boolean =>
      (a.messages.filter((m) => m.type === "floor").at(-1) as { questMarks: boolean }).questMarks;
    s.world.floorTicks[1] = QUEST_HINT_TICKS - 30;
    run();
    expect(told()).toBe(false);
    s.world.floorTicks[1] = QUEST_HINT_TICKS;
    run();
    expect(told()).toBe(true);
  });
});

describe("a camp in a session", () => {
  it("waits for everybody's choice, and gives late and returning players theirs", () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", generateFloor(1, 1));
    const a = joined(network);
    const b = joined(network);
    s.phase = "running";
    s.world.spawnPacks = true;
    const run = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) s.tick();
      network.advance(1);
    };
    const { x, y } = s.world.room.exit!;
    for (const hero of s.world.heroes) if (hero) Object.assign(hero, { x, y, ready: true });
    run(STAIR_TICKS + 4);
    expect(s.world.campTicks).toBeGreaterThan(0);
    const floor = a.messages.filter((m) => m.type === "floor").at(-1)!;
    expect(floor).toMatchObject({ level: 2, camp: s.world.tick + s.world.campTicks });
    const self = a.messages.filter((m) => m.type === "self").at(-1)!;
    expect(self.offer).toHaveLength(3);
    a.client.sendReliable('{"type":"boon","index":7}');
    a.client.sendReliable(encodeMessage({ type: "boon", index: 2 }));
    network.advance(1);
    expect(s.world.heroes[0]!.boons[self.offer[2]!]).toBe(1);
    // One who comes now does not hold the others up.
    joined(network);
    run(3);
    expect(s.world.campTicks).toBeGreaterThan(0);
    const token = (b.welcome as { token: string }).token;
    b.client.close();
    network.advance(1);
    run(3);
    expect(s.world.campTicks).toBe(0);
    const held = [...s.world.heroes[1]!.boons];
    run(AUTOPILOT_TICKS);
    // The party has gone on without them.
    s.world.deepest = 3;
    s.world.room.seed = 77;
    joined(network, "", token);
    const back = s.world.heroes[1]!.boons;
    expect(back.reduce((sum, n) => sum + n)).toBe(2);
    expect(back.every((n, i) => n >= held[i]!)).toBe(true);
    expect(s.world.heroes[2]!.boons.reduce((sum, n) => sum + n)).toBe(1);
  });

  it("sells what the party agrees on, but not in a pause", () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", generateFloor(1, 1));
    const players = [joined(network), joined(network), joined(network)];
    const [a, b, c] = players;
    s.phase = "running";
    s.world.spawnPacks = true;
    s.world.gold = 100;
    const run = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) s.tick();
      network.advance(1);
    };
    const { x, y } = s.world.room.exit!;
    for (const hero of s.world.heroes) if (hero) Object.assign(hero, { x, y, ready: true });
    run(STAIR_TICKS + 4);
    const soup = { type: "shop", ware: 0, target: -1 } as const;
    const send = (from: typeof a, act: "propose" | "yes" | "done"): void => {
      from!.client.sendReliable(encodeMessage({ ...soup, act }));
      network.advance(1);
      run(3);
    };
    const told = () => b!.messages.filter((m) => m.type === "floor").at(-1)!;
    s.phase = "paused";
    send(a, "propose");
    expect(s.world.proposals).toEqual([]);
    s.phase = "running";
    send(a, "propose");
    expect(told()).toMatchObject({ gold: 100, shop: { proposals: [[0, 0, -1, 1]], needed: 2 } });
    // The one who proposed it drops out: their yes no longer counts.
    a!.client.close();
    network.advance(1);
    run(3);
    send(b, "yes");
    expect(told()).toMatchObject({ gold: 100, shop: { proposals: [[0, 0, -1, 2]] } });
    send(c, "yes");
    expect(told()).toMatchObject({ gold: 35, shop: { proposals: [], bought: [[0, -1, 65]] } });
    for (const player of [b, c]) {
      player!.client.sendReliable(encodeMessage({ type: "boon", index: 0 }));
      send(player, "done");
    }
    expect(s.world.campTicks).toBe(0);
    expect(told().shop).toMatchObject({ offers: [], bought: [[0, -1, 65]] });
  });
});

describe("the floorkeeper in a session", () => {
  it("sells the map of the floor by majority to a party with one player there, once", () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", generateFloor(1, 1));
    const [a, b, c] = [joined(network), joined(network), joined(network)];
    s.phase = "running";
    s.world.spawnPacks = true;
    s.world.packsSpawned = s.world.packsSpawned.map(() => true);
    s.world.gold = 95;
    const run = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) s.tick();
      network.advance(1);
    };
    const send = (from: typeof a, act: "propose" | "yes", ware: number = Ware.FloorMap): void => {
      const message = { type: "shop", act, ware, target: -1 } as const;
      from.client.sendReliable(encodeMessage(message));
      network.advance(1);
      run(3);
    };
    const told = () =>
      b.messages.filter((m) => m.type === "floor").at(-1) as FloorState & { type: "floor" };
    run(3);
    expect(told()).toMatchObject({ floorMap: false, questMarks: false, shop: { offers: [] } });
    send(a, "propose");
    expect(s.world.proposals).toEqual([]);
    Object.assign(s.world.heroes[0]!, keeperSpot(s.world.room));
    run(3);
    expect(told().shop).toMatchObject({
      offers: [
        [Ware.FloorMap, -1, 10, -1, 0],
        [Ware.NextMap, -1, 10, -1, 0],
      ],
      needed: 2,
    });
    send(a, "propose");
    expect(told()).toMatchObject({
      ...{ gold: 95, floorMap: false },
      shop: { proposals: [[Ware.FloorMap, 0, -1, 1]] },
    });
    send(b, "yes");
    send(c, "yes");
    send(a, "propose");
    expect(told()).toMatchObject({
      ...{ gold: 85, floorMap: true, questMarks: true, secret: { hint: true } },
      shop: {
        offers: [[Ware.NextMap, -1, 9, -1, 0]],
        ...{ proposals: [], bought: [[Ware.FloorMap, -1, 10]] },
      },
    });
    // The next floor's by a vote of its own, and there its marks are told from the start.
    send(a, "propose", Ware.NextMap);
    send(c, "yes", Ware.NextMap);
    send(c, "yes", Ware.NextMap);
    expect(told()).toMatchObject({ gold: 76, shop: { offers: [], proposals: [] } });
    Object.assign(s.world, { travel: 1, clearedTicks: 1 });
    run(3);
    expect(told()).toMatchObject({
      ...{ level: 2, floorMap: true, questMarks: true, secret: { hint: true } },
    });
  });
});

describe("packs in a session", () => {
  it("come only once started, freeze in a pause and start over on restart", () => {
    const network = new MemoryNetwork();
    const room = { ...ARENA, packs: [{ x: 200, y: 110, kind: "swarm" as const }] };
    const s = new Session("TEST", network.server, 1, makeToken, "key", room);
    s.spawnPacks = true;
    const inbox: Uint8Array[] = [];
    joined(network).client.onUnreliable((data) => inbox.push(data));
    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    network.advance(1);
    const send = (command: AdminCommand): void => {
      lead.sendReliable(encodeMessage({ type: "admin", command }));
      network.advance(1);
    };
    const run = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) s.tick();
    };
    run(400);
    expect(s.world.enemies).toHaveLength(0);
    send("start");
    run(200);
    expect(s.world.enemies.length).toBeGreaterThan(0);

    send("pause");
    const frozen = JSON.stringify([s.world.enemies, s.world.shots]);
    run(100);
    expect(JSON.stringify([s.world.enemies, s.world.shots])).toBe(frozen);

    send("resume");
    send("restart");
    expect(s.world.enemies).toHaveLength(0);
    run(200);
    expect(s.world.enemies.length).toBeGreaterThan(0);
  });

  it("sends shots and enemies the way the client reads them", () => {
    const network = new MemoryNetwork();
    const s = new Session("TEST", network.server, 1, makeToken, "key", ARENA);
    const inbox: Uint8Array[] = [];
    joined(network).client.onUnreliable((data) => inbox.push(data));
    const hero = s.world.heroes[0]!;
    s.world.shots.push({ id: 7, x: hero.x, y: hero.y, fuse: 50, targetSlot: 0, power: 100 });
    for (let i = 0; i < 100; i++) {
      s.world.enemies.push(dummyEnemy(100 + i, hero.x + i, hero.y));
    }
    Object.assign(s.world.enemies[0]!, {
      type: 3,
      health: 18,
      facingX: 0,
      facingY: 1,
      state: 2,
      stateTicks: 99,
    });
    for (let t = 0; t < 3; t++) s.tick();
    network.advance(1);
    const { entities } = decodeSnapshot(inbox.at(-1)!)!;
    expect(entities).toHaveLength(102);
    expect(entities[1]).toMatchObject({ kind: EntityKind.Projectile, id: 7, health: 47 });
    expect(entities[2]).toMatchObject({ id: 100, variant: 3, health: 128, action: 2 });
    expect(entities[2]!.facing).toBeCloseTo(Math.PI / 2, 2);
  });
});

describe("self state in a pause", () => {
  it("is not sent again while a cooldown stands still", () => {
    const { network, session, client } = setup();
    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    network.advance(1);
    const run = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) session.tick();
      network.advance(1);
    };
    lead.sendReliable(encodeMessage({ type: "admin", command: "start" }));
    network.advance(1);
    session.world.heroes[0]!.potionCooldown = 900;
    run(6);
    lead.sendReliable(encodeMessage({ type: "admin", command: "pause" }));
    network.advance(1);
    let told = 0;
    client.onReliable((text) => {
      if (decodeServerMessage(text)?.type === "self") told++;
    });
    run(30);
    expect(told).toBe(0);
  });
});

describe("a run that is over", () => {
  it("tells everyone and starts again on the lead's restart", () => {
    const { network, session, client } = setup();
    let phase = "";
    let summary: ServerMessage | undefined;
    client.onReliable((text) => {
      const message = decodeServerMessage(text);
      if (message?.type === "state") phase = message.phase;
      if (message?.type === "summary") summary = message;
    });
    const lead = network.connect("admin");
    const admin = (command: "start" | "restart"): void => {
      lead.sendReliable(encodeMessage({ type: "admin", command }));
      network.advance(1);
    };
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    network.advance(1);
    admin("start");
    session.world.spawnPacks = true;
    // Alone a hero gets up once a floor, so it takes two falls.
    session.world.heroes[0]!.health = 0;
    session.tick();
    expect(session.phase).toBe("running");
    session.world.heroes[0]!.secondWindUsed = true;
    session.tick();
    network.advance(1);
    expect(phase).toBe("over");
    expect(summary).toMatchObject({ won: false, floor: 1, awards: [[0, 5, expect.any(Number)]] });
    admin("restart");
    expect(phase).toBe("running");
    expect(session.world.result).toBe(0);
  });
});

describe("the explored floor", () => {
  const told = (messages: ServerMessage[]) => messages.filter((m) => m.type === "explored");
  const squares = (messages: ServerMessage[]): number[] =>
    told(messages)
      .flatMap((m) => fromRuns(m.runs))
      .sort((a, b) => a - b);

  it("is sent bit by bit, and whole to a late joiner", () => {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 1, makeToken, "key", generateFloor(5));
    const ticks = (n: number): void => {
      for (let i = 0; i < n; i++) {
        session.tick();
        network.advance(1);
      }
    };
    const early = joined(network);
    ticks(30);
    const { world } = session;
    const first = told(early.messages).length;
    expect(first).toBeGreaterThan(0);
    // Nothing new, nothing sent.
    ticks(60);
    expect(told(early.messages)).toHaveLength(first);

    const { x, y } = world.room.exit!;
    Object.assign(world.heroes[0]!, { x, y });
    ticks(30);
    expect(
      told(early.messages)
        .slice(1)
        .every((m) => !m.all),
    ).toBe(true);
    const late = joined(network);
    ticks(30);
    const all = [...world.explored].sort((a, b) => a - b);
    expect(squares(early.messages)).toEqual(all);
    expect(told(late.messages)[0]!.all).toBe(true);
    expect(squares(late.messages)).toEqual(all);
  });

  it("is rejected when malformed", () => {
    const decode = (m: object) => decodeServerMessage(JSON.stringify({ type: "explored", ...m }));
    expect(decode({ seed: 1, all: true, runs: [4, 2] })).toBeDefined();
    expect(decode({ seed: 1, runs: [4, 2] })).toBeUndefined();
    expect(decode({ seed: 1, all: true, runs: [4] })).toBeUndefined();
    expect(decode({ seed: 1, all: true, runs: [4, 1e9] })).toBeUndefined();
    expect(toRuns([7, 3, 4, 5])).toEqual([3, 3, 7, 1]);
    expect(fromRuns([3, 3, 7, 1])).toEqual([3, 4, 5, 7]);
  });
});

describe("the last hall", () => {
  function hall() {
    const network = new MemoryNetwork();
    const room = generateFloor(5, FINAL_FLOOR);
    const session = new Session("TEST", network.server, 5, makeToken, "key", room);
    session.spawnPacks = true;
    session.puzzle = 3;
    const { messages } = joined(network, "Ada");
    const lead = network.connect("admin");
    const told: ServerMessage[] = [];
    lead.onReliable((text) => told.push(decodeServerMessage(text)!));
    const send = (message: Parameters<typeof encodeMessage>[0]): void => {
      lead.sendReliable(encodeMessage(message));
      network.advance(1);
      network.advance(1);
    };
    const run = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) {
        session.tick();
        network.advance(1);
      }
    };
    send({ type: "auth", key: "key" });
    send({ type: "admin", command: "start" });
    const win = (): void => {
      const { world } = session;
      Object.assign(world.heroes[0]!, { x: 380, y: 480, health: 100 });
      run(3);
      const king = world.enemies.find((e) => e.id === world.bosses[0]!.id)!;
      Object.assign(king, { state: EnemyState.Walk, health: 0 });
      run(3);
    };
    const summary = () => messages.filter((m) => m.type === "summary").at(-1);
    return { network, session, messages, told, send, run, win, summary };
  }

  it("tells the players the puzzle, and only on a change", () => {
    const { session, messages, run } = hall();
    Object.assign(session.world.heroes[0]!, { x: 380, y: 480 });
    run(12);
    const states = messages.filter((m) => m.type === "hall");
    expect(states).toHaveLength(1);
    expect(states[0]).toMatchObject({ puzzle: 3, round: 1, until: 0, done: 0, need: 2 });
  });

  it("says no more about the puzzle once he is beaten", () => {
    const { session, messages, run, win } = hall();
    Object.assign(session.world.heroes[0]!, { x: 380, y: 480 });
    run(6);
    session.world.bosses[0]!.hall!.window = 500;
    win();
    const before = messages.length;
    run(120);
    expect(messages.slice(before).filter((m) => m.type === "hall")).toHaveLength(0);
  });

  it("takes the puzzle off the pages once he has fallen before others", () => {
    const { network, session, messages, run } = hall();
    const { world } = session;
    world.room.arena!.bosses = [10, 13];
    Object.assign(world.heroes[0]!, { x: 380, y: 480 });
    run(12);
    const told = () => messages.filter((m) => m.type === "hall");
    expect(told().at(-1)).toMatchObject({ puzzle: 3 });
    const king = world.enemies.find((e) => e.type === 13)!;
    Object.assign(king, { state: EnemyState.Walk, health: 0 });
    run(30);
    expect([session.phase, told().length]).toEqual(["running", 2]);
    expect(told().at(-1)).toMatchObject({ puzzle: 0, plates: [], embers: [], hands: [] });
    // Whoever comes back with an old page hears it too.
    const { messages: late } = joined(network, "Bo");
    run(6);
    expect(late.filter((m) => m.type === "hall").at(-1)).toMatchObject({ puzzle: 0 });
  });

  it("stays lost if the King falls once everybody is down", () => {
    const { network, session, told, run, summary } = hall();
    const { world } = session;
    Object.assign(world.heroes[0]!, { x: 380, y: 480 });
    run(6);
    Object.assign(world.heroes[0]!, { health: 0, secondWindUsed: true });
    run(1);
    expect([session.phase, world.result]).toEqual(["over", RunResult.Wiped]);
    const king = world.enemies.find((e) => e.id === world.bosses[0]!.id)!;
    Object.assign(king, { state: EnemyState.Walk, health: 0 });
    run(30);
    const { messages: late } = joined(network, "Bo");
    run(6);
    expect(late.find((m) => m.type === "summary")).toMatchObject({ won: false, bosses: 3 });
    expect(summary()).toMatchObject({ won: false, bosses: 3 });
    expect(told.filter((m) => m.type === "progress").at(-1)).toMatchObject({ bosses: 3, retry: 0 });
  });

  it("leads on to the Foundry, where everybody waits until it is loaded", () => {
    const { session, messages, run, win } = hall();
    win();
    const { world } = session;
    const seed = world.room.seed! + 1;
    expect(world.result).toBe(RunResult.Won);
    expect(goDeeper(world)).toBe(true);
    run(200);
    expect(world.room).toMatchObject({ level: 11, seed });
    expect(messages.filter((m) => m.type === "floor").at(-1)).toMatchObject({ level: 11, seed });
    expect(world.campTicks).toBeGreaterThan(0);
    world.campTicks = 1;
    run(300);
    expect(world.loadTicks).toBeGreaterThan(0);
  });

  it("keeps the reward from the players until they have won", () => {
    const { messages, told, send, run, win, summary } = hall();
    send({ type: "reward", text: `  <b>Pizza</b>\n\u202e for\u0000 all ${"!".repeat(200)}` });
    const { text } = told.filter((m) => m.type === "reward").at(-1)!;
    expect(text.startsWith("<b>Pizza</b> for all !!!")).toBe(true);
    expect([...text]).toHaveLength(MAX_REWARD_LENGTH);
    run(6);
    expect(JSON.stringify(messages)).not.toContain("Pizza");
    win();
    expect(summary()).toMatchObject({ won: true, reward: text });
    // Won is won: no other promise afterwards. The next run may have another.
    send({ type: "reward", text: "Nothing" });
    expect(told.filter((m) => m.type === "reward").at(-1)!.text).toBe(text);
    send({ type: "admin", command: "restart" });
    win();
    expect(summary()).toMatchObject({ reward: text });
  });

  it("shows the run that was won at the end, whatever came after it", () => {
    const { messages, send, run, win } = hall();
    send({ type: "reward", text: "Pizza" });
    win();
    send({ type: "admin", command: "restart" });
    run(6);
    messages.length = 0;
    send({ type: "admin", command: "end" });
    expect(messages.slice(-4)).toEqual([
      expect.objectContaining({ type: "state", phase: "over" }),
      { type: "roster", players: [expect.objectContaining({ name: "Ada" })] },
      expect.objectContaining({ type: "summary", won: true, reward: "Pizza" }),
      { type: "ended" },
    ]);
  });

  it("has a reward even if nobody has set one, and none for the defeated", () => {
    const won = hall();
    won.win();
    expect(won.summary()).toMatchObject({ reward: DEFAULT_REWARD });
    const lost = hall();
    lost.send({ type: "reward", text: "Pizza" });
    Object.assign(lost.session.world.heroes[0]!, { health: 0, secondWindUsed: true });
    lost.run(3);
    expect(lost.summary()).toMatchObject({ won: false });
    expect(JSON.stringify(lost.messages)).not.toContain("Pizza");
  });

  it("takes a reward from the admin controls only", () => {
    const { network, session, client } = setup();
    client.sendReliable(encodeMessage({ type: "reward", text: "Mine" }));
    network.advance(1);
    const told: string[] = [];
    const lead = network.connect("admin");
    lead.onReliable((text) => told.push(text));
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    network.advance(1);
    network.advance(1);
    session.tick();
    expect(told.some((text) => text.includes('"reward"'))).toBe(true);
    expect(told.join()).not.toContain("Mine");
  });
});

describe("holiday surprises", () => {
  function decorated(day = "2026-12-22") {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 1, makeToken, "key", generateFloor(5, 1));
    let today = day;
    session.today = () => today;
    const { client, messages } = joined(network);
    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    const run = (ticks = 4): void => {
      for (let i = 0; i < ticks; i++) {
        network.advance(1);
        session.tick();
      }
      network.advance(1);
    };
    run();
    const holiday = () => messages.filter((m) => m.type === "floor").at(-1)?.holiday;
    const turn = (on: boolean, by = lead): void => {
      by.sendReliable(encodeMessage({ type: "decorations", on }));
      run();
    };
    return {
      session,
      client,
      messages,
      lead,
      run,
      holiday,
      turn,
      setDay: (d: string) => (today = d),
    };
  }

  it("are told with the floor, by the date the session is given", () => {
    expect(decorated().holiday()).toBe("newyear");
    expect(decorated("2027-10-31").holiday()).toBe("halloween");
    expect(decorated("2027-08-20").holiday()).toBe("");
    // Good Friday.
    expect(decorated("2027-03-26").holiday()).toBe("");
  });

  it("do not change on a floor at midnight", () => {
    const { session, run, holiday, setDay } = decorated("2027-01-15");
    expect(holiday()).toBe("newyear");
    setDay("2027-01-16");
    // Something else about the floor changes, so that it is told anew.
    session.world.gold += 5;
    run();
    expect(holiday()).toBe("newyear");
    session.world.room = generateFloor(6, 1);
    run();
    expect(holiday()).not.toBe("newyear");
    // Back up the stairs.
    session.world.room = generateFloor(5, 1);
    run();
    expect(holiday()).toBe("newyear");
  });

  it("can be switched off and on by the lead, in a pause too", () => {
    const { holiday, turn, messages, lead, run } = decorated();
    turn(false);
    expect(holiday()).toBe("");
    expect(messages.filter((m) => m.type === "state").at(-1)).toMatchObject({ decorations: false });
    turn(true);
    expect(holiday()).toBe("newyear");
    for (const command of ["start", "pause"] as const) {
      lead.sendReliable(encodeMessage({ type: "admin", command }));
      run();
    }
    expect(messages.filter((m) => m.type === "state").at(-1)).toMatchObject({ phase: "paused" });
    turn(false);
    expect(holiday()).toBe("");
  });

  it("cannot be switched off by a player", () => {
    const { holiday, turn, client } = decorated();
    turn(false, client);
    expect(holiday()).toBe("newyear");
  });
});

describe("the quests of the team lead", () => {
  function led() {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 5, makeToken, "key", generateFloor(5, 2));
    session.spawnPacks = false;
    const player = joined(network);
    const lead = network.connect("admin");
    const heard: ServerMessage[] = [];
    lead.onReliable((text) => heard.push(decodeServerMessage(text)!));
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    const run = (ticks = 4): void => {
      for (let i = 0; i < ticks; i++) {
        network.advance(1);
        session.tick();
      }
      network.advance(1);
    };
    const choose = (mask: number, by = lead): void => {
      by.sendReliable(encodeMessage({ type: "quests", mask }));
      run();
    };
    const command = (name: AdminCommand): void => {
      lead.sendReliable(encodeMessage({ type: "admin", command: name }));
      run();
    };
    run();
    const quest = () => player.messages.filter((m) => m.type === "floor").at(-1)!.quest;
    const ticked = () => heard.filter((m) => m.type === "state").at(-1)!.quests;
    return { network, session, player, choose, command, quest, ticked };
  }

  it("begin with the next start, stay over a restart, and are told to late joiners", () => {
    const { network, session, choose, command, quest, ticked } = led();
    expect([ticked(), quest().active]).toEqual([ALL_QUESTS, 0]);
    choose(3);
    expect([ticked(), quest().active]).toEqual([3, 0]);
    command("start");
    expect(quest()).toMatchObject({ active: 3, done: [0, 0, 0, 0, 0, 0], cageKeys: 0 });
    choose(1);
    expect([ticked(), quest().active]).toEqual([1, 3]);
    session.world.questDone = [1, 0, 0, 0, 0, 0];
    session.world.cageKeys = 4;
    const late = joined(network);
    for (let i = 0; i < 4; i++) session.tick();
    network.advance(1);
    const told = late.messages.filter((m) => m.type === "floor").at(-1)!.quest;
    expect(told).toMatchObject({ active: 3, done: [1, 0, 0, 0, 0, 0], cageKeys: 4 });
    command("restart");
    expect(quest()).toMatchObject({
      active: 1,
      done: [0, 0, 0, 0, 0, 0],
      cageKeys: 0,
      keyHolder: [],
    });
  });

  it("are not for a player to choose, nor any there are not", () => {
    const { player, choose, ticked, session } = led();
    choose(3, player.client);
    expect(ticked()).toBe(ALL_QUESTS);
    choose(64);
    expect(session.quests).toBe(ALL_QUESTS);
  });

  it("are all there in a run nobody has chosen for, and none where the lead unticks them", () => {
    const { choose, command, quest } = led();
    command("start");
    expect(quest().active).toBe(ALL_QUESTS);
    choose(0);
    command("restart");
    expect(quest().active).toBe(0);
  });
});

describe("restarting from the last boss beaten", () => {
  /** A session below, whose clock stands at `clock.now`; `beat` lets the boss of a floor fall. */
  function below() {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 5, makeToken, "key", generateFloor(8, 3));
    const clock = { now: 0 };
    session.now = () => clock.now;
    session.spawnPacks = true;
    const lead = network.connect("admin");
    const heard: ServerMessage[] = [];
    lead.onReliable((text) => heard.push(decodeServerMessage(text)!));
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    const run = (ticks = 6): void => {
      for (let i = 0; i < ticks; i++) {
        network.advance(1);
        session.tick();
      }
      network.advance(1);
    };
    const command = (name: AdminCommand): void => {
      lead.sendReliable(encodeMessage({ type: "admin", command: name }));
      run();
    };
    const beat = (): void => {
      const { world } = session;
      const boss = world.enemies.find((e) => e.id === world.bosses[0]?.id)!;
      Object.assign(boss, { state: EnemyState.Walk, immune: false, health: 0 });
      run(3);
    };
    const wipe = (): void => {
      session.world.campTicks = 0;
      for (const hero of session.world.heroes) {
        if (hero) Object.assign(hero, { health: 0, secondWindUsed: true });
      }
      run(3);
    };
    run();
    const progress = () => heard.filter((m) => m.type === "progress").at(-1)!;
    return { network, session, clock, command, run, beat, wipe, progress };
  }

  it("is offered once a boss has fallen, not before", () => {
    const { network, session, command, run, beat, progress } = below();
    joined(network, "Ada");
    command("start");
    const { world } = session;
    command("retry");
    expect(session.world).toBe(world);
    expect(progress().retry).toBe(0);
    beat();
    run();
    expect(progress().retry).toBe(4);
  });

  it("gives everybody back what they had, after a wipe and in a run, without touching the clock", () => {
    const { network, session, clock, command, beat, wipe, progress } = below();
    const ada = joined(network, "Ada");
    joined(network, "Bob");
    command("start");
    // The floor below the boss that falls here, of the run that has just begun.
    const below4 = session.world.room.seed! + 1;
    const before = session.world.heroes[1]!;
    before.gear = [5, 5, 5];
    before.boons = before.boons.map((_, i) => (i === 1 ? 2 : 0));
    session.world.gold = 50;
    session.world.found = 0b11;
    clock.now = 1000 * 1000;
    beat();
    const gold = session.world.gold;
    clock.now = 3000 * 1000;
    for (const lose of [true, false]) {
      Object.assign(session.world, { gold: 9999, found: 0b11111 });
      session.world.heroes[1]!.gear = [1, 1, 1];
      if (lose) {
        wipe();
        expect(session.phase).toBe("over");
      }
      command("retry");
      expect(session.phase).toBe("running");
      expect(session.world).toMatchObject({ bossesBeaten: 1, found: 0b11, result: 0 });
      // The boss's own pieces were worth ten gold each to who had better.
      expect(session.world.gold).toBeGreaterThanOrEqual(gold);
      expect(session.world.gold).toBeLessThan(200);
      expect(session.world.room).toMatchObject({ level: 4, seed: below4 });
      expect(session.world.campTicks).toBeGreaterThan(0);
      const bob = session.world.heroes[1]!;
      expect([bob.gear, bob.boons[1]]).toEqual([[5, 5, 5], 2]);
      // 1000 seconds had gone when the boss fell, and all 3000 stay used.
      expect(progress()).toMatchObject({ used: 3000, since: 2000, floor: 4, retry: 4 });
    }
    const floor = ada.messages.filter((m) => m.type === "floor").at(-1)!;
    expect(floor).toMatchObject({ level: 4, secret: { found: 0b11, beaten: 1 } });
  });

  it("goes by the player and not by the number, also for who has left since", () => {
    const { network, session, command, run, beat } = below();
    const ada = joined(network, "Ada");
    const bob = joined(network, "Bob");
    command("start");
    session.world.heroes[0]!.gear = [5, 5, 5];
    session.world.heroes[1]!.gear = [4, 4, 4];
    beat();
    const classes = session.world.heroes.map((h) => h?.heroClass);
    // Both leave, and somebody new gets the first number.
    joined(network, "Cy");
    ada.client.close();
    bob.client.close();
    run(AUTOPILOT_TICKS + 6);
    joined(network, "Di");
    expect(session.world.heroes.filter(Boolean)).toHaveLength(2);
    command("retry");
    expect(session.world.heroes[0]!.gear).not.toEqual([5, 5, 5]);
    const again = joined(network, "", tokenOf(bob.welcome));
    expect(again.welcome).toMatchObject({ slot: 1 });
    // His gear was the weakest: the chest of the boss just beaten was his.
    expect(session.world.heroes[1]).toMatchObject({ gear: [5, 4, 4], heroClass: classes[1] });
    const back = joined(network, "", tokenOf(ada.welcome));
    const slot = back.welcome!.type === "welcome" ? back.welcome!.slot : -1;
    expect(slot).toBe(3);
    expect(session.world.heroes[slot]).toMatchObject({ gear: [5, 5, 5], heroClass: classes[0] });
  });

  it("outlives a new run, but not a run that was won, nor the end", () => {
    const { network, session, command, run, beat, progress } = below();
    joined(network, "Ada");
    command("start");
    beat();
    command("restart");
    expect(session.world.bossesBeaten).toBe(0);
    expect(progress().retry).toBe(4);
    command("retry");
    expect(session.world.room.level).toBe(4);
    command("end");
    command("restart");
    expect(session.phase).toBe("lobby");
    expect(progress().retry).toBe(0);

    const last = below();
    joined(last.network, "Ada");
    last.command("start");
    last.beat();
    last.session.world = createWorld(5, generateFloor(15, FINAL_FLOOR));
    addHero(last.session.world, 0);
    last.session.world.spawnPacks = true;
    last.run();
    last.beat();
    expect(last.session.phase).toBe("over");
    last.run();
    expect(last.progress().retry).toBe(0);
    run();
  });
});
