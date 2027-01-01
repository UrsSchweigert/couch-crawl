import { describe, expect, it } from "vitest";
import {
  EntityKind,
  HeroClass,
  MemoryNetwork,
  Button,
  NO_QUESTS,
  encodeMessage,
  encodeSnapshot,
  type ServerMessage,
} from "@couch-crawl/protocol";
import {
  ARENA,
  Ailment,
  EnemyState,
  FINAL_FLOOR,
  RunResult,
  cure,
  inflict,
  STEALTH_TICKS,
  Rng,
  TICK_RATE,
  type Hero,
  type HeroInput,
  type Room,
  generateFloor,
  parseRoom,
} from "@couch-crawl/sim";
import { IDLE_TICKS, IDLE_WARNING_TICKS, Session } from "../../../services/game/src/session";
import { Tally } from "../../../services/game/src/tally";
import { ClientNet } from "../src/netcode";

const TICK_MS = 1000 / TICK_RATE;
const HALF_TILE = 16;
let tokens = 0;

describe("a session that ends during the vote", () => {
  it("leaves no offer on the screen", () => {
    const network = new MemoryNetwork();
    const room = generateFloor(5, FINAL_FLOOR);
    const session = new Session("TEST", network.server, 5, () => `t${++tokens}`, "key", room);
    session.plan = "team";
    session.spawnPacks = true;
    const run = (ticks: number): void => {
      for (let i = 0; i < ticks; i++) {
        network.advance(1);
        session.tick();
      }
      network.advance(1);
    };
    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    const client = new ClientNet(network.connect("client"), () => 0, room);
    client.join("");
    run(6);
    lead.sendReliable(encodeMessage({ type: "admin", command: "start" }));
    run(6);
    for (const hero of session.world.heroes) if (hero) Object.assign(hero, { x: 380, y: 480 });
    run(6);
    for (const { id } of [...session.world.bosses]) {
      const boss = session.world.enemies.find((e) => e.id === id);
      if (boss) Object.assign(boss, { state: EnemyState.Walk, immune: false, health: 0 });
    }
    run(6);
    expect(client.offer).toBeDefined();
    lead.sendReliable(encodeMessage({ type: "admin", command: "end" }));
    run(6);
    expect(client.status).toBe("ended");
    expect(client.offer).toBeUndefined();
  });
});

/** Server and clients in lockstep over a simulated network. */
function setup(link: { latencyMs: number; jitterMs: number; loss: number }, players = 1) {
  const random = new Rng(7);
  const network = new MemoryNetwork(() => random.next());
  const session = new Session("TEST", network.server, 1, () => `t${++tokens}`, "key", ARENA);
  let now = 0;
  const clients = Array.from({ length: players }, () => {
    const client = new ClientNet(network.connect("client", link), () => now, ARENA);
    client.join("");
    return client;
  });
  let stalled = 0;
  /** `stall`: nothing gets through in either direction; it all arrives in a burst later. */
  const tick = (input: (client: number) => HeroInput, stall = false): void => {
    now += TICK_MS;
    clients.forEach((client, i) => client.sendInput(input(i)));
    if (stall) stalled += TICK_MS;
    else {
      network.advance(TICK_MS + stalled);
      stalled = 0;
    }
    session.tick();
  };
  return { network, session, clients, tick };
}

const stick = (stickX: number, stickY = 0): HeroInput => ({ stickX, stickY, buttons: 0 });

describe("how the computer does", () => {
  it("is told once, and only in a session", () => {
    const { session, clients, tick } = setup({ latencyMs: 0, jitterMs: 0, loss: 0 });
    const tally = (session.tally = new Tally(TICK_RATE));
    clients[0]!.tellHealth(3, true);
    for (let t = 0; t < 10; t++) tick(() => stick(0));
    clients[0]!.tellHealth(1e6, false);
    clients[0]!.tellHealth(3, true);
    for (let t = 0; t < 10; t++) tick(() => stick(0));
    expect(tally.played).toMatchObject({ measured: 1, loadSeconds: 600, slowFrames: 0 });
  });
});

