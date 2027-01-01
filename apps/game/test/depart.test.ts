import {
  MemoryNetwork,
  NO_QUESTS,
  encodeMessage,
  isLoadedMessage,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { FINAL_FLOOR } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { departLine } from "../src/departView";
import { ClientNet } from "../src/netcode";

describe("the words on the way to the last hall", () => {
  it("say what is lost while the countdown runs, and nothing otherwise", () => {
    expect(departLine({ depart: 30, load: 0 })).toMatch(
      /not found by then, on this floor or above, is gone.*no way back/,
    );
    expect(departLine({ depart: 0, load: 12 })).toContain("loaded for everybody");
    expect(departLine({ depart: 0, load: 0 })).toBe("");
  });

  it("name the place on the way to the Casting Hall, where nothing is left to be fetched", () => {
    const line = departLine({ depart: 30, load: 0 }, 12);
    expect(line).toMatch(/to the Casting Hall.*no way back/);
    expect(line).not.toContain("gone");
    expect(departLine({ depart: 0, load: 12 }, 11)).toContain("until this floor is loaded");
    expect(departLine({ depart: 0, load: 12 }, 13)).toContain("until the Casting Hall is loaded");
  });
});

describe("a client in the last hall", () => {
  function setup() {
    const network = new MemoryNetwork();
    const client = new ClientNet(network.connect("client"), () => 0);
    let told = 0;
    network.server.onReliable((text) => (told += isLoadedMessage(text) ? 1 : 0));
    const tell = (message: ServerMessage): void => {
      network.server.sendReliable(encodeMessage(message), 1);
      network.advance(1);
    };
    network.advance(1);
    const hall = (load: number, camp = 0): void =>
      tell({
        ...{ type: "floor", seed: 15, level: FINAL_FLOOR, open: [], broken: [], traps: [] },
        ...{
          drops: [],
          chests: [],
          gold: 0,
          camp,
          intro: 0,
          depart: 0,
          load,
          stairs: false,
          questMarks: false,
          floorMap: false,
          holiday: "",
        },
        secret: { found: 0, beaten: 3, step: 0, lit: [0, 0, 0], hint: false, ring: null },
        shrines: { count: 0, used: 0 },
        shop: { offers: [], proposals: [], bought: [], shopped: 0, needed: 1 },
        quest: NO_QUESTS,
      });
    const welcome = (): void => tell({ type: "welcome", code: "A", slot: 0, token: "t" });
    const say = (): number => {
      client.tellLoaded();
      network.advance(1);
      return told;
    };
    welcome();
    return { client, hall, welcome, say };
  }

  it("says once for every arrival that it is loaded, and again on a new connection", () => {
    const { hall, welcome, say } = setup();
    expect(say()).toBe(0);
    hall(1800, 1800);
    expect([say(), say()]).toEqual([1, 1]);
    // Restarted there.
    hall(5000, 5000);
    expect([say(), say()]).toEqual([2, 2]);
    welcome();
    expect(say()).toBe(3);
    hall(0);
    expect(say()).toBe(3);
  });

  it("says so in a camp that is longer than the wait, for the wait goes on after it", () => {
    const { hall, say } = setup();
    hall(0, 5000);
    expect(say()).toBe(1);
  });

  it("does not walk ahead while the hall waits for the others", () => {
    const { client, hall } = setup();
    hall(1800);
    const at = { x: 360, y: 500, facingX: 0, facingY: 1 };
    client.own = { ...at, dodgeTicks: 0, dodgeCooldown: 0, dodgeHeld: false, invulnTicks: 0 };
    const walk = { stickX: 0, stickY: -1, buttons: 0 };
    client.sendInput(walk);
    expect(client.own.y).toBe(500);
    hall(0);
    client.sendInput(walk);
    expect(client.own.y).toBeLessThan(500);
  });
});
