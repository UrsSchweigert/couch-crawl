/** The vote on going on below the King, and what comes after it (docs/specs/foundry.md, #159). */
import * as levels from "@couch-crawl/protocol";
import {
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  type AdminCommand,
  type ServerMessage,
} from "@couch-crawl/protocol";
import {
  CASTING_HALL,
  FOUNDRY_FIRST,
  EnemyState,
  FINAL_FLOOR,
  RunResult,
  TICK_RATE,
  generateFloor,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { OFFER_SECONDS, PLANS, type Plan } from "../src/limits";
import { decided, neededOf } from "../src/offer";
import { RunStore } from "../src/runs";
import { Session, VOTE_TICKS } from "../src/session";
import { Tally } from "../src/tally";

type Offer = Extract<ServerMessage, { type: "offer" }>;
type Lead = Extract<ServerMessage, { type: "lead" }>;

/** A run that begins in the last hall, and a lead at the controls. */
function setup(players: number, plan: Plan = "team") {
  const network = new MemoryNetwork();
  let tokens = 0;
  const makeToken = (): string => `t${++tokens}`;
  const room = generateFloor(5, FINAL_FLOOR);
  const session = new Session("TEST", network.server, 5, makeToken, "key", room);
  const tally = (session.tally = new Tally(TICK_RATE));
  let time = 1e9;
  session.now = () => time;
  session.plan = plan;
  session.spawnPacks = true;
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      network.advance(1);
      session.tick();
    }
    network.advance(1);
  };
  const lead = network.connect("admin");
  const told: ServerMessage[] = [];
  lead.onReliable((text) => told.push(decodeServerMessage(text)!));
  const send = (message: Parameters<typeof encodeMessage>[0]): void => {
    lead.sendReliable(encodeMessage(message));
    network.advance(1);
  };
  send({ type: "auth", key: "key" });
  const command = (name: AdminCommand): void => {
    send({ type: "admin", command: name });
    run(6);
  };
  const join = (token?: string) => {
    const client = network.connect("client");
    const heard: ServerMessage[] = [];
    client.onReliable((text) => heard.push(decodeServerMessage(text)!));
    client.sendReliable(encodeMessage(joinMessage("", token)));
    run(6);
    const all = <T extends ServerMessage["type"]>(type: T) =>
      heard.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
    return {
      ...{ client, heard, all },
      token: () => all("welcome")[0]!.token,
      slot: () => all("welcome")[0]!.slot,
      offer: (): Offer | undefined => all("offer").at(-1),
      summary: () => all("summary").at(-1),
      vote: (yes: boolean): void => {
        client.sendReliable(encodeMessage({ type: "deeper", yes }));
        run(6);
      },
    };
  };
  const clients = Array.from({ length: players }, () => join());
  command("start");
  const fell = (): void => {
    for (const { id } of [...session.world.bosses]) {
      const boss = session.world.enemies.find((e) => e.id === id);
      if (boss) Object.assign(boss, { state: EnemyState.Walk, immune: false, health: 0 });
    }
    run(6);
  };
  /** Into the hall and the King down. */
  const win = (): void => {
    for (const hero of session.world.heroes) if (hero) Object.assign(hero, { x: 380, y: 480 });
    run(6);
    fell();
  };
  const wipe = (): void => {
    for (const hero of session.world.heroes) {
      if (hero) Object.assign(hero, { health: 0, secondWindUsed: true });
    }
    run(6);
  };
  /** Down the stairs that the party has taken, and ready there. */
  const settle = (level: number): void => {
    run(200);
    expect(session.world.room.level).toBe(level);
    session.world.campTicks = session.world.campTicks && 1;
    run(6);
    session.world.loadTicks = session.world.loadTicks && 1;
    run(6);
  };
  /** As if the party had taken the stairs down. */
  const down = (): void => {
    Object.assign(session.world, { travel: 1, clearedTicks: 3 });
    settle(session.world.room.level! + 1);
  };
  /** Through the Foundry and down in the Casting Hall, in the fight. */
  const arrive = (): void => {
    run(200);
    settle(session.world.room.level!);
    while (session.world.room.level! < CASTING_HALL) down();
    for (const hero of session.world.heroes) if (hero) Object.assign(hero, { x: 480, y: 480 });
    run(6);
  };
  return {
    ...{
      network,
      session,
      tally,
      run,
      command,
      join,
      clients,
      win,
      wipe,
      settle,
      down,
      arrive,
      fell,
      send,
    },
    pass: (seconds: number) => void (time += seconds * 1000),
    leadSees: () => told.filter((m): m is Lead => m.type === "lead").at(-1)!,
    progress: () => told.filter((m) => m.type === "progress").at(-1)!,
    rewards: () => told.filter((m) => m.type === "reward"),
  };
}

