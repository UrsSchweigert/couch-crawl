/** Auto-attack must not pass for a player who is there: the game server waits for a sign (idle.test.ts). */
import { MemoryNetwork, encodeInput, encodeMessage, joinMessage } from "@couch-crawl/protocol";
import { dummyEnemy, type HeroInput } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { IDLE_TICKS, Session } from "../../../services/game/src/session";
import { MouseControl, QUIET_TICKS } from "../src/mouse";

const still: HeroInput = { stickX: 0, stickY: 0, buttons: 0 };

/** One player is down, the other attacks a fiend that nothing can hurt, with one click. */
function setup() {
  const network = new MemoryNetwork();
  let tokens = 0;
  const session = new Session("TEST", network.server, 5, () => `t${++tokens}`, "key");
  const clients = [0, 1].map(() => {
    const client = network.connect("client");
    client.sendReliable(encodeMessage(joinMessage("")));
    network.advance(1);
    return client;
  });
  const lead = network.connect("admin");
  lead.sendReliable(encodeMessage({ type: "auth", key: "key" }));
  lead.sendReliable(encodeMessage({ type: "admin", command: "start" }));
  network.advance(1);
  session.tick();
  const { world } = session;
  world.packsSpawned = world.packsSpawned.map(() => true);
  const [fallen, own] = [world.heroes[0]!, world.heroes[1]!];
  Object.assign(fallen, { x: 100, y: 100, health: 0, secondWindUsed: true });
  // Out of reach of the fallen.
  Object.assign(own, { x: 400, y: 100 });
  const fiend = Object.assign(dummyEnemy(500, 440, 100, 1000), { immune: true });
  world.enemies = [fiend];

  const mouse = new MouseControl();
  mouse.as(own.heroClass, false);
  mouse.auto = true;
  mouse.leftPress(fiend, [fiend]);
  mouse.leftRelease();
  let seq = 0;
  /** `sign`: what the player does in each tick, if anything. */
  function run(ticks: number, sign?: () => void): void {
    for (let t = 0; t < ticks; t++) {
      sign?.();
      const input = mouse.input(still, own, [fiend], world.room);
      seq++;
      clients[1]!.sendUnreliable(new Uint8Array(encodeInput({ seq, ...input })));
      clients[0]!.sendUnreliable(new Uint8Array(encodeInput({ seq, ...still })));
      network.advance(1);
      session.tick();
    }
  }
  return { mouse, run, own };
}

describe("the last one standing with auto-attack on", () => {
  it("is seen to have left, although the hero was attacking by itself", () => {
    const { run, own } = setup();
    run(QUIET_TICKS + IDLE_TICKS - 60);
    expect(own.bot).toBe(false);
    run(120);
    expect(own.bot).toBe(true);
  });

  it("is left alone while the player so much as moves the mouse", () => {
    const { mouse, run, own } = setup();
    let t = 0;
    run(2 * (QUIET_TICKS + IDLE_TICKS), () => {
      if (++t % (QUIET_TICKS - 60) === 0) mouse.present();
    });
    expect(own.bot).toBe(false);
  });
});
