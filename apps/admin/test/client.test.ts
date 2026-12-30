import { describe, expect, it } from "vitest";
import {
  ALL_QUESTS,
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
} from "@couch-crawl/protocol";
import { Session } from "../../../services/game/src/session";
import { Photographer } from "../../../services/game/src/photographer";
import { AdminClient } from "../src/client";
import { QUEST_CHOICES } from "../src/quests";

function setup(key: string) {
  const network = new MemoryNetwork();
  const session = new Session("TEST", network.server, 1, () => "token", "key");
  const client = new AdminClient(network.connect("admin"), key);
  network.advance(1);
  network.advance(1);
  return { network, session, client };
}

describe("admin client", () => {
  it("follows the session and sends commands", () => {
    const { network, session, client } = setup("key");
    expect(client).toMatchObject({ status: "ready", phase: "lobby", locked: false });
    let changes = 0;
    client.onChange = () => changes++;
    client.send("lock");
    network.advance(1);
    network.advance(1);
    expect(session.locked).toBe(true);
    expect(client.locked).toBe(true);
    expect(changes).toBeGreaterThan(0);
  });

  it("tells the news of the party apart, so that a page without them need not draw anew", () => {
    const { network, session, client } = setup("key");
    network.connect("client").sendReliable(encodeMessage(joinMessage("Ada")));
    const run = (ticks: number): void => {
      for (let i = 0; i < ticks; i++) {
        network.advance(1);
        session.tick();
      }
      network.advance(1);
    };
    run(120);
    const told = { lead: 0, other: 0 };
    client.onLead = () => told.lead++;
    client.onChange = () => told.other++;
    session.world.gold = 77;
    run(120);
    expect(client.lead?.gold).toBe(77);
    expect(told).toEqual({ lead: 1, other: 0 });
  });

  it("switches the shared link off and on", () => {
    const { network, session, client } = setup("key");
    expect(client.shared).toBe(true);
    for (const on of [false, true]) {
      client.send(on ? "share" : "unshare");
      network.advance(1);
      network.advance(1);
      expect([session.shared, client.shared]).toEqual([on, on]);
    }
  });

  it("hands a hero to a bot and back", () => {
    const { network, client } = setup("key");
    network.connect("client").sendReliable(encodeMessage(joinMessage("Ada")));
    network.advance(1);
    for (const bot of [true, false]) {
      client.send(bot ? "bot" : "unbot", 0);
      network.advance(1);
      network.advance(1);
      expect(client.roster).toMatchObject([{ slot: 0, name: "Ada", bot }]);
    }
  });

  it("switches the holiday decorations off and on", () => {
    const { network, client } = setup("key");
    expect(client.decorations).toBe(true);
    for (const on of [false, true]) {
      client.setDecorations(on);
      network.advance(1);
      network.advance(1);
      expect(client.decorations).toBe(on);
    }
  });

  it("switches the website's address at the end off and on, where the server can", () => {
    const { network, client } = setup("key");
    expect(client.website).toBe(true);
    for (const on of [false, true]) {
      client.setWebsite(on);
      network.advance(1);
      network.advance(1);
      expect(client.website).toBe(on);
    }
  });

  it("switches pictures where they can be kept, and nowhere else", () => {
    const { network, session, client } = setup("key");
    expect(client.pictures).toBe("none");
    const told: boolean[] = [];
    const store = { keep: async () => true, switch: async (on: boolean) => void told.push(on) };
    session.photographer = new Photographer(
      store,
      () => "0".repeat(32),
      () => 0,
    );
    for (const on of [false, true]) {
      client.setPictures(on);
      network.advance(1);
      network.advance(1);
      expect(client.pictures).toBe(on ? "on" : "off");
    }
    expect(told[0]).toBe(false);
  });

  it("unticks quests, of which there are all at first", () => {
    const { network, session, client } = setup("key");
    expect([client.quests, session.quests]).toEqual([ALL_QUESTS, ALL_QUESTS]);
    for (const mask of [3, 60, 2, 0]) {
      client.setQuests(mask);
      network.advance(1);
      network.advance(1);
      expect([client.quests, session.quests]).toEqual([mask, mask]);
    }
    // Every quest has its tick, and none has two.
    expect(QUEST_CHOICES.reduce((sum, { mask }) => sum + mask, 0)).toBe(ALL_QUESTS);
  });

  it("follows the run, brings a player to the party and intervenes", () => {
    const network = new MemoryNetwork();
    let time = 0;
    const session = new Session("TEST", network.server, 1, () => "token", "key");
    session.now = () => time;
    const player = network.connect("client");
    const seen: string[] = [];
    player.onReliable((text) => seen.push(decodeServerMessage(text)!.type));
    player.sendReliable(encodeMessage(joinMessage("Anna")));
    const client = new AdminClient(network.connect("admin"), "key");
    const flush = () => {
      for (let i = 0; i < 3; i++) network.advance(1);
    };
    flush();
    expect(client.progress).toMatchObject({ floor: 0, used: 0, limit: 4 * 3600, target: 10 });
    client.send("intervene");
    flush();
    // Not before the start, which brings a new world.
    expect(client.progress!.left).toBe(2);
    client.send("start");
    flush();
    expect(client.progress!.used).toBe(1);
    time = 600_000;
    client.send("intervene");
    flush();
    expect(client.progress).toMatchObject({ target: 10, left: 1, used: 600 });
    expect(client.note).toBe("Done: Old Clapper is weakened.");
    expect(seen).toContain("intervention");
    expect(seen).not.toContain("progress");
    client.send("bring", 0);
    flush();
    expect(client.note).toBe("Anna was not moved: nobody else is on their feet.");

    // A page loaded again gets the times from the server.
    time = 900_000;
    const again = new AdminClient(network.connect("admin"), "key");
    flush();
    expect(again.progress).toMatchObject({ used: 900, left: 1 });
  });

  it("counts the time from the start, also when nothing else changes", () => {
    const network = new MemoryNetwork();
    const session = new Session("TEST", network.server, 1, () => "token", "key");
    const client = new AdminClient(network.connect("admin"), "key");
    const flush = () => {
      for (let i = 0; i < 3; i++) network.advance(1);
    };
    flush();
    // A floor further down: the start changes neither floor nor boss.
    session.world.deepest = 1;
    client.send("lock");
    flush();
    client.send("start");
    session.world.deepest = 1;
    flush();
    expect(client.progress!.used).toBe(1);
  });

  it("says where the run goes on after a restart of the game server", () => {
    const network = new MemoryNetwork();
    let peer = 0;
    network.server.onReliable((_, from) => (peer = from));
    const client = new AdminClient(network.connect("admin"), "key");
    network.advance(1);
    for (const [floor, from] of [
      [5, "the start of floor 5"],
      [0, "the surface"],
    ] as const) {
      network.server.sendReliable(encodeMessage({ type: "resumed", floor }), peer);
      network.advance(1);
      expect(client.note).toBe(`The game server was restarted. The run goes on from ${from}.`);
    }
  });

  it("says when the key is wrong", () => {
    const { network, client } = setup("other");
    network.advance(1);
    expect(client.status).toBe("denied");
  });
});
