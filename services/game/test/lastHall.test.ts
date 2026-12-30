/** The way to the last hall over the network: the countdown, and the wait for slow computers. */
import {
  Button,
  MemoryNetwork,
  decodeServerMessage,
  encodeInput,
  encodeMessage,
  joinMessage,
  type AdminCommand,
  type ServerMessage,
} from "@couch-crawl/protocol";
import {
  EnemyState,
  FINAL_FLOOR,
  LAST_FLOOR,
  LOAD_TICKS,
  STAIR_TICKS,
  generateFloor,
  maxHealth,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { AUTOPILOT_TICKS, Session } from "../src/session";

type Floor = Extract<ServerMessage, { type: "floor" }>;

/** A run on floor 9 whose boss has just been beaten. */
function setup(players: number) {
  const network = new MemoryNetwork();
  let tokens = 0;
  const room = generateFloor(5 + LAST_FLOOR, LAST_FLOOR);
  const session = new Session("TEST", network.server, 5, () => `t${++tokens}`, "key", room);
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
  const command = (name: AdminCommand): void => {
    lead.sendReliable(encodeMessage({ type: "admin", command: name }));
    run(1);
  };
  const join = (token?: string) => {
    const client = network.connect("client");
    const heard: ServerMessage[] = [];
    client.onReliable((text) => heard.push(decodeServerMessage(text)!));
    client.sendReliable(encodeMessage(joinMessage("", token)));
    run(1);
    let seq = 0;
    return {
      client,
      floor: () => heard.filter((m): m is Floor => m.type === "floor").at(-1)!,
      token: () => (heard.find((m) => m.type === "welcome") as { token: string }).token,
      loaded: () => client.sendReliable(encodeMessage({ type: "loaded" })),
      use: () => {
        for (const buttons of [0, Button.Use]) {
          const input = encodeInput({ seq: ++seq, stickX: 0, stickY: 0, buttons });
          client.sendUnreliable(new Uint8Array(input));
          run(1);
        }
      },
    };
  };
  const clients = Array.from({ length: players }, () => join());
  command("start");
  run(3);
  const beat = (): void => {
    const { world } = session;
    const boss = world.enemies.find((e) => e.id === world.bosses[0]?.id)!;
    Object.assign(boss, { state: EnemyState.Walk, immune: false, health: 0 });
    run(3);
    // Nobody is hurt while these tests look at something else.
    world.packsSpawned.fill(true);
    world.enemies = [];
  };
  beat();
  const toStairs = (slot: number): void => {
    const { x, y } = session.world.room.exit!;
    Object.assign(session.world.heroes[slot]!, { x, y });
  };
  /** The whole party at the stairs, and down. */
  const descend = (): void => {
    clients.forEach((_, slot) => toStairs(slot));
    clients[0]!.use();
    run(STAIR_TICKS + 6);
    expect(session.world.room.level).toBe(FINAL_FLOOR);
  };
  const endCamp = (): void => {
    session.world.campTicks = 1;
    run(6);
    expect(session.world.campTicks).toBe(0);
  };
  return { session, run, command, join, clients, toStairs, descend, endCamp };
}

describe("the countdown on the last floor", () => {
  it("is told to everybody, holds in a pause, and takes along who is down or gone", () => {
    const { session, run, command, clients, toStairs } = setup(3);
    toStairs(0);
    expect(clients[1]!.floor().depart).toBe(0);
    clients[0]!.use();
    run(3);
    const { world } = session;
    const until = clients[1]!.floor().depart;
    expect(until).toBe(world.tick + world.departTicks);
    expect(clients[2]!.floor().depart).toBe(until);
    command("pause");
    const left = world.departTicks;
    run(100);
    expect(world.departTicks).toBe(left);
    command("resume");
    run(6);
    expect(clients[1]!.floor().depart).toBeGreaterThan(until + 90);
    world.heroes[1]!.health = 0;
    // After half a minute the hero would leave; that is the next test.
    run(600);
    clients[2]!.client.close();
    run(world.departTicks + STAIR_TICKS + 3);
    expect(session.world.room.level).toBe(FINAL_FLOOR);
    expect(session.world.heroes.filter(Boolean)).toHaveLength(3);
    for (const hero of session.world.heroes) if (hero) expect(hero.health).toBe(maxHealth(hero));
    expect(clients[1]!.floor()).toMatchObject({ level: FINAL_FLOOR, depart: 0 });
  });

  it("brings who has left the session for good and comes back later into the hall", () => {
    const { session, run, join, clients, toStairs } = setup(2);
    const token = clients[1]!.token();
    session.world.heroes[1]!.health = 1;
    clients[1]!.client.close();
    run(AUTOPILOT_TICKS + 3);
    expect(session.world.heroes[1]).toBeUndefined();
    toStairs(0);
    clients[0]!.use();
    run(STAIR_TICKS + 3);
    const back = join(token);
    run(3);
    expect(back.floor().level).toBe(FINAL_FLOOR);
    const hero = session.world.heroes[1]!;
    expect(hero.health).toBe(maxHealth(hero));
  });
});

describe("the wait for the last hall", () => {
  it("ends when every connected player has loaded it", () => {
    const { session, run, clients, descend, endCamp } = setup(3);
    // Something said on another floor does not count.
    clients[2]!.loaded();
    descend();
    clients[0]!.loaded();
    endCamp();
    const { world } = session;
    expect(clients[0]!.floor()).toMatchObject({ camp: 0, load: world.tick + world.loadTicks });
    run(60);
    expect(world.enemies).toEqual([]);
    clients[1]!.loaded();
    run(6);
    expect(world.loadTicks).toBeGreaterThan(0);
    // Who loses the connection is not waited for.
    clients[2]!.client.close();
    run(6);
    expect(world.loadTicks).toBe(0);
    expect(world.enemies).toHaveLength(1);
    expect(clients[0]!.floor().load).toBe(0);
  });

  it("has an end when one never says so", () => {
    const { session, run, clients, descend, endCamp } = setup(2);
    descend();
    clients[0]!.loaded();
    endCamp();
    run(LOAD_TICKS);
    expect(session.world.loadTicks).toBe(0);
    expect(session.world.enemies).toHaveLength(1);
  });

  it("asks again after a reload of the page, and those who join meanwhile", () => {
    const { session, run, join, clients, descend, endCamp } = setup(2);
    descend();
    for (const client of clients) client.loaded();
    run(1);
    clients[1]!.client.close();
    run(1);
    const back = join(clients[1]!.token());
    const late = join();
    endCamp();
    expect(session.world.loadTicks).toBeGreaterThan(0);
    back.loaded();
    run(3);
    expect(session.world.loadTicks).toBeGreaterThan(0);
    late.loaded();
    run(3);
    expect(session.world.loadTicks).toBe(0);
  });

  it("begins again there with all that was found after the boss of floor 9 had fallen", () => {
    const { session, run, command, clients, descend, endCamp } = setup(2);
    const { found, gold } = session.world;
    session.world.found = found | 0b101;
    session.world.gold = gold + 70;
    session.world.heroes[1]!.gear[0] = 4;
    descend();
    const kept = structuredClone(session.world.heroes[1]!.gear);
    const had = session.world.gold;
    expect(kept[0]).toBe(4);
    for (const client of clients) client.loaded();
    endCamp();
    // What happens in the hall itself is not kept.
    session.world.gold += 500;
    for (const hero of session.world.heroes) {
      if (hero) Object.assign(hero, { health: 0, secondWindUsed: true });
    }
    run(3);
    expect(session.phase).toBe("over");
    command("retry");
    expect(session.world.room.level).toBe(FINAL_FLOOR);
    expect(session.world).toMatchObject({ found: found | 0b101, gold: had });
    expect(session.world.heroes[1]!.gear).toEqual(kept);
  });

  it("is there after a restart onto floor 10 too, with everybody up and whole", () => {
    const { session, run, command, clients, descend, endCamp } = setup(2);
    descend();
    for (const client of clients) client.loaded();
    endCamp();
    for (const hero of session.world.heroes) {
      if (hero) Object.assign(hero, { health: 0, secondWindUsed: true });
    }
    run(3);
    expect(session.phase).toBe("over");
    command("retry");
    const { world } = session;
    expect([world.room.level, session.phase]).toEqual([FINAL_FLOOR, "running"]);
    for (const hero of world.heroes) if (hero) expect(hero.health).toBe(maxHealth(hero));
    endCamp();
    expect(world.loadTicks).toBeGreaterThan(0);
    for (const client of clients) client.loaded();
    run(3);
    expect(world.loadTicks).toBe(0);
  });
});