describe("prediction", () => {
  it("moves the own hero at once, before the server has heard of it", () => {
    const { clients, tick } = setup({ latencyMs: 50, jitterMs: 0, loss: 0 });
    const client = clients[0]!;
    for (let t = 0; t < 30; t++) tick(() => stick(0));
    const x = client.own!.x;
    client.sendInput(stick(1));
    expect(client.own!.x).toBeGreaterThan(x);
  });

  it("stays within half a tile of the server at 100 ms round trip and 2% loss", () => {
    const { session, clients, tick } = setup({ latencyMs: 50, jitterMs: 10, loss: 0.02 });
    const client = clients[0]!;
    const predicted = new Map<number, { x: number; y: number }>();
    let seq = 0;
    let worst = 0;
    let compared = 0;
    for (let t = 0; t < TICK_RATE * 30; t++) {
      // A turn every half second, well inside the arena.
      const angle = Math.floor(t / 30) * 2.1;
      tick(() => stick(Math.cos(angle), Math.sin(angle)));
      if (client.own) predicted.set(++seq, { x: client.own.x, y: client.own.y });
      const player = [...session.players.values()][0];
      const before =
        player?.appliedSeq === undefined ? undefined : predicted.get(player.appliedSeq);
      if (!player || !before) continue;
      const hero = session.world.heroes[player.slot]!;
      worst = Math.max(worst, Math.hypot(hero.x - before.x, hero.y - before.y));
      compared++;
    }
    expect(compared).toBeGreaterThan(TICK_RATE * 25);
    expect(worst).toBeLessThan(HALF_TILE);
  });

  it("moves the host's ghost the same way, and shows it to the others", () => {
    const { network, session, clients, tick } = setup({ latencyMs: 0, jitterMs: 0, loss: 0 });
    session.hostKey = "key";
    let now = 0;
    const link = { latencyMs: 50, jitterMs: 0, loss: 0 };
    const host = new ClientNet(network.connect("client", link), () => now, ARENA);
    host.join("Vera", undefined, false, undefined, undefined, "key");
    for (let t = 0; t < 120; t++) {
      now += TICK_MS;
      host.sendInput(stick(t > 60 && t < 90 ? 1 : 0));
      tick(() => stick(0));
    }
    const { ghost } = session.world;
    expect(host.isHost).toBe(true);
    expect(ghost!.x).toBeGreaterThan(session.world.heroes[0]!.x + 40);
    expect(host.view()!.x).toBeCloseTo(ghost!.x, 0);
    // Nothing has happened to it, whatever its health in the snapshots.
    expect(host.health).toBeGreaterThan(0);
    const seen = (client: ClientNet, kind: number): number[] =>
      client
        .others()
        .filter((e) => e.kind === kind)
        .map((e) => Math.round(e.x));
    expect(seen(clients[0]!, EntityKind.Ghost)).toEqual([Math.round(ghost!.x)]);
    expect(seen(host, EntityKind.Ghost)).toEqual([]);
    expect(seen(host, EntityKind.Hero)).toHaveLength(1);
  });

  it("settles on the server's position once the hero stops", () => {
    const { session, clients, tick } = setup({ latencyMs: 50, jitterMs: 20, loss: 0.02 });
    for (let t = 0; t < 120; t++) tick(() => stick(1, 0.3));
    for (let t = 0; t < 120; t++) tick(() => stick(0));
    const hero = session.world.heroes[0]!;
    expect(clients[0]!.own!.x).toBeCloseTo(hero.x, 0);
    expect(clients[0]!.own!.y).toBeCloseTo(hero.y, 0);
  });
});

describe("interpolation", () => {
  it("shows other heroes slightly in the past and moving smoothly", () => {
    const { session, clients, tick } = setup({ latencyMs: 50, jitterMs: 0, loss: 0 }, 2);
    const [watcher, mover] = clients as [ClientNet, ClientNet];
    const seen: number[] = [];
    for (let t = 0; t < 90; t++) {
      tick((i) => stick(i === 1 ? 1 : 0));
      const other = watcher.others().find((e) => e.kind === EntityKind.Hero);
      if (t > 30 && other) seen.push(other.x);
    }
    expect(mover.slot).toBe(1);
    expect(watcher.others().some((e) => e.id === watcher.slot)).toBe(false);
    expect(seen.at(-1)!).toBeLessThan(session.world.heroes[1]!.x);
    const steps = seen.slice(1).map((x, i) => x - seen[i]!);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    // 3 units per tick at full speed; a snapshot without interpolation would jump by 9.
    expect(Math.max(...steps)).toBeLessThan(5);
  });
});

