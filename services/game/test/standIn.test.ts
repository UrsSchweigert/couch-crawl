/** The team lead lets a bot play for somebody who is away for a while, and the player comes back. */
import {
  Button,
  HeroClass,
  MemoryNetwork,
  decodeServerMessage,
  encodeInput,
  encodeMessage,
  joinMessage,
  type AdminCommand,
  type HeroClassValue,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { ARENA, dummyEnemy, startCamp } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { AUTOPILOT_TICKS, Session } from "../src/session";

function setup(classes: HeroClassValue[]) {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("TEST", network.server, 5, () => `t${++tokens}`, "key", ARENA);
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      network.advance(1);
      session.tick();
    }
    network.advance(1);
  };
  const lead = network.connect("admin");
  lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
  const command = (name: AdminCommand, slot?: number): void => {
    lead.sendReliable(
      encodeMessage({ type: "admin", command: name, ...(slot === undefined ? {} : { slot }) }),
    );
    run(1);
  };
  const join = (heroClass: HeroClassValue, token?: string) => {
    const client = network.connect("client");
    const heard: ServerMessage[] = [];
    client.onReliable((text) => heard.push(decodeServerMessage(text)!));
    client.sendReliable(encodeMessage(joinMessage("", token, false, heroClass)));
    run(1);
    let seq = 0;
    return {
      client,
      heard,
      say: (message: Parameters<typeof encodeMessage>[0]): void => {
        client.sendReliable(encodeMessage(message));
        run(1);
      },
      press: (buttons: number, stickX = 0): void => {
        const input = encodeInput({ seq: ++seq, stickX, stickY: 0, buttons });
        client.sendUnreliable(new Uint8Array(input));
        run(1);
      },
      token: () => (heard.find((m) => m.type === "welcome") as { token: string }).token,
      roster: () => heard.filter((m) => m.type === "roster").at(-1)!.players,
    };
  };
  const clients = classes.map((heroClass) => join(heroClass));
  command("start");
  const hero = (slot: number) => session.world.heroes[slot]!;
  const apart = (a: number, b: number): number =>
    Math.hypot(hero(a).x - hero(b).x, hero(a).y - hero(b).y);
  return { session, run, command, join, clients, hero, apart };
}

const { Warrior, Cleric, Ranger } = HeroClass;

