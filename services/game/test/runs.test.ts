/** The run of a booked session outlives a restart of the game server. */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  HeroClass,
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  webSocketTransport,
  type AdminCommand,
  type Played,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { EnemyState, RunResult } from "@couch-crawl/sim";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import type { Booked } from "../src/bookings";
import { DecisionStore, digest } from "../src/decisions";
import { MAX_TRIES, RunStore, STEADY_MS } from "../src/runs";
import { startGameServer, type GameServer } from "../src/server";
import { AUTOPILOT_TICKS, Session } from "../src/session";

const KEY = "admin-key";
const HOST = "host-key";
const CODE = "ABCDEFGH";
const HOUR = 3_600_000;

let folder: string;
let stores: { settled(): Promise<void> }[] = [];
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "runs-"))));
afterEach(async () => {
  await Promise.all(stores.map((store) => store.settled()));
  stores = [];
  rmSync(folder, { recursive: true });
  vi.restoreAllMocks();
});
const file = (code = CODE): string => join(folder, `${code}.json`);

/** Tokens and floors are other ones in each run of the server. */
let count = 0;

/** One run of the game server, with what the runs before it have kept. */
function start() {
  const runs = new RunStore(folder);
  const decisions = new DecisionStore(join(folder, "decisions"));
  stores.push(runs, decisions);
  const network = new MemoryNetwork();
  const seed = 100 * ++count;
  const session = new Session(CODE, network.server, seed, () => `t${++count}`, KEY);
  session.hostKey = HOST;
  session.spawnPacks = true;
  session.closeBy(session.now() + 3 * HOUR);
  session.decisions = decisions.of(CODE, Date.now() + 3 * HOUR);
  const saved = runs.take(CODE, Date.now() + 3 * HOUR);
  if (saved) session.restore(saved);
  session.onChange = () => runs.keep(CODE, session.saved);
  const connect = (role: "client" | "admin", hello: string) => {
    const client = network.connect(role);
    const messages: ServerMessage[] = [];
    client.onReliable((text) => messages.push(decodeServerMessage(text)!));
    client.sendReliable(hello);
    network.advance(1);
    const welcome = messages.find((m) => m.type === "welcome");
    const resumed = messages.find((m) => m.type === "resumed")?.floor;
    const { token = "", slot = -1 } = welcome ?? {};
    return { client, messages, first: messages[0]?.type, token, slot, resumed };
  };
  const enter = (token?: string, name = "P", heroClass?: 0 | 1 | 2) =>
    connect("client", encodeMessage(joinMessage(name, token, true, heroClass)));
  const enterHost = () =>
    connect(
      "client",
      encodeMessage(joinMessage("H", undefined, false, undefined, undefined, HOST)),
    );
  const lead = () => connect("admin", encodeMessage({ type: "auth", key: KEY }));
  const command = (command: AdminCommand, slot?: number): void => {
    const { client } = lead();
    const at = slot === undefined ? {} : { slot };
    client.sendReliable(encodeMessage({ type: "admin", command, ...at }));
    network.advance(1);
    client.close();
    network.advance(1);
  };
  const run = (ticks: number): void => {
    for (let t = 0; t < ticks; t++) {
      if (session.active) session.tick();
      network.advance(1);
    }
  };
  /** Takes the stairs, and through the camp behind them. */
  const travel = (way: 1 | -1 = 1): void => {
    Object.assign(session.world, { travel: way, clearedTicks: 1, enemies: [], campTicks: 0 });
    run(1);
    session.world.campTicks = Math.min(session.world.campTicks, 1);
    run(1);
  };
  return { runs, decisions, session, enter, enterHost, lead, command, run, travel };
}
type Run = ReturnType<typeof start>;

/** The server stops, however it does, and another run of it begins. */
async function restart({ runs, decisions }: Run): Promise<Run> {
  await Promise.all([runs.settled(), decisions.settled()]);
  return start();
}

