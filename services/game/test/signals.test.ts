import { describe, expect, it } from "vitest";
import {
  HeroClass,
  MemoryNetwork,
  SIGNAL_AGAIN_MS,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  type HeroClassValue,
  type ServerMessage,
  type Signal,
} from "@couch-crawl/protocol";
import { ARENA, Ailment, inflict } from "@couch-crawl/sim";
import { Session } from "../src/session";

function setup() {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("TEST", network.server, 1, () => `t${++tokens}`, "key", ARENA);
  let now = 0;
  session.now = () => now;
  const join = (name: string, heroClass: HeroClassValue) => {
    const transport = network.connect("client");
    const messages: ServerMessage[] = [];
    transport.onReliable((text) => messages.push(decodeServerMessage(text)!));
    const send = (text: string): void => {
      transport.sendReliable(text);
      network.advance(1);
    };
    send(encodeMessage({ ...joinMessage(name), heroClass }));
    return {
      send,
      call: (signal: Signal, on = true) => send(encodeMessage({ type: "signal", signal, on })),
      leave: () => {
        network.disconnect(transport);
        network.advance(1);
      },
      // What changes for them, as the game has it: the server may say "on" a second time.
      got: () => {
        const on = new Set<string>();
        return messages.flatMap((m) => {
          if (m.type !== "signal") return [];
          const call = `${m.slot} ${m.signal}`;
          if (on.has(call) === m.on) return [];
          if (m.on) on.add(call);
          else on.delete(call);
          return [`${call} ${m.on ? "on" : "off"}`];
        });
      },
    };
  };
  const lead = network.connect("admin");
  const admin = (text: string): void => {
    lead.sendReliable(text);
    network.advance(1);
  };
  admin(encodeMessage({ type: "auth", key: "key" }));
  const remove = (slot: number): void =>
    admin(encodeMessage({ type: "admin", command: "remove", slot }));
  return { session, join, remove, wait: (ms: number): void => void (now += ms) };
}

const { Warrior, Cleric, Ranger } = HeroClass;

describe("calls in a session", () => {
  it("sends 'to me' to every other player and 'help' to the healers only, and echoes both", () => {
    const { join } = setup();
    const [a, b, c] = [join("Ada", Warrior), join("Bo", Cleric), join("Cy", Ranger)];
    a.call("here");
    a.call("help");
    expect(a.got()).toEqual(["0 here on", "0 help on"]);
    expect(b.got()).toEqual(["0 here on", "0 help on"]);
    expect(c.got()).toEqual(["0 here on"]);
  });

  it("sends 'help' to everyone when no other player is a healer, also to who comes later", () => {
    const { join } = setup();
    const [a, b] = [join("Ada", Cleric), join("Bo", Warrior)];
    a.call("help");
    expect(b.got()).toEqual(["0 help on"]);
    expect(join("Cy", Ranger).got()).toEqual(["0 help on"]);
  });

  it("stays on until turned off, is told to who joins, and ends when the sender goes", () => {
    const { join } = setup();
    const [a, b] = [join("Ada", Warrior), join("Bo", Cleric)];
    a.call("here");
    a.call("here");
    const c = join("Cy", Ranger);
    expect(c.got()).toEqual(["0 here on"]);
    a.call("here", false);
    a.call("here", false);
    expect(b.got()).toEqual(["0 here on", "0 here off"]);
    b.call("here");
    b.leave();
    expect(c.got().slice(-2)).toEqual(["1 here on", "1 here off"]);
  });

  it("sends 'help' to everyone while any friend can help, also when that begins later", () => {
    const { session, join } = setup();
    const [a, b, c] = [join("Ada", Warrior), join("Bo", Cleric), join("Cy", Ranger)];
    a.call("help");
    session.tick();
    expect([b.got(), c.got()]).toEqual([["0 help on"], []]);
    inflict(session.world.heroes[0]!, Ailment.Burrs);
    session.tick();
    session.tick();
    a.call("help", false);
    expect(c.got()).toEqual(["0 help on", "0 help off"]);
  });

  it("sends the call of a poisoned hero to the healers alone, of a confused one to everyone", () => {
    for (const [ailment, heard] of [
      [Ailment.Poisoned, []],
      [Ailment.Confused, ["0 help on"]],
    ] as const) {
      const { session, join } = setup();
      const [a, b, c] = [join("Ada", Warrior), join("Bo", Cleric), join("Cy", Ranger)];
      inflict(session.world.heroes[0]!, ailment);
      a.call("help");
      session.tick();
      expect([b.got(), c.got()]).toEqual([["0 help on"], heard]);
    }
  });

  it("tells the others anew when the only healer goes", () => {
    const { join } = setup();
    const [a, b, c] = [join("Ada", Warrior), join("Bo", Cleric), join("Cy", Ranger)];
    a.call("help");
    expect(c.got()).toEqual([]);
    b.leave();
    expect(c.got()).toEqual(["0 help on"]);
  });

  it("ends the calls of a player the team lead removes", () => {
    const { join, remove } = setup();
    const [a, b] = [join("Ada", Warrior), join("Bo", Cleric)];
    a.call("here");
    remove(0);
    expect(b.got()).toEqual(["0 here on", "0 here off"]);
  });

  it("does not go on again at once, and takes nothing that is no signal", () => {
    const { join, wait } = setup();
    const [a, b] = [join("Ada", Warrior), join("Bo", Cleric)];
    a.call("here");
    a.call("here", false);
    a.call("here");
    a.send(JSON.stringify({ type: "signal", signal: "dance", on: true }));
    a.send(JSON.stringify({ type: "signal", signal: "help" }));
    expect(b.got()).toEqual(["0 here on", "0 here off"]);
    wait(SIGNAL_AGAIN_MS);
    a.call("here");
    expect(b.got()).toHaveLength(3);
  });
});