const LEFT = PLANS.team.seconds - OFFER_SECONDS;

describe("the rule of the vote", () => {
  it.each([
    [1, 1],
    [2, 2],
    [3, 2],
    [6, 4],
    [10, 6],
  ])("needs more than half: of %i players %i", (players, needed) => {
    expect(neededOf(players)).toBe(needed);
    const said = (yes: number, no: number) => [
      ...Array<boolean | undefined>(yes).fill(true),
      ...Array<boolean | undefined>(no).fill(false),
      ...Array<boolean | undefined>(players - yes - no).fill(undefined),
    ];
    for (let yes = 0; yes <= players; yes++) {
      for (let no = 0; no <= players - yes; no++) {
        const open = yes >= needed ? true : no > players - needed ? false : undefined;
        expect(decided(said(yes, no), false), `${yes} yes, ${no} no`).toBe(open);
        // With the time up silence is a no.
        expect(decided(said(yes, no), true)).toBe(yes >= needed);
      }
    }
  });

  it("stays on a tie, and decides nothing with nobody there before the time is up", () => {
    expect(decided([true, true, false, false], false)).toBe(false);
    expect(decided([], false)).toBeUndefined();
    expect(decided([], true)).toBe(false);
  });

  it("is about the floors as the simulation numbers them", () => {
    expect([levels.LAST_HALL, levels.CASTING_HALL]).toEqual([FINAL_FLOOR, CASTING_HALL]);
  });
});

describe("the offer after the King", () => {
  it.each([1, 2, 3, 6, 10])("takes %i players down once more than half want to", (players) => {
    const { session, clients, win, run, leadSees } = setup(players);
    win();
    const needed = neededOf(players);
    expect(session.phase).toBe("over");
    expect(clients[0]!.offer()).toMatchObject({ yes: [], voters: players, needed, own: -1 });
    clients.slice(0, needed).forEach((client, i) => {
      expect(session.phase).toBe("over");
      // The lead hears of the party once a second.
      run(TICK_RATE);
      expect(leadSees().vote).toMatchObject({ yes: i, needed, voters: players });
      client.vote(true);
    });
    expect(session.phase).toBe("running");
    expect(session.world.result).toBe(RunResult.None);
    for (const client of clients) expect(client.offer()).toMatchObject({ until: 0 });
    expect(leadSees().vote).toBeUndefined();
  });

  it.each([1, 2, 3, 6, 10])("lets %i players stay once more than half can no longer", (players) => {
    const { session, clients, win } = setup(players);
    win();
    const enough = players - neededOf(players) + 1;
    clients.slice(0, enough).forEach((client) => {
      expect(clients[0]!.offer()!.until).toBeGreaterThan(0);
      client.vote(false);
    });
    expect(clients[0]!.offer()).toMatchObject({ until: 0 });
    expect(session).toMatchObject({ phase: "over", world: { result: RunResult.Won } });
    expect(clients[0]!.summary()).toMatchObject({ won: true, floor: FINAL_FLOOR });
  });

  it("is over after two minutes, and who has said nothing does not want to", () => {
    const { session, clients, win, run } = setup(3);
    win();
    clients[0]!.vote(true);
    run(VOTE_TICKS - 30);
    expect(clients[1]!.offer()!.until).toBeGreaterThan(session.world.tick);
    run(40);
    expect(clients[1]!.offer()).toMatchObject({ until: 0 });
    expect(session.phase).toBe("over");
    // Too late.
    for (const client of clients) client.vote(true);
    expect(session.phase).toBe("over");
  });

  it("can be thought over, and names nobody who has said no", () => {
    const { session, clients, win } = setup(3);
    win();
    clients[0]!.vote(true);
    expect(clients[1]!.offer()).toMatchObject({ yes: [clients[0]!.slot()], own: -1 });
    clients[0]!.vote(false);
    expect(clients[0]!.offer()).toMatchObject({ yes: [], own: 0 });
    expect(clients[1]!.offer()).toEqual({ ...clients[2]!.offer()!, yes: [], own: -1 });
    clients[0]!.vote(true);
    clients[2]!.vote(true);
    expect(session.phase).toBe("running");
  });

  it("comes with 75 minutes left and not with less", () => {
    const enough = setup(1);
    enough.pass(LEFT);
    enough.win();
    expect(enough.clients[0]!.offer()).toMatchObject({ voters: 1 });
    const late = setup(1);
    late.pass(LEFT + 1);
    late.win();
    late.clients[0]!.vote(true);
    expect(late.clients[0]!.offer()).toBeUndefined();
    expect(late.session.phase).toBe("over");
  });

  it("never comes in a trial, which is shorter than that", () => {
    expect(PLANS.trial.seconds).toBeLessThan(OFFER_SECONDS);
    const { session, clients, win } = setup(1, "trial");
    win();
    clients[0]!.vote(true);
    expect(clients[0]!.offer()).toBeUndefined();
    expect(session).toMatchObject({ phase: "over", world: { result: RunResult.Won } });
  });

  it("does not come after a defeat", () => {
    const { clients, session, run, wipe } = setup(1);
    run(6);
    wipe();
    clients[0]!.vote(true);
    expect(clients[0]!.offer()).toBeUndefined();
    expect(session.phase).toBe("over");
  });
});

