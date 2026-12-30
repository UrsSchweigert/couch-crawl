import {
  HeroClass,
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  type AdminCommand,
  type LeadState,
  type ServerMessage,
} from "@couch-crawl/protocol";
import {
  ALL_BOSSES,
  ARENA,
  EnemyState,
  RUN_STEP,
  TrapPhase,
  createWorld,
  generateFloor,
  maxHealth,
  step,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { leadState } from "../src/leadState";
import { Session, TICKS_PER_LEAD } from "../src/session";

function setup(room = ARENA) {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("TEST", network.server, 1, () => `token-${++tokens}`, "key", room);
  const listen = (role: "client" | "admin") => {
    const peer = network.connect(role);
    const heard: ServerMessage[] = [];
    peer.onReliable((text) => heard.push(decodeServerMessage(text)!));
    return { peer, heard };
  };
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      network.advance(1);
      session.tick();
    }
    network.advance(1);
  };
  const join = (name: string) => {
    const player = listen("client");
    player.peer.sendReliable(encodeMessage(joinMessage(name)));
    network.advance(1);
    return player;
  };
  const lead = listen("admin");
  lead.peer.sendReliable(encodeMessage({ type: "auth", key: "key" }));
  network.advance(1);
  const command = (name: AdminCommand): void => {
    lead.peer.sendReliable(encodeMessage({ type: "admin", command: name }));
    network.advance(1);
    network.advance(1);
  };
  const told = () => lead.heard.filter((m) => m.type === "lead") as LeadState[];
  return { network, session, listen, join, run, command, lead, told };
}

describe("what the lead is told of the party", () => {
  it("goes to the admin controls that have shown the key, and to no player or stranger", () => {
    const { listen, join, run, told, network } = setup();
    const player = join("Ada");
    const thief = listen("admin");
    thief.peer.sendReliable(encodeMessage({ type: "auth", key: "guess" }));
    const silent = listen("admin");
    run(3 * TICKS_PER_LEAD);
    network.advance(1);
    expect(told().at(-1)!.heroes).toHaveLength(1);
    for (const { heard } of [player, thief, silent]) {
      expect(heard.map((m) => m.type)).not.toContain("lead");
    }
    expect(player.heard.length).toBeGreaterThan(0);
  });

  it("comes at once, then at most once a second, and not while nothing changes", () => {
    const { session, join, run, told } = setup();
    expect(told()).toHaveLength(1);
    join("Ada");
    run(TICKS_PER_LEAD);
    const before = told().length;
    run(5 * TICKS_PER_LEAD);
    expect(told()).toHaveLength(before);
    for (let i = 0; i < 4 * TICKS_PER_LEAD; i++) {
      session.world.gold++;
      run(1);
    }
    expect(told()).toHaveLength(before + 4);
  });

  it("says class, health, who is down and how long the way to each computer is", () => {
    const { session, join, run, told } = setup();
    // Peer 1 is the lead.
    session.delayOf = (peer) => ({ 1: 31, 2: 24 })[peer];
    join("Ada");
    join("Bo");
    const [ada, bo] = session.world.heroes;
    ada!.heroClass = HeroClass.Ranger;
    bo!.health = 0;
    Object.assign(ada!.stats, { kills: 7, healing: 3, barrels: 2 });
    run(TICKS_PER_LEAD);
    const state = told().at(-1)!;
    expect(state.delay).toBe(35);
    const { explored } = ada!.stats;
    expect(state.heroes[0]).toEqual([0, HeroClass.Ranger, 100, 25, 0, 7, 3, 0, 0, 2, explored]);
    expect(state.heroes[1]!.slice(0, 5)).toEqual([1, bo!.heroClass, 0, -1, 0]);
  });

  it("follows the party to another floor, also up again", () => {
    const { session, join, run, told, command } = setup(generateFloor(4, 5));
    join("Ada");
    command("start");
    expect(told().at(-1)!.level).toBe(5);
    session.world.room = generateFloor(5, 4);
    // As going to another floor does: the floor's own traps.
    session.world.traps = session.world.room.traps.map(() => ({
      phase: TrapPhase.Armed,
      ticks: 0,
    }));
    run(TICKS_PER_LEAD);
    expect(told().at(-1)!.level).toBe(4);
  });

  it("gives each new run the next seed, whatever floor the last one ended on", () => {
    const { session, join, run, command } = setup(generateFloor(1000, 1));
    join("Ada");
    command("start");
    const first = session.world.room.seed!;
    // Three floors down, as going there leaves it: seed and level move together.
    session.world.room = generateFloor(first + 3, 4);
    command("restart");
    run(1);
    expect(session.world.room).toMatchObject({ level: 1, seed: first + RUN_STEP });
  });

  it("uses no run for an end taken back, and none twice after going back to a boss", () => {
    const { session, join, run, command } = setup(generateFloor(1000, 1));
    join("Ada");
    command("start");
    const first = session.world.room.seed!;
    command("end");
    command("restart");
    run(1);
    command("start");
    expect(session.world.room.seed).toBe(first + RUN_STEP);
    // As a restart from an earlier run's boss leaves it.
    session.world.room = generateFloor(first + 3, 4);
    command("restart");
    run(1);
    expect(session.world.room.seed).toBe(first + 2 * RUN_STEP);
  });

  it("goes on counting runs after a restart of the server", () => {
    const before = setup(generateFloor(1000, 1));
    before.join("Ada");
    before.command("start");
    before.command("restart");
    before.run(1);
    const latest = before.session.world.room.seed!;
    // The server draws a new seed for the session it takes up again.
    const after = setup(generateFloor(555000, 1));
    after.session.restore(before.session.saved!);
    expect(after.session.world.room.seed).toBe(latest);
    after.command("restart");
    after.run(1);
    expect(after.session.world.room.seed).toBe(latest + RUN_STEP);
  });

  it("keeps the figures of the run and who they are of when the session ends", () => {
    const { session, join, run, told, command, listen, network } = setup();
    join("Ada");
    command("start");
    session.world.deepest = 3;
    session.world.fallen = 12;
    session.world.heroes[0]!.stats.kills = 12;
    run(TICKS_PER_LEAD);
    expect(told().at(-1)!.names).toEqual([]);
    command("end");
    expect(told().at(-1)).toMatchObject({ beaten: 12, names: [[0, "Ada", 0]] });
    // Also for a page that is opened only then.
    const later = listen("admin");
    later.peer.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    network.advance(1);
    network.advance(1);
    const last = later.heard.find((m) => m.type === "lead") as LeadState;
    expect(last.heroes[0]![5]).toBe(12);
  });
});