describe("bad links", () => {
  it("eases a correction in after a 300 ms stall and ends up where the server is", () => {
    const { session, clients, tick } = setup({ latencyMs: 50, jitterMs: 0, loss: 0 });
    const client = clients[0]!;
    let previous: { x: number; y: number } | undefined;
    let worstStep = 0;
    for (let t = 0; t < 240; t++) {
      const input = t < 66 ? stick(1) : t < 150 ? stick(0, 1) : stick(0);
      tick(() => input, t >= 60 && t < 78);
      const view = client.view();
      if (view && previous) {
        worstStep = Math.max(worstStep, Math.hypot(view.x - previous.x, view.y - previous.y));
      }
      previous = view;
    }
    expect(worstStep).toBeLessThan(12);
    const hero = session.world.heroes[0]!;
    expect(client.view()!.x).toBeCloseTo(hero.x, 0);
    expect(client.view()!.y).toBeCloseTo(hero.y, 0);
  });

  it("keeps 10 players within half a tile of the server", () => {
    const { session, clients, tick } = setup({ latencyMs: 50, jitterMs: 10, loss: 0.02 }, 10);
    for (let t = 0; t < 240; t++) tick((i) => stick(Math.cos(i), Math.sin(i)));
    for (let t = 0; t < 60; t++) tick(() => stick(0));
    for (const client of clients) {
      const hero = session.world.heroes[client.slot!]!;
      expect(Math.hypot(client.own!.x - hero.x, client.own!.y - hero.y)).toBeLessThan(HALF_TILE);
      expect(client.others()).toHaveLength(9);
    }
  });

  it("never moves other heroes backwards under jitter and loss", () => {
    const { clients, tick } = setup({ latencyMs: 50, jitterMs: 30, loss: 0.05 }, 2);
    const seen: number[] = [];
    for (let t = 0; t < 120; t++) {
      tick((i) => stick(i === 1 ? 1 : 0));
      const other = clients[0]!.others()[0];
      if (t > 30 && other) seen.push(other.x);
    }
    const steps = seen.slice(1).map((x, i) => x - seen[i]!);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(-0.5);
    expect(seen.at(-1)!).toBeGreaterThan(seen[0]!);
  });

  it("reports a full session and a lost connection", () => {
    const { network, session, clients, tick } = setup({ latencyMs: 0, jitterMs: 0, loss: 0 }, 11);
    for (let t = 0; t < 5; t++) tick(() => stick(0));
    expect(clients[10]!.status).toBe("full");
    session.players.forEach((player) => network.server.disconnectPeer(player.peer));
    for (let t = 0; t < 5; t++) tick(() => stick(0));
    expect(clients[0]!.status).toBe("disconnected");
  });
});

describe("team lead states", () => {
  it("stands still while paused and keeps the reason after a removal", () => {
    const network = new MemoryNetwork();
    const client = new ClientNet(network.connect("client"), () => 0, ARENA);
    let removed = false;
    client.onRemoved = () => (removed = true);
    const tell = (message: ServerMessage): void => {
      network.server.sendReliable(encodeMessage(message), 1);
      network.advance(1);
    };
    network.advance(1);
    tell({ type: "welcome", code: "TEST", slot: 0, token: "t" });
    client.own = {
      x: 100,
      y: 100,
      facingX: 0,
      facingY: 1,
      dodgeTicks: 0,
      dodgeCooldown: 0,
      dodgeHeld: false,
      invulnTicks: 0,
    };
    tell({
      type: "state",
      phase: "paused",
      locked: false,
      shared: true,
      decorations: true,
      quests: 0,
      pictures: "none",
    });
    client.sendInput({ stickX: 1, stickY: 0, buttons: 0 });
    expect(client.own!.x).toBe(100);
    tell({ type: "removed" });
    network.server.disconnectPeer(1);
    network.advance(1);
    expect(client.status).toBe("removed");
    expect(removed).toBe(true);
  });
});

describe("the vote below the King", () => {
  it("is known to the page with the time left, stands in a pause, and ends with the way down", () => {
    const { session, clients, tick, network } = setup({ latencyMs: 0, jitterMs: 0, loss: 0 }, 2);
    const [ada, bo] = clients as [ClientNet, ClientNet];
    const run = (ticks: number): void => {
      for (let i = 0; i < ticks; i++) tick(() => stick(0));
    };
    const lead = network.connect("admin");
    const command = (name: "start" | "pause" | "resume"): void => {
      lead.sendReliable(encodeMessage({ type: "admin", command: name }));
      run(12);
    };
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    session.plan = "team";
    command("start");
    expect(ada.offer).toBeUndefined();
    session.world.room = generateFloor(5, FINAL_FLOOR);
    Object.assign(session.world, { result: RunResult.Won, bossesBeaten: 4 });
    run(12);
    expect(ada.offer).toMatchObject({ yes: [], voters: 2, needed: 2, own: -1 });
    expect(ada.offerFor()).toBeGreaterThan(115);
    ada.deeper(true);
    run(12);
    expect(ada.offer).toMatchObject({ yes: [ada.slot], own: 1 });
    expect(bo.offer).toMatchObject({ yes: [ada.slot], own: -1 });
    command("pause");
    const left = bo.offerFor();
    run(300);
    expect([bo.phase, bo.offerFor()]).toEqual(["paused", left]);
    command("resume");
    expect([bo.phase, bo.offer?.yes.length]).toEqual(["over", 1]);
    expect(bo.offerFor()).toBeGreaterThan(left - 3);
    bo.deeper(true);
    run(12);
    expect([ada.phase, ada.offer, bo.offer]).toEqual(["running", undefined, undefined]);
  });
});

