/** Everybody else is down, and the last one standing is connected but does nothing. */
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
import { ARENA, RunResult, generateFloor, type Room } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { BOTS_ALONE_TICKS, IDLE_TICKS, IDLE_WARNING_TICKS, Session } from "../src/session";

type Message = Parameters<typeof encodeMessage>[0];

/** A run without fiends; every page sends its controls in every tick, as the game does. */
function setup(players: number, room: Room = ARENA) {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("TEST", network.server, 5, () => `t${++tokens}`, "key", room);
  const clients: ReturnType<typeof join>[] = [];
  function run(ticks: number): void {
    for (let i = 0; i < ticks; i++) {
      for (const client of clients) client.send();
      network.advance(1);
      session.tick();
    }
    network.advance(1);
  }
  function join(token?: string) {
    const client = network.connect("client");
    const heard: ServerMessage[] = [];
    client.onReliable((text) => heard.push(decodeServerMessage(text)!));
    client.sendReliable(encodeMessage(joinMessage("", token)));
    let seq = 0;
    const page = {
      heard,
      buttons: 0,
      stickX: 0,
      open: true,
      send: (): void => {
        const { buttons, stickX, open } = page;
        if (!open) return;
        const input = encodeInput({ seq: ++seq, stickX, stickY: 0, buttons });
        client.sendUnreliable(new Uint8Array(input));
      },
      say: (message: Message): void => client.sendReliable(encodeMessage(message)),
      close: (): void => {
        page.open = false;
        client.close();
        network.advance(1);
      },
      token: () => (heard.find((m) => m.type === "welcome") as { token: string }).token,
      /** When a bot takes over, as last told. */
      until: (): number =>
        (heard.filter((m) => m.type === "idle").at(-1) as { until: number } | undefined)?.until ??
        0,
      bot: (slot: number): boolean =>
        heard
          .filter((m) => m.type === "roster")
          .at(-1)!
          .players.find((p) => p.slot === slot)!.bot,
    };
    network.advance(1);
    return page;
  }
  for (let i = 0; i < players; i++) clients.push(join());
  const lead = network.connect("admin");
  lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
  const command = (name: AdminCommand, slot?: number): void => {
    const to = slot === undefined ? {} : { slot };
    lead.sendReliable(encodeMessage({ type: "admin", command: name, ...to }));
    run(1);
  };
  session.spawnPacks = true;
  command("start");
  session.world.packsSpawned = session.world.packsSpawned.map(() => true);
  const hero = (slot: number) => session.world.heroes[slot]!;
  const fell = (...slots: number[]): void => {
    for (const slot of slots) Object.assign(hero(slot), { health: 0, secondWindUsed: true });
  };
  return { session, clients, run, join, command, hero, fell };
}

