import {
  MemoryNetwork,
  PROTOCOL_VERSION,
  decodeServerMessage,
  encodeMessage,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { TICK_RATE } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { PLANS, WARNING_SECONDS, type Plan } from "../src/limits";
import { Session } from "../src/session";

function setup(plan: Plan) {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("CODE", network.server, 1, () => `token-${++tokens}`, "key");
  session.plan = plan;
  const heard: ServerMessage[] = [];
  const connect = (role: "client" | "admin", first: string) => {
    const peer = network.connect(role);
    peer.onReliable((text) => heard.push(decodeServerMessage(text)!));
    peer.sendReliable(first);
    network.advance(1);
    return peer;
  };
  const join = () =>
    connect("client", encodeMessage({ type: "join", version: PROTOCOL_VERSION, name: "" }));
  const lead = connect("admin", encodeMessage({ type: "auth", key: "key" }));
  const start = (): void => {
    lead.sendReliable(encodeMessage({ type: "admin", command: "start" }));
    network.advance(1);
  };
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds * TICK_RATE; t++) session.tick();
    network.advance(1);
  };
  return { session, heard, join, start, run };
}

describe("session limits", () => {
  it("takes 2 players on a trial and 10 on a team session", () => {
    for (const [plan, players] of [
      ["trial", 2],
      ["team", 10],
    ] as const) {
      const { heard, join } = setup(plan);
      for (let i = 0; i < players; i++) join();
      expect(heard.filter((m) => m.type === "welcome")).toHaveLength(players);
      expect(heard.some((m) => m.type === "full")).toBe(false);
      join();
      expect(heard.some((m) => m.type === "full")).toBe(true);
    }
  });

  it("counts the time of a session nobody is ticking", () => {
    const { session, join, start } = setup("trial");
    let clock = 0;
    session.now = () => clock;
    start();
    clock = PLANS.trial.seconds * 1000;
    // Nobody ticked it: the server only asks for the time.
    session.checkTime();
    expect(session.phase).toBe("ended");
    join();
    expect(session.phase).toBe("ended");
  });

  it("ends a booked session at the end of its time, started or not", () => {
    for (const started of [false, true]) {
      const { session, heard, start } = setup("team");
      let clock = 0;
      session.now = () => clock;
      session.closeBy(1000 * 1000);
      clock = 400 * 1000;
      if (started) {
        start();
        // What is left of the booked time, not the plan's four hours.
        expect(heard).toContainEqual({ type: "timeLeft", seconds: 600 });
      }
      clock = 1000 * 1000 - 1;
      session.checkTime();
      expect(session.phase).not.toBe("ended");
      clock = 1000 * 1000;
      session.checkTime();
      expect(session.phase).toBe("ended");
    }
  });

  it("warns ten minutes before the end and then ends", () => {
    const { session, heard, join, start, run } = setup("trial");
    join();
    run(30);
    start();
    heard.length = 0;
    const { seconds } = PLANS.trial;
    run(seconds - WARNING_SECONDS - 1);
    expect(heard.filter((m) => m.type === "timeLeft")).toHaveLength(0);
    run(1);
    expect(heard.filter((m) => m.type === "timeLeft")).toEqual([
      // To the player and to the lead.
      { type: "timeLeft", seconds: WARNING_SECONDS },
      { type: "timeLeft", seconds: WARNING_SECONDS },
    ]);
    run(WARNING_SECONDS - 1);
    expect(session.phase).toBe("running");
    run(1);
    expect(session.phase).toBe("ended");
    expect(heard.some((m) => m.type === "ended")).toBe(true);
  }, 60_000);
});
