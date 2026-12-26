/**
 * A session with bot players, headless: the real server session and the real client netcode
 * over the simulated network. Bots walk from pack to pack and fight. Everything except the
 * time measurements is the same on every run.
 */
import {
  EntityKind,
  MemoryNetwork,
  decodeSnapshot,
  encodeMessage,
  type LinkConditions,
} from "@couch-crawl/protocol";
import { Rng, TICK_RATE, generateFloor } from "@couch-crawl/sim";
import { MouseControl } from "../../apps/game/src/mouse";
import { ClientNet } from "../../apps/game/src/netcode";
import { Session, TICKS_PER_SNAPSHOT } from "../../services/game/src/session";
import { hunt, reinforce } from "./crowd";

export interface SoakOptions {
  players: number;
  seconds: number;
  link: LinkConditions;
  /** Keep this many enemies around the party and the heroes on their feet: worst-case load. */
  enemies: number;
  seed?: number;
}

export interface Stats {
  mean: number;
  p95: number;
  max: number;
}

export interface SoakReport {
  /** Milliseconds of server work per tick. */
  tickMs: Stats;
  /** Bytes. */
  snapshot: Stats;
  /** World units between a client's predicted place and where the server put that input. */
  predictionError: Stats;
  /** Snapshot bytes per second to one player. */
  bytesPerSecond: number;
  /** Bytes of one reliable message (floor, explored, self), and of all per second to a player. */
  reliable: Stats;
  reliablePerSecond: number;
  /** How many predictions were compared, and how far the least travelled hero walked. */
  samples: number;
  leastTravel: number;
  /** Times the party went down and was started again. */
  restarts: number;
  /** Fewest enemies a snapshot brought a client, once the enemies were there. */
  enemiesSent: number;
  /** Clients still playing at the end. */
  playing: number;
  enemiesSeen: number;
}

function stats(values: number[]): Stats {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share: number): number =>
    sorted[Math.min(Math.floor(sorted.length * share), sorted.length - 1)] ?? 0;
  const sum = sorted.reduce((a, b) => a + b, 0);
  return { mean: sorted.length ? sum / sorted.length : 0, p95: at(0.95), max: at(1) };
}

export function soak({ players, seconds, link, enemies, seed = 1 }: SoakOptions): SoakReport {
  const random = new Rng(seed);
  const network = new MemoryNetwork(() => random.next());
  let tokens = 0;
  // Measured in the dungeon: the surface has nothing to fight.
  const session = new Session(
    "SOAK",
    network.server,
    seed,
    () => `token-${++tokens}`,
    "key",
    generateFloor(seed),
  );
  session.spawnPacks = true;

  let now = 0;
  const sizes: number[] = [];
  const reliable: number[] = [];
  const errors: number[] = [];
  /** Nothing is measured before the run is on and every client is on its floor. */
  let measuring = false;
  let settled = 0;
  let enemiesSent = Infinity;
  const send = network.server.sendUnreliable.bind(network.server);
  network.server.sendUnreliable = (data, to) => {
    if (measuring) sizes.push(data.byteLength);
    send(data, to);
  };

  const tell = network.server.sendReliable.bind(network.server);
  network.server.sendReliable = (text, to) => {
    // Everything sent is plain ASCII but the names.
    if (measuring) reliable.push(text.length);
    tell(text, to);
  };

  const bots = Array.from({ length: players }, (_, i) => {
    const transport = network.connect("client", link);
    const client = new ClientNet(transport, () => now);
    client.join(`bot ${i + 1}`);
    const predicted = new Map<number, { x: number; y: number }>();
    let seq = 0;
    let last: { x: number; y: number } | undefined;
    const travel = { total: 0 };
    transport.onUnreliable((data) => {
      const snapshot = decodeSnapshot(data);
      const mine = snapshot?.entities.find(
        (e) => e.kind === EntityKind.Hero && e.id === client.slot,
      );
      const guess = predicted.get(snapshot?.ackSeq ?? -1);
      if (!measuring || !snapshot) return;
      if (mine && guess && (snapshot.ackSeq ?? 0) > settled) {
        errors.push(Math.hypot(mine.x - guess.x, mine.y - guess.y));
      }
      if (mine && last) travel.total += Math.hypot(mine.x - last.x, mine.y - last.y);
      last = mine;
      if (enemies > 0) {
        const got = snapshot.entities.filter((e) => e.kind === EntityKind.Enemy).length;
        if (session.world.enemies.length >= enemies && snapshot.tick > warmedUp) {
          enemiesSent = Math.min(enemiesSent, got);
        }
      }
    });
    return {
      client,
      travel,
      sent: () => seq,
      mouse: new MouseControl(),
      send(): void {
        const input = hunt(client, this.mouse, now);
        if (!input) return;
        client.sendInput(input);
        if (client.own) predicted.set(++seq, { x: client.own.x, y: client.own.y });
        predicted.delete(seq - TICK_RATE * 5);
      },
    };
  });

  const lead = network.connect("admin");
  lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
  const step = 1000 / TICK_RATE;
  const advance = (): void => {
    now += step;
    network.advance(step);
  };
  for (let t = 0; t < TICK_RATE; t++) {
    session.tick();
    advance();
  }
  const command = (name: "start" | "restart"): void =>
    lead.sendReliable(encodeMessage({ type: "admin", command: name }));
  /** Lets a new floor reach everybody before anything is measured again. */
  const settle = (): void => {
    measuring = false;
    for (let t = 0; t < TICK_RATE; t++) {
      for (const bot of bots) bot.send();
      advance();
      session.tick();
    }
    settled = Math.max(...bots.map((b) => b.sent()));
    measuring = true;
  };
  command("start");
  settle();
  const warmedUp = session.world.tick + TICK_RATE;
  let restarts = 0;

  const times: number[] = [];
  let enemiesSeen = 0;
  for (let t = 0; t < seconds * TICK_RATE; t++) {
    if (session.phase === "over") {
      restarts++;
      command("restart");
      settle();
    }
    for (const bot of bots) bot.send();
    advance();
    if (enemies > 0) reinforce(session, enemies);
    const before = performance.now();
    session.tick();
    times.push(performance.now() - before);
    enemiesSeen = Math.max(enemiesSeen, session.world.enemies.length);
  }

  return {
    tickMs: stats(times),
    snapshot: stats(sizes),
    predictionError: stats(errors),
    // Every player gets 20 snapshots a second.
    bytesPerSecond: (stats(sizes).mean * TICK_RATE) / TICKS_PER_SNAPSHOT,
    reliable: stats(reliable),
    reliablePerSecond: reliable.reduce((a, b) => a + b, 0) / seconds / players,
    samples: errors.length,
    leastTravel: Math.min(...bots.map((b) => b.travel.total)),
    restarts,
    enemiesSent: enemiesSent === Infinity ? 0 : enemiesSent,
    playing: bots.filter((b) => b.client.status === "playing").length,
    enemiesSeen,
  };
}