describe("a new floor", () => {
  it("leaves the fiends of the last one behind at once, and takes the heroes along", () => {
    const network = new MemoryNetwork();
    let now = 0;
    const client = new ClientNet(network.connect("client"), () => now, ARENA);
    const send = (give: () => void): void => {
      give();
      network.advance(1);
    };
    const enter = (level: number): void =>
      send(() =>
        network.server.sendReliable(
          encodeMessage({
            type: "floor",
            seed: level,
            level,
            ...{
              open: [],
              broken: [],
              traps: [],
              drops: [],
              chests: [],
              gold: 0,
              camp: 0,
              intro: 0,
              depart: 0,
              load: 0,
              stairs: false,
              questMarks: false,
              floorMap: false,
            },
            secret: { found: 0, beaten: 0, step: 0, lit: [0, 0, 0], hint: false, ring: null },
            shrines: { count: 0, used: 0 },
            shop: { offers: [], proposals: [], bought: [], shopped: 0, needed: 1 },
            quest: NO_QUESTS,
            holiday: "",
          }),
          1,
        ),
      );
    const at = { x: 100, y: 100, facing: 0, aim: 0, health: 100, action: 0, variant: 1 };
    const entities = [
      { ...at, kind: EntityKind.Hero, id: 3 },
      { ...at, kind: EntityKind.Enemy, id: 7 },
      { ...at, kind: EntityKind.Projectile, id: 8 },
    ];
    const kinds = (): number[] => client.others().map((e) => e.kind);
    network.advance(1);
    enter(6);
    for (const tick of [100, 103]) {
      now = tick * TICK_MS;
      const bytes = encodeSnapshot({ tick, ackSeq: undefined, entities });
      send(() => network.server.sendUnreliable(bytes, 1));
    }
    expect(kinds()).toHaveLength(3);
    enter(6);
    expect(kinds()).toHaveLength(3);
    enter(7);
    expect(kinds()).toEqual([EntityKind.Hero]);
  });
});

describe("a floor begun again", () => {
  it("has its hollow wall whole, nothing explored and no puzzle", () => {
    const network = new MemoryNetwork();
    const client = new ClientNet(network.connect("client"), () => 0, ARENA);
    let seed = 0;
    while (generateFloor(seed, 4).secret?.kind !== "wall") seed++;
    const tell = (message: ServerMessage): void => {
      network.server.sendReliable(encodeMessage(message), 1);
      network.advance(1);
    };
    const floor = (step: number, camp = 0): void =>
      tell({
        type: "floor",
        seed,
        level: 4,
        ...{
          open: [],
          broken: [],
          traps: [],
          drops: [],
          chests: [],
          gold: 0,
          camp,
          intro: 0,
          depart: 0,
          load: 0,
          stairs: false,
          questMarks: false,
          floorMap: false,
        },
        secret: { found: 0, beaten: 1, step, lit: [0, 0, 0], hint: false, ring: null },
        shrines: { count: 0, used: 0 },
        shop: { offers: [], proposals: [], bought: [], shopped: 0, needed: 1 },
        quest: NO_QUESTS,
        holiday: "",
      });
    network.advance(1);
    floor(0);
    const cell = client.room.secret!.cells![0]!;
    expect(client.room.walls[cell]).toBe(true);
    floor(1);
    const open = client.room.walls;
    expect(open[cell]).toBe(false);
    floor(1);
    expect(client.room.walls).toBe(open);
    tell({ type: "explored", seed, all: true, runs: [3, 2] });
    const hall = { puzzle: 1, round: 1, until: 0, done: 0, need: 2 };
    tell({ type: "hall", ...hall, plates: [], embers: [], hands: [] });
    expect(client.hall).toMatchObject(hall);
    // The King has fallen before the others.
    tell({ type: "hall", ...hall, puzzle: 0, plates: [], embers: [], hands: [] });
    expect(client.hall).toBeUndefined();
    tell({ type: "hall", ...hall, plates: [], embers: [], hands: [] });
    floor(0, 500);
    tell({ type: "explored", seed, all: true, runs: [] });
    expect(client.room.walls[cell]).toBe(true);
    expect(client.explored.size).toBe(0);
    expect(client.hall).toBeUndefined();
  });
});