/** Two players on floor 2, with something to lose. */
function onFloorTwo() {
  const before = start();
  const [ada, bo] = [
    before.enter(undefined, "Ada", HeroClass.Cleric),
    before.enter(undefined, "Bo", HeroClass.Ranger),
  ];
  before.command("start");
  before.travel();
  Object.assign(before.session.world, { gold: 40, cageKeys: 2 });
  before.session.world.heroes[ada.slot]!.gear = [3, 0, 2];
  before.travel();
  return { before, ada, bo };
}
const level = ({ session }: Run) => session.world.room.level;

describe("a run after a restart of the game server", () => {
  it("goes on at the start of the floor, with everybody's hero", async () => {
    const { before, ada, bo } = onFloorTwo();
    before.command("lock");
    const color = before.session.players.values().next().value!.member.color;
    const [boons] = before.session.world.heroes.map((h) => [...(h?.boons ?? [])]);
    // Lost: it is from the middle of the floor.
    before.session.world.gold = 999;
    before.run(30);
    const left = before.session.saved!.endsIn;

    const after = await restart(before);
    expect(after.session).toMatchObject({ phase: "running", locked: true });
    expect(level(after)).toBe(2);
    expect(after.session.world).toMatchObject({ gold: 40, cageKeys: 2, deepest: 2 });
    expect(after.session.world.room.seed).toBe(before.session.world.room.seed);
    expect(Math.abs(after.session.saved!.endsIn - left)).toBeLessThan(5000);

    const back = after.enter(ada.token, "Ada");
    expect(back).toMatchObject({ first: "welcome", slot: ada.slot, token: ada.token, resumed: 2 });
    const hero = after.session.world.heroes[ada.slot]!;
    expect(hero).toMatchObject({ heroClass: HeroClass.Cleric, gear: [3, 0, 2] });
    // The boon of this floor is picked anew.
    expect(boons!.reduce((a, b) => a + b, 0)).toBe(1);
    expect(hero.boons.reduce((a, b) => a + b, 0)).toBe(0);
    expect(hero.offer).toHaveLength(3);
    expect(after.session.players.values().next().value!.member.color).toBe(color);
    expect(after.enter(bo.token).slot).toBe(bo.slot);
    // Told once, and a stranger is still kept out.
    expect(after.enter(bo.token).resumed).toBeUndefined();
    expect(after.enter().first).toBe("locked");
  });

  it("waits for the first player, and its camp for the others", async () => {
    const { before, ada, bo } = onFloorTwo();
    const after = await restart(before);
    const { world } = after.session;
    const { campTicks } = world;
    expect(campTicks).toBeGreaterThan(0);
    expect(after.session.active).toBe(false);
    // The host and the lead alone set nothing going either.
    expect(after.enterHost().resumed).toBe(2);
    expect(after.lead().resumed).toBe(2);
    after.run(AUTOPILOT_TICKS + 10);
    expect(world.campTicks).toBe(campTicks);
    expect(world.heroes[bo.slot]).toBeDefined();

    /** Nothing from the merchant either. */
    const pick = (token: string, index: number): void => {
      const { client } = after.enter(token);
      client.sendReliable(encodeMessage({ type: "boon", index }));
      client.sendReliable(encodeMessage({ type: "shop", act: "done", ware: -1, target: -1 }));
    };
    pick(ada.token, 0);
    after.run(120);
    expect(world.heroes[ada.slot]!.picked).toBe(0);
    expect(world.campTicks).toBeGreaterThan(0);
    pick(bo.token, 1);
    after.run(5);
    expect(world.campTicks).toBe(0);
  });

  it("does not wait for ever, and whoever comes later has their hero all the same", async () => {
    const { before, ada, bo } = onFloorTwo();
    const after = await restart(before);
    after.enter(bo.token);
    after.run(AUTOPILOT_TICKS + 10);
    expect(after.session.world.heroes[ada.slot]).toBeUndefined();
    // Nor after one more restart.
    const third = await restart(after);
    expect(third.enter(ada.token)).toMatchObject({ first: "welcome", resumed: 2 });
    const { slot } = third.session.players.values().next().value!;
    expect(third.session.world.heroes[slot]!.gear).toEqual([3, 0, 2]);
  });

  it("after a boss has fallen goes on below, and the lead can still go back there", async () => {
    const { before, ada } = onFloorTwo();
    before.travel();
    before.run(3);
    const { world } = before.session;
    const boss = world.enemies.find((e) => e.id === world.bosses[0]?.id)!;
    Object.assign(boss, { state: EnemyState.Walk, immune: false, health: 0 });
    before.run(3);
    expect(world.bossesBeaten).toBe(1);
    expect(level(before)).toBe(3);

    const after = await restart(before);
    expect(level(after)).toBe(4);
    expect(after.session.world.bossesBeaten).toBe(1);
    expect(after.enter(ada.token).resumed).toBe(4);
    after.travel();
    after.travel();
    expect(level(after)).toBe(6);
    const third = await restart(after);
    expect(level(third)).toBe(6);
    // Not where it went on: nobody is told that it did.
    third.command("retry");
    expect(level(third)).toBe(4);
    expect(third.enter(ada.token)).toMatchObject({ first: "welcome", resumed: undefined });
    expect(third.session.world.heroes[ada.slot]!.gear[0]).toBe(3);
  });

  it("goes on upstairs where the party had gone back up", async () => {
    const { before, ada } = onFloorTwo();
    before.session.world.explored.add(7);
    before.travel(-1);
    expect(level(before)).toBe(1);
    const { broken, exploredBefore } = before.session.world;
    const after = await restart(before);
    expect(level(after)).toBe(1);
    expect(after.session.world).toMatchObject({ deepest: 2, campTicks: 0, gold: 40 });
    expect(after.session.world.broken).toEqual(broken);
    expect(after.session.world.exploredBefore.get(2)).toEqual(exploredBefore.get(2));
    expect(after.enter(ada.token).resumed).toBe(1);
  });

  it("goes on from the surface, or paused, as it was", async () => {
    const before = start();
    const ada = before.enter(undefined, "Ada", HeroClass.Ranger);
    before.command("start");
    before.command("pause");
    const after = await restart(before);
    expect(after.session.phase).toBe("paused");
    expect(after.enter(ada.token)).toMatchObject({ resumed: 0, slot: ada.slot });
    after.run(10);
    expect(level(after)).toBe(0);
    expect(after.session.world.runTicks).toBe(0);
    after.command("resume");
    after.run(10);
    expect(after.session.world).toMatchObject({ spawnPacks: true, runTicks: 10 });
    expect(after.session.world.heroes[ada.slot]!.heroClass).toBe(HeroClass.Ranger);
  });

  it("a party that has just fallen gets the floor once more", async () => {
    const { before } = onFloorTwo();
    for (const h of before.session.world.heroes) if (h) h.health = 0;
    before.session.world.result = RunResult.Wiped;
    before.run(1);
    expect(before.session.phase).toBe("over");
    const after = await restart(before);
    expect(after.session).toMatchObject({ phase: "running" });
    expect(level(after)).toBe(2);
  });

  it("still names the website or not, as the lead has said", async () => {
    const { before } = onFloorTwo();
    expect((await restart(before)).session.saved).toMatchObject({ website: true });
    const { before: other } = onFloorTwo();
    const { saved } = other.session;
    other.session.restore({ ...saved!, website: false });
    expect(other.session.saved).toMatchObject({ website: false });
    // Files of an earlier program do not say.
    other.session.restore({ ...saved!, website: undefined });
    expect(other.session.saved).toMatchObject({ website: true });
  });

  it("is a lobby with the clock where it was, once the run is won or the session ended", async () => {
    const { before, ada } = onFloorTwo();
    before.command("lock");
    before.session.world.result = RunResult.Won;
    before.run(1);
    let after = await restart(before);
    expect(after.session).toMatchObject({ phase: "lobby", locked: true });
    expect(after.enter(ada.token)).toMatchObject({ first: "welcome", resumed: undefined });
    expect(after.enter().first).toBe("locked");
    const left = after.session.saved!.endsIn;
    expect(left).toBeLessThan(3 * HOUR);

    after.command("end");
    // Also if the lead locks what is over.
    after.command("lock");
    after = await restart(after);
    expect(after.session).toMatchObject({ phase: "lobby", locked: false });
    expect(after.session.saved!.members).toEqual([]);
    expect(Math.abs(after.session.saved!.endsIn - left)).toBeLessThan(5000);
    expect(after.enter().first).toBe("welcome");
  });

  it("lets the camps wait only once for somebody a bot plays for", async () => {
    const { before, ada, bo } = onFloorTwo();
    before.command("bot", bo.slot);
    const after = await restart(before);
    const { client } = after.enter(ada.token);
    const { world } = after.session;
    const done = (): void => {
      client.sendReliable(encodeMessage({ type: "boon", index: 0 }));
      client.sendReliable(encodeMessage({ type: "shop", act: "done", ware: -1, target: -1 }));
      after.run(5);
    };
    done();
    expect(world.campTicks).toBeGreaterThan(0);
    after.run(AUTOPILOT_TICKS);
    expect(world.heroes[bo.slot]).toMatchObject({ bot: true, expected: false });
    expect(world.campTicks).toBe(0);
    // The next camp ends as soon as Ada is done.
    Object.assign(world, { travel: 1, clearedTicks: 1, enemies: [] });
    after.run(3);
    expect(world.room.level).toBe(3);
    expect(world.campTicks).toBeGreaterThan(0);
    done();
    expect(world.campTicks).toBe(0);
    expect(world.heroes[bo.slot]).toBeDefined();
    // Bo's hero then still has the usual half minute once nobody else is there.
    client.close();
    after.run(AUTOPILOT_TICKS - 10);
    expect(world.heroes[bo.slot]).toBeDefined();
    after.run(20);
    expect(world.heroes[bo.slot]).toBeUndefined();
    expect(after.enter(bo.token).slot).toBe(bo.slot);
  });

  it("keeps mutes and bots for those who are not back yet", async () => {
    const { before, ada, bo } = onFloorTwo();
    before.command("bot", bo.slot);
    let after = await restart(before);
    after.command("mute", ada.slot);
    after.enter(ada.token);
    after.enter(bo.token);
    const members = () => [...after.session.players.values()].map((p) => p.member);
    expect(members()).toMatchObject([
      { muted: true, bot: false },
      { muted: false, bot: true },
    ]);
    after = await restart(after);
    after.command("remove", bo.slot);
    expect(after.enter(bo.token).first).toBe("removed");
    after.enter(ada.token);
    expect(members()).toMatchObject([{ muted: true }]);
  });
});

