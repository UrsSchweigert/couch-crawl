/** Whoever joins a run further down does not hold the party up while they look about. */
import { describe, expect, it } from "vitest";
import {
  Button,
  MemoryNetwork,
  decodeServerMessage,
  encodeInput,
  encodeMessage,
  joinMessage,
} from "@couch-crawl/protocol";
import { STAIR_TICKS, generateFloor } from "@couch-crawl/sim";
import { SETTLING_TICKS, Session } from "../src/session";

function setup(level = 1) {
  const network = new MemoryNetwork();
  let tokens = 0;
  const s = new Session(
    "TEST",
    network.server,
    1,
    () => `token-${++tokens}`,
    "key",
    generateFloor(1, level),
  );
  const join = (token?: string, takeover?: boolean) => {
    const client = network.connect("client");
    client.sendReliable(encodeMessage(joinMessage("", token, takeover)));
    network.advance(1);
    return client;
  };
  const run = (ticks: number): void => {
    for (let t = 0; t < ticks; t++) s.tick();
    network.advance(1);
  };
  /** The first two at the open stairs, ready; whoever is third far away. */
  const gather = (): void => {
    const { x, y } = s.world.room.exit!;
    s.world.heroes.forEach((hero, slot) => {
      if (hero) Object.assign(hero, slot < 2 ? { x, y, ready: true } : { x: x + 400, y });
      if (hero) hero.health = 100;
    });
  };
  const start = (): void => {
    s.phase = "running";
    s.world.spawnPacks = true;
    // Nobody is to be beaten while they wait.
    s.world.packsSpawned = s.world.packsSpawned.map(() => true);
  };
  const leaves = (): boolean => {
    gather();
    run(2);
    return s.world.clearedTicks > 0;
  };
  return { network, s, join, run, start, leaves };
}

describe("settling in", () => {
  it("lets the party leave without a newcomer, and is not shown", () => {
    const { s, join, start, leaves, run } = setup();
    join();
    join();
    start();
    join();
    run(1);
    expect(s.world.heroes.map((h) => h?.away).slice(0, 3)).toEqual([false, false, true]);
    expect(leaves()).toBe(true);
  });

  it("ends at once when bots play all the others: then nobody is there to go ahead", () => {
    const { network, s, join, start, run } = setup();
    join();
    join();
    start();
    const lead = network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    for (const slot of [0, 1]) {
      lead.sendReliable(encodeMessage({ type: "admin", command: "bot", slot }));
    }
    network.advance(1);
    join();
    run(1);
    expect(s.world.heroes.map((h) => h?.away).slice(0, 3)).toEqual([true, true, false]);
  });

  it("ends after a minute", () => {
    const { s, join, start, leaves, run } = setup();
    join();
    join();
    start();
    join();
    run(SETTLING_TICKS - 1);
    expect(s.world.heroes[2]!.away).toBe(true);
    run(1);
    expect(s.world.heroes[2]!.away).toBe(false);
    expect(leaves()).toBe(false);
  });

  it("ends when they use something", () => {
    const { s, network, join, start, leaves } = setup();
    join();
    join();
    start();
    const late = join();
    s.tick();
    late.sendUnreliable(
      new Uint8Array(encodeInput({ seq: 1, stickX: 0, stickY: 0, buttons: Button.Use })),
    );
    network.advance(1);
    expect(leaves()).toBe(false);
    expect(s.world.heroes[2]!.away).toBe(false);
  });

  it("ends with a camp, which waits for their choice", () => {
    const { s, join, start, leaves, run } = setup();
    join();
    join();
    start();
    join();
    expect(leaves()).toBe(true);
    run(STAIR_TICKS + 2);
    expect(s.world.campTicks).toBeGreaterThan(0);
    expect(s.world.heroes[2]!.away).toBe(false);
    expect(s.world.heroes[2]!.offer.length).toBeGreaterThan(0);
  });

  it("goes on after a reload, but does not start with one", () => {
    const { s, join, start, run } = setup();
    join();
    join();
    start();
    join();
    run(60);
    join("token-3", true);
    join("token-1", true);
    run(1);
    expect(s.world.heroes.map((h) => h?.away).slice(0, 3)).toEqual([false, false, true]);
  });

  it("is over when nobody else is left to go ahead", () => {
    const { s, join, start, run, network } = setup();
    const first = join();
    start();
    join();
    run(1);
    expect(s.world.heroes[1]!.away).toBe(true);
    first.close();
    network.advance(1);
    run(1);
    expect(s.world.heroes[1]!.away).toBe(false);
  });

  it("is not for the lobby, the surface or a restarted run", () => {
    const below = setup();
    below.join();
    below.join();
    below.run(1);
    expect(below.s.world.heroes[1]!.away).toBe(false);

    const surface = setup(0);
    surface.join();
    surface.start();
    surface.join();
    surface.run(1);
    expect(surface.s.world.heroes[1]!.away).toBe(false);

    const again = setup();
    again.join();
    again.start();
    again.join();
    const lead = again.network.connect("admin");
    lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
    again.network.advance(1);
    lead.sendReliable(encodeMessage({ type: "admin", command: "restart" }));
    again.network.advance(1);
    again.run(1);
    expect(again.s.world.heroes[1]!.away).toBe(false);
  });

  it("is in the roster for as long as the simulation does not count them", () => {
    const { s, network, join, start, run } = setup();
    const first = join();
    /** What the page of the first player was told last. */
    let told: (true | undefined)[] = [];
    first.onReliable((text) => {
      const message = decodeServerMessage(text);
      if (message?.type === "roster") told = message.players.map((p) => p.settling);
    });
    /** Every tick, so that no change is told late. */
    const agrees = (ticks: number): void => {
      for (let t = 0; t < ticks; t++) {
        run(1);
        expect(told.map((settling) => settling === true)).toEqual(
          s.world.heroes.filter((h) => h).map((h) => h!.away),
        );
      }
    };
    join();
    start();
    agrees(2);
    const late = join();
    expect(told).toEqual([undefined, undefined, true]);
    agrees(SETTLING_TICKS - 1);
    expect(told[2]).toBe(true);
    agrees(2);
    expect(told[2]).toBeUndefined();

    late.close();
    network.advance(1);
    const other = join();
    run(1);
    expect(told[3]).toBe(true);
    const use = encodeInput({ seq: 1, stickX: 0, stickY: 0, buttons: Button.Use });
    other.sendUnreliable(new Uint8Array(use));
    network.advance(1);
    run(1);
    expect(s.world.heroes[3]!.away).toBe(false);
    expect(told[3]).toBeUndefined();
  });
});