describe("dodge prediction", () => {
  it("matches the server on every input through dodges at 100 ms round trip", () => {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 1, () => `t${++tokens}`, "key", ARENA);
    let now = 0;
    const link = { latencyMs: 50 };
    const client = new ClientNet(network.connect("client", link), () => now, ARENA);
    client.join("");
    /** Where the client put its hero right after each input. */
    const predicted = new Map<number, { x: number; y: number }>();
    let seq = 0;
    let worst = 0;
    let midDodge = 0;
    for (let t = 0; t < 160; t++) {
      const buttons = (t >= 40 && t < 45) || (t >= 110 && t < 115) ? Button.Dodge : 0;
      client.sendInput({ stickX: t < 80 ? 1 : -1, stickY: 0, buttons });
      if (client.status === "playing" && client.own) {
        predicted.set(++seq, { x: client.own.x, y: client.own.y });
      } else if (client.status === "playing") seq++;
      now += TICK_MS;
      network.advance(TICK_MS);
      session.tick();
      const player = [...session.players.values()][0];
      if (!player || player.appliedSeq === undefined) continue;
      const hero = session.world.heroes[player.slot]!;
      const then = predicted.get(player.appliedSeq);
      // Until the input queue has settled after joining, the two differ by one tick.
      if (!then || t < 30) continue;
      if (hero.dodgeTicks > 0) midDodge++;
      worst = Math.max(worst, Math.hypot(then.x - hero.x, then.y - hero.y));
    }
    expect(midDodge).toBeGreaterThan(10);
    expect(worst).toBeLessThan(3);
  });

  it("drops a dodge in progress when the game is paused", () => {
    const network = new MemoryNetwork();
    const client = new ClientNet(network.connect("client"), () => 0, ARENA);
    network.advance(1);
    const tell = (message: ServerMessage): void => {
      network.server.sendReliable(encodeMessage(message), 1);
      network.advance(1);
    };
    tell({ type: "welcome", code: "TEST", slot: 0, token: "t" });
    client.own = {
      x: 100,
      y: 100,
      facingX: 1,
      facingY: 0,
      dodgeTicks: 9,
      dodgeCooldown: 50,
      dodgeHeld: false,
      invulnTicks: 0,
    };
    tell({
      type: "state",
      phase: "paused",
      locked: false,
      shared: true,
      decorations: true,
      quests: 0,
      pictures: "none",
    });
    tell({
      type: "state",
      phase: "running",
      locked: false,
      shared: true,
      decorations: true,
      quests: 0,
      pictures: "none",
    });
    client.sendInput({ stickX: 0, stickY: 0, buttons: 0 });
    expect(client.own.x).toBe(100);
  });
});