describe("the file of a run", () => {
  it("names nobody, and what stands in it lets nobody in", async () => {
    const { before, ada } = onFloorTwo();
    const seat = before.session.seatFor("anna@example.com");
    const { client } = before.lead();
    client.sendReliable(encodeMessage({ type: "reward", text: "Pizza with Carla" }));
    before.enter(seat, "Anna");
    await before.runs.settled();
    const text = readFileSync(file(), "utf8");
    expect(statSync(file()).mode & 0o777).toBe(0o600);
    for (const secret of [ada.token, seat, KEY, HOST, "Ada", "Bo", "Anna", "anna", "Carla"]) {
      expect(text).not.toContain(`"${secret}`);
      expect(text).not.toContain(`${secret}"`);
    }
    expect(text).toContain(digest(seat));
    before.command("lock");
    const after = await restart(before);
    expect(after.enter(digest(ada.token)).first).toBe("locked");
    expect(after.enter(`#${digest(ada.token)}`).first).toBe("locked");
    expect(after.enter(seat).first).toBe("welcome");
  });

  it("is not there before a run has begun", async () => {
    const before = start();
    before.enter();
    before.command("lock");
    await before.runs.settled();
    expect(existsSync(file())).toBe(false);
  });

  it("is dropped with a line in the log if it does not fit this version", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { before } = onFloorTwo();
    await before.runs.settled();
    const good = readFileSync(file(), "utf8");
    type Saved = {
      floor: { run: { format: number; world: Record<string, unknown> }; heroes: object };
      members: { slot: unknown }[];
      [key: string]: unknown;
    };
    const spoil: ((saved: Saved) => void)[] = [
      (saved) => (saved.floor.run.format = 0),
      (saved) => delete saved.floor.run.world.cageKeys,
      (saved) => (saved.floor.run.world.novelty = 1),
      (saved) => (saved.floor.run.world.questDone = [0]),
      (saved) => (saved.floor.run.world.gold = null),
      (saved) => Object.assign(Object.values(saved.floor.heroes)[0]!, { boons: [1] }),
      (saved) => (saved.members[1]!.slot = saved.members[0]!.slot),
      (saved) => delete saved.since,
    ];
    for (const change of spoil) {
      const saved = JSON.parse(good) as Saved;
      change(saved);
      writeFileSync(file(), JSON.stringify(saved));
      logged.mockClear();
      const server = await startGameServer({
        port: 0,
        bookings: async () => booking,
        runFolder: folder,
      });
      await fetch(`http://127.0.0.1:${server.port}/sessions/${CODE}`);
      expect(server.sessions.get(CODE)).toMatchObject({ phase: "lobby", locked: false });
      expect(logged.mock.calls).toEqual([[expect.stringContaining("dropped")]]);
      await server.close();
      expect(existsSync(file())).toBe(false);
    }
    writeFileSync(file(), good.slice(0, 200));
    const store = new RunStore(folder);
    expect(store.take(CODE, Date.now() + HOUR)).toBeUndefined();
    await store.settled();
    expect(existsSync(file())).toBe(false);
  });

  it("goes when the time is over, also if the server was off then", async () => {
    const { before } = onFloorTwo();
    const { saved } = before.session;
    await before.runs.settled();
    let now = 1000;
    const store = new RunStore(folder, () => now);
    stores.push(store);
    for (const [code, until] of [
      ["AAAAAAAA", 2000],
      ["BBBBBBBB", 3000],
    ] as const) {
      store.take(code, until);
      store.keep(code, saved);
    }
    await store.settled();
    now = 2000;
    store.sweep();
    await store.settled();
    expect(existsSync(file("AAAAAAAA"))).toBe(false);
    expect(existsSync(file("BBBBBBBB"))).toBe(true);
    // What a crash left half written.
    writeFileSync(`${file("BBBBBBBB")}.new`, "{");
    now = 3000;
    const next = new RunStore(folder, () => now);
    await next.settled();
    expect(readdirSync(folder)).not.toContain("BBBBBBBB.json");
    expect(readdirSync(folder)).not.toContain("BBBBBBBB.json.new");
  });

  it("is given up when the server does not last with it", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { before } = onFloorTwo();
    await before.runs.settled();
    let now = Date.now();
    const take = async (steady = false): Promise<boolean> => {
      const store = new RunStore(folder, () => now);
      const found = store.take(CODE, now + HOUR) !== undefined;
      if (steady) now += STEADY_MS;
      store.sweep();
      await store.settled();
      return found;
    };
    for (let i = 1; i < MAX_TRIES; i++) expect(await take()).toBe(true);
    expect(await take(true)).toBe(true);
    for (let i = 0; i < MAX_TRIES; i++) expect(await take()).toBe(true);
    expect(logged).not.toHaveBeenCalled();
    expect(await take()).toBe(false);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(existsSync(file())).toBe(false);
  });

  it("that cannot be written is tried again", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { before } = onFloorTwo();
    const { saved } = before.session;
    const gone = join(folder, "later");
    const store = new RunStore(gone);
    rmSync(gone, { recursive: true });
    store.take(CODE, Date.now() + HOUR);
    store.keep(CODE, saved);
    await store.settled();
    expect(logged).toHaveBeenCalledTimes(1);
    mkdirSync(gone);
    store.sweep();
    await store.settled();
    expect(existsSync(join(gone, `${CODE}.json`))).toBe(true);
  });
});