describe("the figures after the end", () => {
  it("are those of the run on the players' final screen: the one that was won, not a later one", () => {
    const { session, join, run, told, command } = setup();
    const ada = join("Ada");
    command("start");
    Object.assign(session.world, { deepest: 10, fallen: 300, result: 1 });
    run(2);
    expect(session.phase).toBe("over");
    command("restart");
    Object.assign(session.world, { deepest: 2, fallen: 7 });
    run(TICKS_PER_LEAD);
    expect(told().at(-1)!.beaten).toBe(7);
    ada.heard.length = 0;
    command("end");
    expect(told().at(-1)).toMatchObject({ beaten: 300, names: [[0, "Ada", 0]] });
    const shown = ada.heard.find((m) => m.type === "summary");
    expect(JSON.stringify(shown)).toContain("300");
  });
});

describe("a look at the world", () => {
  it("never shows somebody as down who stands", () => {
    const { session, join } = setup();
    join("Ada");
    const [ada] = session.world.heroes;
    for (const [share, percent] of [
      [1, 100],
      [0.5, 50],
      [0.0001, 1],
      [0, 0],
    ]) {
      ada!.health = maxHealth(ada!) * share!;
      expect(leadState(session.world).heroes[0]![2]).toBe(percent);
    }
  });

  it("names the boss only while it is awake", () => {
    const world = createWorld(1, generateFloor(8, 3));
    world.spawnPacks = true;
    const boss = {
      ...{ id: 77, type: 10, health: 50, maxHealth: 200, state: EnemyState.Asleep },
    } as never as (typeof world.enemies)[number];
    world.enemies = [boss];
    world.bosses = [{ id: 77 } as never];
    expect(leadState(world)).toMatchObject({ boss: 0, bossHealth: 0 });
    boss.state = EnemyState.Walk;
    expect(leadState(world)).toMatchObject({ boss: 10, bossHealth: 25 });
    boss.health = 0;
    expect(leadState(world)).toMatchObject({ boss: 0 });
  });

  it("tells of several bosses in one arena as of one, the fallen included", () => {
    const { session } = setup();
    const { world } = session;
    world.room = { ...world.room, arena: { x: 0, y: 0, half: 9, bosses: [10, 11, 12, 13] } };
    const one = (id: number, health: number) =>
      ({ ...{ id, type: 9 + id, health, maxHealth: 200 }, state: EnemyState.Walk }) as never;
    world.bosses = [1, 2, 3, 4].map((id) => ({ id }) as never);
    world.enemies = [one(1, 200), one(2, 100), one(4, 100)];
    expect(leadState(world)).toMatchObject({ boss: ALL_BOSSES, bossHealth: 50 });
    world.room = { ...world.room, level: 13 };
    expect(decodeServerMessage(encodeMessage({ type: "lead", ...leadState(world) }))).toMatchObject(
      { level: 13, boss: ALL_BOSSES },
    );
    world.enemies = [one(4, 1)];
    expect(leadState(world)).toMatchObject({ boss: ALL_BOSSES, bossHealth: 1 });
  });

  it("tells in a camp who is still choosing", () => {
    const { session, join } = setup();
    for (const name of ["Ada", "Bo", "Cy"]) join(name);
    const { world } = session;
    const [ada, bo, cy] = world.heroes;
    const done = () => leadState(world).heroes.map((row) => row[4]);
    expect(done()).toEqual([0, 0, 0]);
    world.campTicks = 100;
    world.gold = 500;
    Object.assign(ada!, { offer: [0, 1, 2], picked: 1, shopped: true });
    Object.assign(bo!, { offer: [0, 1, 2], picked: 1, shopped: false });
    Object.assign(cy!, { offer: [0, 1, 2], picked: -1, shopped: true });
    expect(done()).toEqual([1, 0, 0]);
    expect(leadState(world)).toMatchObject({ camp: 2, shop: true, gold: 500 });

    // As the camp itself waits: not for who is away, but for the boon of a player who may come back.
    Object.assign(bo!, { away: true, bot: true, expected: true });
    Object.assign(cy!, { away: true });
    expect(done()).toEqual([1, 1, 1]);
    Object.assign(bo!, { picked: -1 });
    expect(done()).toEqual([1, 0, 1]);
    step(world, new Map());
    expect(world.campTicks).toBeGreaterThan(0);
    Object.assign(bo!, { picked: 0 });
    expect(done()).toEqual([1, 1, 1]);
    step(world, new Map());
    expect(world.campTicks).toBe(0);
  });
});