describe("Stealth", () => {
  /** A door at x 480 in a wall that parts the arena. */
  function parted(): Room {
    const lines = Array.from({ length: 13 }, (_, row) =>
      row === 0 || row === 12 ? "#".repeat(25) : `#..${row === 6 ? "H" : "."}........#...........#`,
    );
    const room = parseRoom(lines);
    const cell = 6 * room.columns + 12;
    const walls = room.solid.slice();
    const cells = [cell, cell + room.columns];
    for (const c of cells) walls[c] = false;
    const door = { x: 500, y: 280, cells };
    return { ...room, walls, doors: [door] };
  }

  it("stands still in a pause", () => {
    const { network, session, clients, tick } = setup({ latencyMs: 20, jitterMs: 0, loss: 0 });
    const client = clients[0]!;
    const lead = network.connect("admin");
    const command = (name: "start" | "pause"): void => {
      lead.sendReliable(encodeMessage({ type: "admin", command: name }));
    };
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    command("start");
    for (let t = 0; t < 10; t++) tick(() => stick(0));
    const hero = session.world.heroes[0]!;
    Object.assign(hero, { heroClass: HeroClass.Ranger, stealthTicks: 200 });
    for (let t = 0; t < 20; t++) tick(() => stick(0));
    command("pause");
    for (let t = 0; t < 10; t++) tick(() => stick(0));
    const left = client.own!.stealthTicks!;
    expect(client.phase).toBe("paused");
    expect(Math.abs(left - hero.stealthTicks)).toBeLessThan(5);
    for (let t = 0; t < 300; t++) tick(() => stick(0));
    expect(client.own!.stealthTicks).toBe(left);
  });

  it("turns a confused hero in the same tick as the server, so that nothing jumps", () => {
    /** The largest difference between what was drawn and what the server did, and the turns seen. */
    const play = (helped: boolean) => {
      const link = { latencyMs: 60, jitterMs: 8, loss: 0 };
      const { session, clients, tick } = setup(link, 2);
      const client = clients[0]!;
      for (let t = 0; t < 60; t++) tick(() => stick(0));
      const [ill, friend] = session.world.heroes as [Hero, Hero];
      Object.assign(friend, { x: ill.x + (helped ? 0 : 250), y: ill.y + 10 });
      const start = ill.x;
      inflict(ill, Ailment.Confused);
      const predicted = new Map<number, number>();
      let [worst, step, turns, last] = [0, 0, 0, client.view()!.x];
      let way = 1;
      const lasted = { ticks: 0 };
      for (let t = 0; t < 420; t++) {
        // To and fro, so that the friend stays near.
        tick((i) => stick(i === 0 && t < 380 ? (Math.floor(t / 20) % 2 ? -1 : 1) : 0));
        if (ill.ailment === Ailment.Confused) lasted.ticks++;
        predicted.set(client["seq"], client.own!.x);
        const x = client.view()!.x;
        step = Math.max(step, Math.abs(x - last));
        last = x;
        if (client.turned !== way < 0) [way, turns] = [-way, turns + 1];
        const applied = [...session.players.values()][0]!.appliedSeq!;
        const then = predicted.get(applied);
        if (then !== undefined) worst = Math.max(worst, Math.abs(then - ill.x));
      }
      expect(Math.abs(ill.x - start)).toBeLessThan(60);
      expect(client.own!.x).toBeCloseTo(ill.x, 0);
      return { worst, step, turns, ticks: lasted.ticks };
    };
    const [alone, together] = [play(false), play(true)];
    // A step is 1.4; an unannounced turn would be off by the way of a whole round trip, 20 and more.
    for (const { worst, step, turns } of [alone, together]) {
      expect(turns).toBe(2);
      expect(worst).toBeLessThan(4);
      expect(step).toBeLessThan(3);
    }
    expect(alone.ticks).toBeGreaterThan(260);
    expect(together.ticks).toBeLessThan(alone.ticks - 60);
  });

  it("does not let a confused hero jump as a boss wakes, with or without its introduction", () => {
    for (const film of [false, true]) {
      const room = generateFloor(5, 9);
      const network = new MemoryNetwork(() => 0.5);
      const session = new Session("TEST", network.server, 5, () => `t${++tokens}`, "key", room);
      let now = 0;
      const client = new ClientNet(network.connect("client", { latencyMs: 60 }), () => now, ARENA);
      client.join("");
      const { world } = session;
      world.spawnPacks = true;
      world.packsSpawned.fill(true);
      const predicted = new Map<number, number>();
      let worst = 0;
      const tick = (stickX: number): void => {
        now += TICK_MS;
        client.sendInput(stick(stickX));
        if (client.own) predicted.set(client["seq"], client.own.x);
        network.advance(TICK_MS);
        session.tick();
        const applied = [...session.players.values()][0]?.appliedSeq;
        const then = applied === undefined ? undefined : predicted.get(applied);
        // The introduction holds the hero, whom the client has let walk on until it hears of it.
        if (then !== undefined && world.introTicks === 0) {
          worst = Math.max(worst, Math.abs(then - world.heroes[0]!.x));
        }
      };
      for (let t = 0; t < 60; t++) tick(0);
      world.shots = [];
      const hero = world.heroes[0]!;
      const { arena } = world.room;
      const boss = world.enemies.find((e) => e.id === world.bosses[0]?.id)!;
      expect(boss.state).toBe(EnemyState.Asleep);
      world.enemies = [boss];
      world.intros = 15;
      world.introsSeen = film ? 0 : 15;
      // Outside, walking backwards into the arena, whose boss wakes at the first step inside.
      Object.assign(hero, { x: arena!.x - arena!.half - 60, y: arena!.y });
      for (let t = 0; t < 30; t++) tick(0);
      inflict(hero, Ailment.Confused);
      for (let t = 0; t < 24; t++) tick(0);
      worst = 0;
      let woke = -1;
      for (let t = 0; t < 200 && (woke < 0 || t < woke + 60); t++) {
        tick(-1);
        if (woke < 0 && boss.state !== EnemyState.Asleep) woke = t;
      }
      expect(woke).toBeGreaterThan(0);
      expect(world.introTicks > 0).toBe(film);
      expect(hero.ailment).toBe(Ailment.None);
      // As the introduction ends everybody is where they are shown.
      if (film) {
        world.introTicks = 0;
        for (let t = 0; t < 20; t++) tick(0);
        expect(client.own!.x).toBeCloseTo(hero.x, 0);
      }
      expect([film, worst < 4 ? "steady" : worst]).toEqual([film, "steady"]);
    }
  });

  it("knows what an elite has left on the own hero, and when it ends", () => {
    const { session, clients, tick } = setup({ latencyMs: 20, jitterMs: 0, loss: 0 });
    const client = clients[0]!;
    for (let t = 0; t < 30; t++) tick(() => stick(0));
    const hero = session.world.heroes[0]!;
    inflict(hero, Ailment.Snuffed);
    hero.slowTicks = 60;
    for (let t = 0; t < 20; t++) tick(() => stick(0));
    expect([client.ailment, client.slowed, client.helped]).toEqual([Ailment.Snuffed, true, false]);
    const left = client.self!.ailmentUntil - client.timerTick();
    expect(Math.abs(left - hero.ailmentTicks)).toBeLessThan(8);
    cure(hero);
    for (let t = 0; t < 20; t++) tick(() => stick(0));
    expect([client.ailment, client.self!.ailmentUntil]).toEqual([0, 0]);
  });

  it("leads through a shut door and out of it without a jump on the own screen", () => {
    const { session, clients, tick } = setup({ latencyMs: 50, jitterMs: 10, loss: 0.02 });
    const client = clients[0]!;
    session.world.room = parted();
    client.room = parted();
    for (let t = 0; t < 30; t++) tick(() => stick(0));
    const hero = session.world.heroes[0]!;
    Object.assign(hero, { heroClass: HeroClass.Ranger, x: 380, y: 280 });
    for (let t = 0; t < 30; t++) tick(() => ({ ...stick(0), buttons: t < 4 ? Button.Skill3 : 0 }));
    expect(client.heroClass).toBe(HeroClass.Ranger);
    expect(client.hidden).toBe(true);
    expect(client.own!.stealthTicks).toBeGreaterThan(STEALTH_TICKS - 60);
    let worst = 0;
    let previous = client.view()!;
    for (let t = 0; t < 160; t++) {
      // Shoots on the far side, which ends it.
      tick(() => ({ ...stick(t < 130 ? 1 : 0), buttons: t > 140 ? Button.Attack : 0 }));
      const view = client.view()!;
      worst = Math.max(worst, Math.hypot(view.x - previous.x, view.y - previous.y));
      previous = view;
    }
    expect(hero.x).toBeGreaterThan(520);
    expect(worst).toBeLessThan(5);
    expect([hero.stealthTicks, client.hidden]).toEqual([0, false]);
    expect(client.own!.x).toBeCloseTo(hero.x, 0);
  });

  it("takes an own Stealth or Soot for as long as the class has it until the end is known", () => {
    for (const [heroClass, whole] of [
      [HeroClass.Ranger, STEALTH_TICKS],
      [HeroClass.Rogue, 240],
    ] as const) {
      const { session, clients, tick } = setup({ latencyMs: 50, jitterMs: 0, loss: 0 });
      const client = clients[0]!;
      for (let t = 0; t < 30; t++) tick(() => stick(0));
      Object.assign(session.world.heroes[0]!, { heroClass });
      for (let t = 0; t < 30; t++)
        tick(() => ({ ...stick(0), buttons: t < 4 ? Button.Skill3 : 0 }));
      expect(client.hidden).toBe(true);
      // The message that says so is late.
      const self = { ...client.self!, stealthUntil: 0 };
      Object.defineProperty(client, "self", { get: () => self, set: () => undefined });
      for (let t = 0; t < 4; t++) tick(() => stick(0));
      expect(client.own!.stealthTicks).toBeLessThanOrEqual(whole);
      expect(client.own!.stealthTicks).toBeGreaterThan(whole - 30);
    }
  });
});