const booking: Booked = {
  ...{ plan: "team", start: "2027-01-05T00:00:00.000Z", startsIn: 0, endsIn: HOUR },
  ...{ adminKey: KEY, pictures: "none" },
};

describe("a game server with a booked session", () => {
  let server: GameServer | undefined;
  let booked: Booked | undefined;
  beforeEach(() => void (booked = booking));
  afterEach(() => server?.close());
  const run = async (): Promise<Session> => {
    server = await startGameServer({
      ...{ port: 0, bookings: async () => booked, bookingCheckMs: 10, runFolder: folder },
    });
    return ask();
  };
  const ask = async (): Promise<Session> => {
    await fetch(`http://127.0.0.1:${server!.port}/sessions/${CODE}`);
    return server!.sessions.get(CODE)!;
  };
  const enter = (token?: string): Promise<{ token: string; close: () => void }> => {
    const socket = new WebSocket(`ws://127.0.0.1:${server!.port}/s/${CODE}?role=client`);
    const transport = webSocketTransport(socket, "client");
    transport.sendReliable(encodeMessage(joinMessage("P", token, true)));
    return new Promise((done) =>
      transport.onReliable((text) => {
        const message = decodeServerMessage(text);
        if (message?.type === "welcome") {
          done({ token: message.token, close: () => transport.close() });
        }
      }),
    );
  };
  const begin = async (): Promise<{ session: Session; token: string }> => {
    const session = await run();
    const { token } = await enter();
    const socket = new WebSocket(`ws://127.0.0.1:${server!.port}/s/${CODE}?role=admin`);
    const lead = webSocketTransport(socket, "admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: KEY }));
    lead.sendReliable(encodeMessage({ type: "admin", command: "start" }));
    await vi.waitFor(() => expect(session.phase).toBe("running"));
    Object.assign(session.world, { clearedTicks: 1 });
    await vi.waitFor(() => expect(session.world.room.level).toBe(1));
    return { session, token };
  };

  it("deletes the run with the booking, while it runs or was off", async () => {
    await begin();
    await vi.waitFor(() => expect(existsSync(file())).toBe(true));
    booked = undefined;
    await vi.waitFor(() => expect(existsSync(file())).toBe(false));
    await server!.close();
    expect(existsSync(file())).toBe(false);
    booked = booking;
    await begin();
    await server!.close();
    expect(existsSync(file())).toBe(true);
    booked = undefined;
    server = await startGameServer({
      ...{ port: 0, bookings: async () => booked, bookingCheckMs: 10, runFolder: folder },
    });
    await vi.waitFor(() => expect(existsSync(file())).toBe(false));
  });

  it("goes on with the counts, also of a server that was killed", async () => {
    const told: [id: string, played: Played][] = [];
    const again = async (from: string): Promise<Session> => {
      server = await startGameServer({
        ...{ port: 0, bookings: async () => booked, bookingCheckMs: 10, runFolder: from },
        played: async (_, id, played) => (told.push([id, played]), true),
      });
      return ask();
    };
    const session = await again(folder);
    const { token } = await enter();
    await enter();
    const socket = new WebSocket(`ws://127.0.0.1:${server!.port}/s/${CODE}?role=admin`);
    const lead = webSocketTransport(socket, "admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: KEY }));
    lead.sendReliable(encodeMessage({ type: "admin", command: "start" }));
    await vi.waitFor(() => expect(session.phase).toBe("running"));
    // Without a new floor or a boss: it is written all the same.
    Object.assign(session.world, { found: 0b11, deepest: 4 });
    const kept = () => JSON.parse(readFileSync(file(), "utf8")).tally;
    await vi.waitFor(() => expect(kept().played).toMatchObject({ secrets: 2, floor: 4 }));
    // As a killed server leaves it: nothing is told or written any more.
    const copy = join(folder, "copy");
    mkdirSync(copy);
    writeFileSync(join(copy, `${CODE}.json`), readFileSync(file()));
    const { id } = kept();
    await server!.close();
    told.length = 0;
    const next = await again(copy);
    expect(next.phase).toBe("running");
    await enter(token);
    await server!.close();
    server = undefined;
    const [last, played] = told.at(-1)!;
    expect(last).toBe(id);
    expect(played).toMatchObject({ players: 2, runs: 1, reconnects: 1, floor: 4, secrets: 2 });
  });

  it("goes on with the run also after an error has closed the session", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { session, token } = await begin();
    Object.defineProperty(session.world, "drops", {
      get: () => {
        throw new Error("broken");
      },
    });
    await vi.waitFor(() => expect(server!.sessions.has(CODE)).toBe(false));
    const next = await ask();
    expect(next).not.toBe(session);
    expect(next).toMatchObject({ phase: "running" });
    expect(next.world.room.level).toBe(1);
    expect((await enter(token)).token).toBe(token);
  });
});