describe("who has a vote", () => {
  it("counts anew when somebody leaves, and whoever comes back votes anew", () => {
    const { session, clients, win, run, join } = setup(4);
    win();
    clients[0]!.vote(true);
    clients[1]!.vote(true);
    expect(clients[0]!.offer()).toMatchObject({ voters: 4, needed: 3 });
    const token = clients[1]!.token();
    clients[1]!.client.close();
    run(6);
    expect(clients[0]!.offer()).toMatchObject({ yes: [clients[0]!.slot()], voters: 3, needed: 2 });
    const back = join(token);
    expect(back.summary()).toMatchObject({ won: true });
    expect(back.offer()).toMatchObject({ own: -1, voters: 4, needed: 3 });
    // Two are enough of those who are left.
    clients[2]!.vote(true);
    expect(session.phase).toBe("over");
    clients[3]!.client.close();
    run(6);
    expect(session.phase).toBe("running");
  });

  it("has none played by a bot, until they are back at the controls", () => {
    const { session, clients, win, send, run } = setup(3);
    win();
    clients[0]!.vote(true);
    send({ type: "admin", command: "bot", slot: clients[0]!.slot() });
    run(6);
    expect(clients[1]!.offer()).toMatchObject({ yes: [], voters: 2, needed: 2 });
    clients[1]!.vote(true);
    // Voting is being back.
    clients[0]!.vote(true);
    expect(session.phase).toBe("running");
  });

  it("waits with nobody there, and ends when the time is up", () => {
    const { session, clients, win, run, leadSees } = setup(1);
    win();
    clients[0]!.client.close();
    run(60);
    expect(leadSees().vote).toMatchObject({ yes: 0, voters: 0 });
    run(VOTE_TICKS);
    expect(leadSees().vote).toBeUndefined();
    expect(session.phase).toBe("over");
  });
});

describe("the lead's controls during the vote", () => {
  it("pause it, with its time standing still, and it goes on where it was", () => {
    const { session, tally, clients, win, run, command, leadSees, join } = setup(3);
    win();
    clients[0]!.vote(true);
    const { seconds } = leadSees().vote!;
    command("pause");
    expect(session.phase).toBe("paused");
    run(VOTE_TICKS + 60);
    clients[1]!.vote(true);
    expect(session.phase).toBe("paused");
    expect(leadSees().vote).toMatchObject({ yes: 1, seconds });
    // Who comes in a pause sees it too.
    const late = join();
    expect(late.summary()).toMatchObject({ won: true });
    expect(late.offer()).toMatchObject({ voters: 4, needed: 3 });
    command("resume");
    expect(session).toMatchObject({ phase: "over", world: { result: RunResult.Won } });
    expect(tally.played.won).toBe(1);
    expect(clients[0]!.all("summary")).toHaveLength(1);
    const { until } = clients[0]!.offer()!;
    expect(until - session.world.tick).toBeGreaterThan((seconds - 2) * TICK_RATE);
    clients[1]!.vote(true);
    clients[2]!.vote(true);
    expect(session.phase).toBe("running");
  });

  it("begin a new run, and nothing is left of the vote", () => {
    const { session, clients, win, command, leadSees } = setup(2);
    win();
    clients[0]!.vote(true);
    command("restart");
    expect(session.phase).toBe("running");
    expect(clients[0]!.offer()).toMatchObject({ until: 0 });
    expect(leadSees().vote).toBeUndefined();
    clients[1]!.vote(true);
    expect(session.world.room.level).toBe(FINAL_FLOOR);
  });

  it("end the session, which was won", () => {
    const { session, clients, win, command } = setup(2);
    win();
    command("end");
    expect(session.phase).toBe("ended");
    expect(clients[0]!.summary()).toMatchObject({ won: true, floor: FINAL_FLOOR });
    expect(clients[0]!.heard.at(-1)).toEqual({ type: "ended" });
  });
});