describe("chat", () => {
  it("shows a line to everybody with the writer's name, and says what was refused", () => {
    const { network, clients, tick } = setup({ latencyMs: 5, jitterMs: 0, loss: 0 }, 2);
    const [a, b] = clients as [ClientNet, ClientNet];
    const seen: string[] = [];
    a.onChat = (from, text) => seen.push(`a ${from.name}: ${text}`);
    b.onChat = (from, text) => seen.push(`b ${from.name}: ${text}`);
    b.onChatRefused = (reason, text) => seen.push(`${reason}: ${text}`);
    a.say("too early");
    for (let t = 0; t < 5; t++) tick(() => stick(0));
    b.say("hello");
    for (let t = 0; t < 5; t++) tick(() => stick(0));
    expect(seen.sort()).toEqual(["a Player 2: hello", "b Player 2: hello"]);

    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    lead.sendReliable(encodeMessage({ type: "admin", command: "mute", slot: 1 }));
    for (let t = 0; t < 5; t++) tick(() => stick(0));
    expect([a.muted, b.muted]).toEqual([false, true]);
    b.say("again");
    for (let t = 0; t < 5; t++) tick(() => stick(0));
    expect(seen.at(-1)).toBe("muted: again");
  });
});

describe("a bot plays the own hero", () => {
  it("shows what the server does, sends nothing, and moves at once when the player is back", () => {
    const { network, session, clients, tick } = setup({ latencyMs: 50, jitterMs: 0, loss: 0 }, 2);
    const [own, friend] = clients as [ClientNet, ClientNet];
    for (let t = 0; t < 30; t++) tick(() => stick(0));
    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    lead.sendReliable(encodeMessage({ type: "admin", command: "bot", slot: 0 }));
    Object.assign(session.world.heroes[1]!, { x: 500, y: 300 });
    let last = own.view()!;
    let furthest = 0;
    for (let t = 0; t < 240; t++) {
      // The player leans on a key: that steers nobody.
      tick((i) => stick(i === 0 ? -1 : 0));
      const now = own.view()!;
      if (own.bot) furthest = Math.max(furthest, Math.hypot(now.x - last.x, now.y - last.y));
      last = now;
    }
    expect(own.bot).toBe(true);
    expect(friend.roster[0]).toMatchObject({ slot: 0, bot: true, away: false });
    const hero = session.world.heroes[0]!;
    expect(Math.hypot(hero.x - 500, hero.y - 300)).toBeLessThan(70);
    expect(Math.hypot(last.x - hero.x, last.y - hero.y)).toBeLessThan(5);
    // No jumps on the way.
    expect(furthest).toBeLessThan(15);

    own.back();
    expect(own.bot).toBe(false);
    const { x } = own.own!;
    own.sendInput(stick(1));
    expect(own.own!.x).toBeGreaterThan(x);
    const from = hero.x;
    for (let t = 0; t < 60; t++) tick((i) => stick(i === 0 ? 1 : 0));
    expect(hero.x - from).toBeGreaterThan(50);
    expect(friend.roster[0]).toMatchObject({ slot: 0, bot: false });
  });
});