describe("a bot in place of a player", () => {
  it("plays the same hero, and everybody is told", () => {
    const { command, clients, hero, run, apart } = setup([Warrior, Ranger]);
    const own = hero(1);
    own.gear = [3, 2, 1];
    own.boons[1] = 2;
    const [gear, boons] = [[...own.gear], [...own.boons]];
    command("bot", 1);
    for (const { roster } of clients) {
      expect(roster().map(({ away, bot }) => [away, bot])).toEqual([
        [false, false],
        [false, true],
      ]);
    }
    Object.assign(hero(0), { x: 100, y: 100 });
    Object.assign(own, { x: 700, y: 400 });
    // What still comes from the page steers nobody.
    clients[1]!.press(Button.Use, 1);
    run(600);
    expect(apart(0, 1)).toBeLessThan(70);
    expect(hero(1)).toBe(own);
    expect(own).toMatchObject({ gear, boons, bot: true, away: true, heroClass: Ranger });
    // Not one of the computer's own: more Clerics than needed never count against a team.
    expect(own.helper).toBe(false);

    command("unbot", 1);
    expect(clients[0]!.roster()[1]).toMatchObject({ bot: false });
    expect(own).toMatchObject({ gear, boons, bot: false, away: false });
    const { x } = own;
    clients[1]!.press(0, 1);
    clients[1]!.press(0, 1);
    expect(own.x).toBeGreaterThan(x);
  });

  it("gives way at once when the player is back, whatever they press first", () => {
    const { command, clients, hero } = setup([Warrior, Cleric]);
    const [, player] = clients;
    const ways = [
      { type: "back" },
      { type: "boon", index: 0 },
      { type: "shop", act: "done", ware: -1, target: -1 },
      { type: "signal", signal: "help", on: true },
    ] as const;
    for (const message of ways) {
      command("bot", 1);
      expect(hero(1).bot).toBe(true);
      player!.say(message);
      expect(hero(1)).toMatchObject({ bot: false, away: false });
      expect(player!.roster()[1]).toMatchObject({ bot: false });
    }
    command("bot", 1);
    player!.say({ type: "chat", text: "back in two minutes" });
    expect(hero(1).bot).toBe(true);
  });

  it("does not swallow the first press of the player with one of its own", () => {
    const { session, command, clients, hero, run } = setup([Warrior, Ranger]);
    const { x, y } = hero(1);
    session.world.enemies.push(dummyEnemy(1, x + 100, y));
    command("bot", 1);
    run(5);
    expect(hero(1).prevButtons & Button.Attack).toBeTruthy();
    hero(1).prevButtons = Button.Dodge;
    hero(1).dodgeHeld = false;
    clients[1]!.say({ type: "back" });
    clients[1]!.press(Button.Dodge);
    expect(hero(1).dodgeTicks).toBeGreaterThan(0);
  });

  it("is switched by the lead only, and only for somebody who is there", () => {
    const { command, clients, hero } = setup([Warrior, Ranger]);
    clients[0]!.say({ type: "admin", command: "bot", slot: 1 });
    expect(hero(1).bot).toBe(false);
    command("bot", 7);
    expect(clients[0]!.roster().some(({ bot }) => bot)).toBe(false);
  });

  it("leaves the boon to the player who comes back during the camp", () => {
    const { session, command, clients, hero, run } = setup([Warrior, Ranger]);
    command("bot", 1);
    startCamp(session.world);
    clients[0]!.say({ type: "boon", index: 0 });
    run(600);
    expect(session.world.campTicks).toBeGreaterThan(0);
    const wanted = hero(1).offer[2]!;
    clients[1]!.say({ type: "boon", index: 2 });
    expect(session.world.campTicks).toBe(0);
    expect(hero(1).boons[wanted]).toBe(1);
    expect(hero(1).bot).toBe(false);
  });

  it("ends the camp without a player who has lost the connection, bot or not", () => {
    const { session, command, clients, run } = setup([Warrior, Ranger]);
    command("bot", 1);
    startCamp(session.world);
    clients[0]!.say({ type: "boon", index: 0 });
    run(60);
    expect(session.world.campTicks).toBeGreaterThan(0);
    clients[1]!.client.close();
    run(2);
    expect(session.world.campTicks).toBe(0);
  });

  it("makes room in a full session once its player is disconnected", () => {
    const { command, clients, hero, run, join } = setup(new Array<HeroClassValue>(10).fill(Ranger));
    const refused = (heard: ServerMessage[]): boolean => heard.some((m) => m.type === "full");
    command("bot", 3);
    command("bot", 4);
    // Still connected: the place is theirs.
    expect(refused(join(Cleric).heard)).toBe(true);
    const own = hero(3);
    own.boons[1] = 2;
    clients[3]!.client.close();
    run(AUTOPILOT_TICKS * 2);
    expect(hero(3)).toBe(own);

    // The same person on another computer, which has no token.
    const other = join(Cleric);
    expect(refused(other.heard)).toBe(false);
    expect(other.roster()).toHaveLength(10);
    expect(other.roster().find(({ slot }) => slot === 3)).toMatchObject({
      away: false,
      bot: false,
    });
    expect(hero(3).heroClass).toBe(Cleric);
    expect(hero(4).bot).toBe(true);
    expect(refused(join(Cleric).heard)).toBe(true);

    // With the first computer again, into the place of the next one: the hero is as it was.
    clients[4]!.client.close();
    run(2);
    const back = join(Ranger, clients[3]!.token());
    expect(refused(back.heard)).toBe(false);
    expect(hero(4).boons[1]).toBe(2);
  });

  it("can be switched on in a pause, and goes on after a new run", () => {
    const { command, clients, hero } = setup([Warrior, Ranger]);
    command("pause");
    command("bot", 1);
    expect(clients[0]!.roster()[1]).toMatchObject({ bot: true });
    command("resume");
    expect(hero(1).bot).toBe(true);
    command("restart");
    expect(hero(1).bot).toBe(true);
  });

  it("keeps the hero in the game when the connection drops, and until a press after it", () => {
    const { command, clients, hero, run, join } = setup([Warrior, Ranger]);
    const own = hero(1);
    command("bot", 1);
    clients[1]!.client.close();
    run(AUTOPILOT_TICKS * 3);
    expect(hero(1)).toBe(own);
    expect(clients[0]!.roster()[1]).toMatchObject({ away: true, bot: true });
    const back = join(Ranger, clients[1]!.token());
    expect(back.roster()[1]).toMatchObject({ away: false, bot: true });
    back.say({ type: "back" });
    expect(hero(1)).toBe(own);
    expect(own).toMatchObject({ bot: false, away: false });
  });

  it("can take over from somebody who has just dropped out, and hand back to nobody", () => {
    const { session, command, clients, hero, run } = setup([Warrior, Ranger]);
    clients[1]!.client.close();
    run(60);
    command("bot", 1);
    run(AUTOPILOT_TICKS * 2);
    expect(hero(1).bot).toBe(true);
    // Without the bot the rest of their 30 seconds runs out.
    command("unbot", 1);
    run(AUTOPILOT_TICKS);
    expect(session.world.heroes[1]).toBeUndefined();
  });

  it("does not keep a session going in which nobody is left", () => {
    const { session, command, clients, run } = setup([Warrior, Ranger]);
    command("bot", 0);
    command("bot", 1);
    for (const { client } of clients) client.close();
    run(AUTOPILOT_TICKS + 1);
    expect(session.active).toBe(false);
  });

  it("does not hear a call for help: then everybody else is called", () => {
    const { command, clients } = setup([Warrior, Cleric, Ranger]);
    const calls = (at: number): number =>
      clients[at]!.heard.filter((m) => m.type === "signal" && m.on).length;
    command("bot", 1);
    clients[0]!.say({ type: "signal", signal: "help", on: true });
    expect(calls(2)).toBe(1);
  });
});
