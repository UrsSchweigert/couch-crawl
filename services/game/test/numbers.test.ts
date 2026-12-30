import {
  Button,
  decodeServerMessage,
  encodeInput,
  encodeMessage,
  joinMessage,
  MemoryNetwork,
  type NumberRow,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { ARENA, dummyEnemy } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { Session } from "../src/session";

let tokens = 0;

function setup(players: number) {
  const network = new MemoryNetwork();
  const session = new Session("TEST", network.server, 1, () => `t${++tokens}`, "key", ARENA);
  const clients = Array.from({ length: players }, (_, i) => {
    const client = network.connect("client");
    const heard: ServerMessage[] = [];
    client.onReliable((text) => heard.push(decodeServerMessage(text)!));
    client.sendReliable(encodeMessage(joinMessage(`P${i}`)));
    network.advance(1);
    const numbers = (): NumberRow[] => heard.flatMap((m) => (m.type === "numbers" ? m.rows : []));
    return { client, heard, numbers };
  });
  let seq = 0;
  const run = (ticks: number, buttons: number[] = []): void => {
    for (let t = 0; t < ticks; t++) {
      seq++;
      clients.forEach(({ client }, i) => {
        const input = { seq, stickX: 0, stickY: 0, buttons: buttons[i] ?? 0, aimX: 1, aimY: 0 };
        client.sendUnreliable(new Uint8Array(encodeInput(input)));
      });
      network.advance(1);
      session.tick();
      network.advance(1);
    }
  };
  return { session, clients, run };
}

describe("numbers of one's own", () => {
  it("go to the player whose blow it was and to nobody else", () => {
    const { session, clients, run } = setup(3);
    run(3);
    const { heroes, enemies } = session.world;
    heroes.forEach((hero, i) => hero && Object.assign(hero, { x: 300, y: 150 + i * 120 }));
    enemies.push(...[0, 1, 2].map((i) => dummyEnemy(500 + i, 335, 150 + i * 120, 100_000)));
    run(40, [Button.Attack, Button.Attack]);
    const [first, second, third] = clients;
    expect(first!.numbers().length).toBeGreaterThan(0);
    expect(second!.numbers().length).toBeGreaterThan(0);
    expect(new Set(first!.numbers().map(([, of]) => of))).toEqual(new Set([500]));
    expect(new Set(second!.numbers().map(([, of]) => of))).toEqual(new Set([501]));
    expect(third!.heard.some((m) => m.type === "numbers")).toBe(false);
    // All that the fiend has lost, and no more.
    const sum = first!.numbers().reduce((all, [, , , , amount]) => all + amount, 0);
    expect(sum).toBe(100_000 - enemies.find(({ id }) => id === 500)!.health);
  });

  it("are not sent twice, nor while nothing happens", () => {
    const { session, clients, run } = setup(1);
    run(3);
    const hero = session.world.heroes[0]!;
    session.world.enemies.push(dummyEnemy(500, hero.x + 35, hero.y, 100_000));
    run(1, [Button.Attack]);
    run(60);
    const told = clients[0]!.numbers().length;
    expect(told).toBeGreaterThan(0);
    run(60);
    expect(clients[0]!.numbers()).toHaveLength(told);
  });
});