describe("who is counted on screen", () => {
  it("leaves out whoever the server does not count", () => {
    const { clients } = setup({ latencyMs: 0, jitterMs: 0, loss: 0 });
    const net = clients[0]!;
    const player = { name: "", away: false, color: 0, muted: false, bot: false };
    net.roster = [
      { ...player, slot: 0 },
      { ...player, slot: 1, settling: true },
      { ...player, slot: 2, away: true },
      { ...player, slot: 3, bot: true },
      { ...player, slot: 4, muted: true },
    ];
    expect([0, 1, 2, 3, 4].filter((slot) => net.counts(slot))).toEqual([0, 4]);
  });
});

describe("everybody else is down and waits", () => {
  it("counts down, and ends with the first press before the server says so", () => {
    const { session, clients, tick } = setup({ latencyMs: 50, jitterMs: 0, loss: 0 }, 3);
    const own = clients[2]!;
    let warnings = 0;
    own.onIdle = () => warnings++;
    for (let t = 0; t < 30; t++) tick(() => stick(0));
    // Without a warning there is nothing to be back from.
    own.back();
    expect(own.idleFor()).toBeUndefined();
    session.phase = "running";
    const fallen = session.world.heroes.slice(0, 2) as Hero[];
    for (const hero of fallen) Object.assign(hero, { health: 0, x: 700, y: 400 });
    Object.assign(session.world.heroes[2]!, { x: 100, y: 100 });
    for (let t = 0; t < IDLE_WARNING_TICKS + 30; t++) tick(() => stick(0));
    const whole = (IDLE_TICKS - IDLE_WARNING_TICKS) / TICK_RATE;
    expect(own.idleFor()).toBeLessThanOrEqual(whole);
    expect(own.idleFor()).toBeGreaterThan(whole - 3);
    expect(clients[0]!.idleFor()).toBeUndefined();
    expect(warnings).toBe(1);
    own.back();
    expect(own.idleFor()).toBeUndefined();
    for (let t = 0; t < IDLE_WARNING_TICKS - 60; t++) tick(() => stick(0));
    expect(own.idleFor()).toBeUndefined();
    expect(own.bot).toBe(false);
  });
});