describe("the last one standing does nothing", () => {
  it("is warned first, alone, and then a bot helps the others up", () => {
    const { session, clients, run, hero, fell } = setup(3);
    Object.assign(hero(0), { x: 100, y: 100 });
    Object.assign(hero(1), { x: 300, y: 100 });
    Object.assign(hero(2), { x: 700, y: 400 });
    // Nothing done before the others fell counts.
    run(IDLE_TICKS * 2);
    expect(clients[2]!.until()).toBe(0);
    fell(0, 1);
    run(IDLE_WARNING_TICKS - 3);
    expect(clients[2]!.until()).toBe(0);
    run(5);
    const until = clients[2]!.until();
    expect(until - session.world.tick).toBeGreaterThan(IDLE_TICKS - IDLE_WARNING_TICKS - 10);
    expect([clients[0]!.until(), clients[1]!.until()]).toEqual([0, 0]);
    run(until - session.world.tick - 3);
    expect(hero(2).bot).toBe(false);
    // Told once, not over and over.
    expect(clients[2]!.heard.filter((m) => m.type === "idle")).toHaveLength(1);
    run(6);
    expect(hero(2).bot).toBe(true);
    expect(clients[2]!.until()).toBe(0);
    expect(clients[2]!.bot(2)).toBe(true);
    run(BOTS_ALONE_TICKS / 2);
    expect([hero(0).health > 0, hero(1).health > 0]).toEqual([true, true]);
    expect(session.world.result).toBe(RunResult.None);

    // Back with one press.
    clients[2]!.say({ type: "back" });
    run(2);
    expect(hero(2).bot).toBe(false);
  });

  it("is given all the time again by any sign of the player", () => {
    const signs: ((page: ReturnType<typeof setup>["clients"][0]) => void)[] = [
      (page) => (page.buttons = Button.Attack),
      (page) => (page.stickX = 1),
      (page) => page.say({ type: "back" }),
      (page) => page.say({ type: "chat", text: "one moment" }),
      (page) => page.say({ type: "signal", signal: "here", on: true }),
    ];
    for (const sign of signs) {
      const { clients, run, hero, fell } = setup(3);
      fell(0, 1);
      // Out of reach of the fallen.
      Object.assign(hero(2), { x: hero(0).x + 200 });
      const page = clients[2]!;
      run(IDLE_TICKS - 10);
      expect(page.until()).toBeGreaterThan(0);
      sign(page);
      run(3);
      Object.assign(page, { buttons: 0, stickX: 0 });
      expect(page.until()).toBe(0);
      run(IDLE_WARNING_TICKS - 30);
      expect(page.until()).toBe(0);
      expect(hero(2).bot).toBe(false);
      run(60);
      expect(page.until()).toBeGreaterThan(0);
    }
  });

  it("does not run out in a pause", () => {
    const { session, clients, run, command, hero, fell } = setup(3);
    fell(0, 1);
    Object.assign(hero(2), { x: hero(0).x + 200 });
    run(IDLE_WARNING_TICKS + 30);
    const left = clients[2]!.until() - session.world.tick;
    command("pause");
    run(IDLE_TICKS * 2);
    expect(clients[2]!.until()).toBe(0);
    command("resume");
    run(3);
    expect(hero(2).bot).toBe(false);
    expect(Math.abs(clients[2]!.until() - session.world.tick - left)).toBeLessThan(10);
  });

  it("leaves everybody alone as long as one of those standing plays", () => {
    const { clients, run, hero, fell } = setup(4);
    fell(0, 1);
    for (const slot of [2, 3]) Object.assign(hero(slot), { x: hero(0).x + 200 });
    clients[3]!.buttons = Button.Attack;
    run(IDLE_TICKS * 2);
    expect(hero(2).bot).toBe(false);
    expect(clients[2]!.until()).toBe(0);
    // Now both do nothing, and both are warned before anything happens.
    clients[3]!.buttons = 0;
    run(IDLE_WARNING_TICKS + 20);
    expect([hero(2).bot, hero(3).bot]).toEqual([false, false]);
    expect(clients[2]!.until()).toBeGreaterThan(0);
    expect(clients[3]!.until()).toBe(clients[2]!.until());
    run(IDLE_TICKS - IDLE_WARNING_TICKS);
    expect([hero(2).bot, hero(3).bot]).toEqual([true, true]);
  });

  for (const how of ["falls", "disconnects"] as const) {
    it(`has the whole time and the whole warning once the last active one ${how}`, () => {
      const { session, clients, run, hero, fell } = setup(4);
      fell(0);
      for (const slot of [1, 2, 3]) Object.assign(hero(slot), { x: hero(0).x + 300 });
      for (const slot of [1, 2]) clients[slot]!.buttons = Button.Attack;
      run(IDLE_TICKS + 300);
      const idle = clients[3]!;
      expect(idle.heard.some((m) => m.type === "idle")).toBe(false);
      fell(1);
      if (how === "falls") fell(2);
      else {
        clients[2]!.close();
        // The autopilot would help the fallen up.
        session.world.heroes[2]!.health = 0;
      }
      const since = session.world.tick;
      run(IDLE_WARNING_TICKS - 5);
      expect(idle.heard.some((m) => m.type === "idle")).toBe(false);
      expect(hero(3).bot).toBe(false);
      run(10);
      const warning = IDLE_TICKS - IDLE_WARNING_TICKS;
      expect(idle.until() - session.world.tick).toBeGreaterThan(warning - 10);
      run(idle.until() - session.world.tick - 3);
      expect(hero(3).bot).toBe(false);
      run(6);
      expect(hero(3).bot).toBe(true);
      expect(session.world.tick - since).toBeGreaterThanOrEqual(IDLE_TICKS);
    });
  }

  it("does not count while nobody waits: all are up, or only those with a bot are down", () => {
    const { clients, run, command, hero, fell } = setup(3);
    command("bot", 0);
    command("bot", 1);
    fell(0, 1);
    Object.assign(hero(2), { x: hero(0).x + 200 });
    run(IDLE_TICKS + 60);
    expect(hero(2).bot).toBe(false);
    expect(clients[2]!.heard.some((m) => m.type === "idle")).toBe(false);
  });

  it("warns anew whoever has just reloaded the page", () => {
    const { session, clients, run, join, hero, fell } = setup(3);
    fell(0, 1);
    Object.assign(hero(2), { x: hero(0).x + 200 });
    run(IDLE_TICKS - 30);
    const old = clients.pop()!;
    old.close();
    // The autopilot would help those who lie near.
    Object.assign(hero(2), { x: hero(0).x + 400 });
    clients.push(join(old.token()));
    run(60);
    expect(hero(2).bot).toBe(false);
    expect(clients[2]!.until()).toBe(0);
    run(IDLE_WARNING_TICKS);
    expect(clients[2]!.until()).toBeGreaterThan(session.world.tick);
  });

  it("gets the bot to friends anywhere on a floor in time", () => {
    // On the floors of a boss they would lie in his arena, and he has a say in it.
    for (const level of [1, 5, 8]) {
      const { session, run, hero, fell } = setup(3, generateFloor(3, level));
      const { spawn, exit } = session.world.room;
      Object.assign(hero(2), spawn);
      Object.assign(hero(0), exit);
      Object.assign(hero(1), exit);
      fell(0, 1);
      run(IDLE_TICKS + BOTS_ALONE_TICKS - 60);
      expect(hero(0).health, `floor ${level}`).toBeGreaterThan(0);
      expect(session.world.result).toBe(RunResult.None);
    }
  });

  it("ends the run if no bot gets anybody up", () => {
    const { session, clients, run, hero, fell } = setup(3);
    fell(0, 1);
    /** Held where it is, as behind something it cannot pass. */
    const held = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) {
        Object.assign(hero(2), { x: 100, y: 100 });
        run(1);
      }
    };
    for (const slot of [0, 1]) Object.assign(hero(slot), { x: 700, y: 400 });
    held(IDLE_TICKS + BOTS_ALONE_TICKS - 30);
    expect(hero(2).bot).toBe(true);
    expect(session.phase).toBe("running");
    held(60);
    expect(session.world.result).toBe(RunResult.Wiped);
    expect(session.phase).toBe("over");
    expect(clients[0]!.heard.some((m) => m.type === "summary")).toBe(true);
  });
});
