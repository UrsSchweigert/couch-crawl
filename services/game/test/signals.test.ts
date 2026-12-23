import { describe, expect, it } from "vitest";
import {
  HeroClass,
  MemoryNetwork,
  SIGNAL_COOLDOWN_MS,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  type HeroClassValue,
  type ServerMessage,
  type Signal,
} from "@couch-crawl/protocol";
import { ARENA } from "@couch-crawl/sim";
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
      call: (signal: Signal) => send(encodeMessage({ type: "signal", signal })),
      got: () => messages.flatMap((m) => (m.type === "signal" ? [`${m.slot} ${m.signal}`] : [])),
    };
  };
  return { join, wait: (ms: number): void => void (now += ms) };
}

const { Warrior, Cleric, Ranger } = HeroClass;

describe("calls in a session", () => {
  it("sends 'to me' to every other player and 'help' to the healers only", () => {
    const { join } = setup();
    const [a, b, c] = [join("Ada", Warrior), join("Bo", Cleric), join("Cy", Ranger)];
    a.call("here");
    a.call("help");
    expect(a.got()).toEqual([]);
    expect(b.got()).toEqual(["0 here", "0 help"]);
    expect(c.got()).toEqual(["0 here"]);
  });

  it("sends 'help' to everyone when no other player is a healer", () => {
    const { join } = setup();
    const [a, b, c] = [join("Ada", Cleric), join("Bo", Warrior), join("Cy", Ranger)];
    a.call("help");
    expect([b.got(), c.got()]).toEqual([["0 help"], ["0 help"]]);
  });

  it("takes one of each kind in the cooldown, and nothing that is no signal", () => {
    const { join, wait } = setup();
    const [a, b] = [join("Ada", Warrior), join("Bo", Cleric)];
    a.call("here");
    a.call("here");
    a.call("help");
    a.send(JSON.stringify({ type: "signal", signal: "dance" }));
    expect(b.got()).toEqual(["0 here", "0 help"]);
    wait(SIGNAL_COOLDOWN_MS);
    a.call("here");
    expect(b.got()).toHaveLength(3);
  });
});