describe("below the King", () => {
  /** One player who has voted for it, down there. */
  function below() {
    const all = setup(1);
    all.send({ type: "reward", text: "Pizza" });
    all.win();
    all.clients[0]!.vote(true);
    return { ...all, player: all.clients[0]! };
  }

  it("a fall leaves the win, and the lead can restart from there as often as they like", () => {
    const { session, tally, player, arrive, wipe, command, progress, run } = below();
    const gold = (session.world.gold = 77);
    run(6);
    expect(progress()).toMatchObject({ retry: FOUNDRY_FIRST, result: RunResult.None });
    arrive();
    expect(progress()).toMatchObject({ retry: CASTING_HALL, floor: CASTING_HALL });
    for (let i = 0; i < 2; i++) {
      session.world.gold = 0;
      wipe();
      expect(session.phase).toBe("over");
      expect(player.summary()).toMatchObject({ won: true, bosses: 4, floor: 13, reward: "Pizza" });
      // Nobody is asked again: one vote for each King beaten.
      expect(player.offer()).toMatchObject({ until: 0 });
      command("retry");
      expect(session.phase).toBe("running");
      expect(session.world).toMatchObject({ bossesBeaten: 4, result: RunResult.None, gold });
      arrive();
    }
    expect(tally.played).toMatchObject({ won: 1, floor: 13, allHands: 0, fell: { 13: 2 } });
  });

  it("every stairs down in the Foundry is a place to restart from", () => {
    const { session, tally, player, settle, down, wipe, command, progress, run } = below();
    settle(FOUNDRY_FIRST);
    wipe();
    expect(player.summary()).toMatchObject({ won: true, floor: 11, reward: "Pizza" });
    command("retry");
    settle(FOUNDRY_FIRST);
    session.world.gold = 50;
    down();
    session.world.gold = 0;
    wipe();
    expect(progress()).toMatchObject({ retry: 12, result: RunResult.Wiped });
    command("retry");
    run(200);
    expect(session.world).toMatchObject({ gold: 50, room: { level: 12 }, bossesBeaten: 4 });
    expect(tally.played).toMatchObject({ won: 1, floor: 12, fell: { 11: 1, 12: 1 } });
    expect(tally.played.allHands).toBeUndefined();
  });

  it("the end of the session in the Foundry shows the win over the King", () => {
    const { player, settle, command } = below();
    settle(FOUNDRY_FIRST);
    command("end");
    expect(player.summary()).toMatchObject({ won: true, floor: FINAL_FLOOR, reward: "Pizza" });
  });

  it("all four beaten is told and counted by itself, and is no second win", () => {
    const { session, tally, player, arrive, fell } = below();
    arrive();
    fell();
    expect(session).toMatchObject({ phase: "over", world: { result: RunResult.Won } });
    expect(player.summary()).toMatchObject({ won: true, bosses: 5, floor: 13, reward: "Pizza" });
    expect(player.offer()).toMatchObject({ until: 0 });
    expect(tally.played).toMatchObject({ won: 1, floor: 13, bosses: 4, allHands: 1, fell: {} });
  });

  it("the end of the session in the fight shows the win over the King", () => {
    const { player, arrive, command } = below();
    arrive();
    command("end");
    expect(player.summary()).toMatchObject({ won: true, floor: FINAL_FLOOR, reward: "Pizza" });
    expect(player.all("state").at(-1)).toMatchObject({ phase: "over" });
  });

  it("what was promised for the win can no longer be changed", () => {
    const { send, rewards, arrive } = below();
    arrive();
    send({ type: "reward", text: "Nothing" });
    expect(rewards().at(-1)).toMatchObject({ text: "Pizza" });
  });

  it("a restart of the server goes on there, and still knows that the King was beaten", () => {
    const { session, arrive } = below();
    arrive();
    const store = new RunStore();
    const until = 1e9 + PLANS.team.seconds * 1000;
    store.take("TEST", until);
    store.keep("TEST", session.saved);
    const saved = store.take("TEST", until)!;
    const again = setup(0);
    again.session.restore(saved);
    expect(again.session.world.room.level).toBe(CASTING_HALL);
    expect(again.session.world).toMatchObject({ bossesBeaten: 4, result: RunResult.None });
    again.command("end");
    const late = again.join();
    expect(late.summary()).toMatchObject({ won: true, floor: FINAL_FLOOR });
  });

  it("a restart of the server loses the promise, and the lead can give it once more", () => {
    const { session, arrive } = below();
    arrive();
    const store = new RunStore();
    const until = 1e9 + PLANS.team.seconds * 1000;
    store.take("TEST", until);
    store.keep("TEST", session.saved);
    const again = setup(0);
    again.session.restore(store.take("TEST", until)!);
    again.send({ type: "reward", text: "Pizza" });
    again.send({ type: "reward", text: "Nothing" });
    expect(again.rewards().at(-1)).toMatchObject({ text: "Pizza" });
  });
});
