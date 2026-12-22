import { describe, expect, it } from "vitest";
import {
  MAX_CHAT_LENGTH,
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { ARENA } from "@couch-crawl/sim";
import { CHAT_BURST, CHAT_REFILL_MS } from "../src/limits";
import { AUTOPILOT_TICKS, Session } from "../src/session";

function setup() {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("TEST", network.server, 1, () => `t${++tokens}`, "key", ARENA);
  let now = 0;
  session.now = () => now;
  const connect = (role: "client" | "admin", first: string) => {
    const transport = network.connect(role);
    const messages: ServerMessage[] = [];
    transport.onReliable((text) => messages.push(decodeServerMessage(text)!));
    const send = (text: string): void => {
      transport.sendReliable(text);
      network.advance(1);
    };
    send(first);
    return {
      transport,
      messages,
      send,
      say: (text: string) => send(encodeMessage({ type: "chat", text })),
      lines: () => messages.flatMap((m) => (m.type === "chat" ? [`${m.slot}: ${m.text}`] : [])),
      refusals: () => messages.flatMap((m) => (m.type === "chatRefused" ? [m.reason] : [])),
      muted: () =>
        messages
          .filter((m) => m.type === "roster")
          .at(-1)!
          .players.filter((p) => p.muted)
          .map((p) => p.name),
    };
  };
  const join = (name: string, token?: string) =>
    connect("client", encodeMessage(joinMessage(name, token)));
  const lead = () => connect("admin", encodeMessage({ type: "auth", key: "key" }));
  const wait = (ms: number): void => void (now += ms);
  return { session, network, connect, join, lead, wait };
}

const mute = (command: "mute" | "unmute", slot: number): string =>
  encodeMessage({ type: "admin", command, slot });

describe("chat in a session", () => {
  it("reaches everybody, the writer included, before the start and in a pause", () => {
    const { session, join } = setup();
    const [a, b] = [join("Ada"), join("Bo")];
    a.say("hello");
    session.phase = "paused";
    b.say("<b>hi</b>");
    for (const player of [a, b]) expect(player.lines()).toEqual(["0: hello", "1: <b>hi</b>"]);
  });

  it("is not kept for those who come later", () => {
    const { join } = setup();
    join("Ada").say("hello");
    expect(join("Bo").lines()).toEqual([]);
  });

  it("takes nothing from a connection that has not joined, nor from the admin controls", () => {
    const { connect, join, lead } = setup();
    const a = join("Ada");
    const stranger = connect("client", encodeMessage({ type: "chat", text: "boo" }));
    lead().say("boo");
    expect(a.lines()).toEqual([]);
    expect(stranger.messages).toEqual([]);
  });

  it("cuts long lines, whatever the client sends", () => {
    const { join } = setup();
    const a = join("Ada");
    a.send(JSON.stringify({ type: "chat", text: "x".repeat(MAX_CHAT_LENGTH * 3) }));
    expect(a.lines()).toEqual([`0: ${"x".repeat(MAX_CHAT_LENGTH)}`]);
  });

  it("stops a flood of one player only, says so, and lets go again with time", () => {
    const { join, wait } = setup();
    const [a, b] = [join("Ada"), join("Bo")];
    for (let i = 0; i < CHAT_BURST + 2; i++) a.say(`line ${i}`);
    expect(b.lines()).toHaveLength(CHAT_BURST);
    expect(a.refusals()).toEqual(["fast", "fast"]);
    expect(b.refusals()).toEqual([]);
    b.say("me");
    expect(a.lines().at(-1)).toBe("1: me");
    wait(CHAT_REFILL_MS);
    a.say("one");
    a.say("two");
    expect(b.lines().at(-1)).toBe("0: one");
    // A long silence saves up no more than the first burst.
    wait(CHAT_REFILL_MS * 100);
    for (let i = 0; i < CHAT_BURST + 1; i++) a.say("again");
    expect(a.refusals()).toHaveLength(4);
  });

  it("does not forget the flood on a reload", () => {
    const { join } = setup();
    const a = join("Ada");
    for (let i = 0; i < CHAT_BURST; i++) a.say("line");
    a.transport.close();
    const again = join("Ada", "t1");
    again.say("line");
    expect(again.refusals()).toEqual(["fast"]);
  });
});

describe("muting", () => {
  it("is the team lead's alone, and is taken back", () => {
    const { join, lead } = setup();
    const [a, b, admin] = [join("Ada"), join("Bo"), lead()];
    a.send(mute("mute", 1));
    b.say("still here");
    expect(a.lines()).toEqual(["1: still here"]);

    admin.send(mute("mute", 1));
    b.say("hey");
    a.say("quiet");
    expect(b.refusals()).toEqual(["muted"]);
    // They go on reading.
    expect(b.lines()).toEqual(["1: still here", "0: quiet"]);
    for (const peer of [a, b, admin]) expect(peer.muted()).toEqual(["Bo"]);

    admin.send(mute("unmute", 1));
    b.say("back");
    expect(a.lines().at(-1)).toBe("1: back");
    expect(admin.muted()).toEqual([]);
  });

  it("holds through a reload, a restart and a long absence", () => {
    const { session, network, join, lead } = setup();
    const [a, b, admin] = [join("Ada"), join("Bo"), lead()];
    admin.send(mute("mute", 1));
    for (const command of ["start", "restart"] as const)
      admin.send(encodeMessage({ type: "admin", command }));
    b.transport.close();
    network.advance(1);
    for (let i = 0; i < AUTOPILOT_TICKS; i++) session.tick();
    network.advance(1);
    const again = join("Bo", "t2");
    again.say("hey");
    expect(again.refusals()).toEqual(["muted"]);
    expect(a.lines()).toEqual([]);
  });

  it("goes with the player, not with the number: whoever gets it next can write", () => {
    const { join, lead } = setup();
    const [a, , admin] = [join("Ada"), join("Bo"), lead()];
    admin.send(mute("mute", 1));
    admin.send(encodeMessage({ type: "admin", command: "remove", slot: 1 }));
    join("Cy").say("hello");
    expect(a.lines()).toEqual(["1: hello"]);
    // Nobody there: nothing happens.
    admin.send(mute("mute", 7));
    expect(admin.muted()).toEqual([]);
  });
});
