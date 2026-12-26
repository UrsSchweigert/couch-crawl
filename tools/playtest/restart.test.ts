/// <reference types="node" />
/**
 * Ten players over real sockets, with the netcode and the way back of the real page, and a game
 * server that dies on floor 5 and is started again as systemd does it: everybody plays on.
 */
import { fork, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { webSocketTransport, type Transport } from "@couch-crawl/protocol";
import { afterEach, beforeEach, expect, it } from "vitest";
import { WebSocket } from "ws";
import { AdminClient } from "../../apps/admin/src/client";
import { ClientNet } from "../../apps/game/src/netcode";
import { CHECK_MS, Rejoin } from "../../apps/game/src/rejoin";
import type { ServerAnswer } from "../../apps/game/src/waiting";
import type { Party } from "./restartServer";

const CODE = "ABCDEFGH";
const KEY = "admin-key";
/** `RestartSec` in infra/aws/server/crawl-game.service. */
const RESTART_MS = 2000;
const LIMIT_MS = 60_000;

let folder: string;
let server: ChildProcess;
let port: number;
let stop: (() => void)[] = [];
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "restart-"));
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  ({ port } = probe.address() as AddressInfo);
  await new Promise((done) => probe.close(done));
});
afterEach(async () => {
  for (const each of stop) each();
  stop = [];
  if (server.exitCode === null && server.signalCode === null) {
    server.kill("SIGKILL");
    await once(server, "exit");
  }
  rmSync(folder, { recursive: true });
});

const endsAt = Date.now() + 3 * 3_600_000;
async function startServer(): Promise<void> {
  const file = fileURLToPath(new URL("restartServer.ts", import.meta.url));
  server = fork(file, [String(port), folder, CODE, KEY, String(endsAt)], {
    execArgv: ["--import", "tsx"],
  });
  await once(server, "message");
}
async function ask(wish: "party" | "down" | "riches"): Promise<Party> {
  server.send(wish);
  return ((await once(server, "message")) as [Party])[0];
}

const until = async (what: string, met: () => boolean | Promise<boolean>): Promise<void> => {
  const end = Date.now() + LIMIT_MS;
  while (!(await met())) {
    if (Date.now() > end) throw new Error(`waited too long: ${what}`);
    await new Promise((done) => setTimeout(done, 20));
  }
};

const connection = (role: "client" | "admin"): Transport => {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/s/${CODE}?role=${role}`);
  // Refused while there is no server; "close" follows.
  socket.on("error", () => {});
  return webSocketTransport(socket, role);
};
const askServer = async (): Promise<ServerAnswer> => {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/sessions/${CODE}`);
    return response.ok ? "join" : response.status === 404 ? "none" : undefined;
  } catch {
    return undefined;
  }
};

/** A page: it picks the first boon, wants nothing from the merchant and walks to and fro. */
function player(i: number) {
  const now = (): number => performance.now();
  const net = new ClientNet(connection("client"), now);
  const name = `Bot ${i}`;
  net.join(name, undefined, false, (i % 3) as 0 | 1 | 2);
  const rejoin = new Rejoin(net, {
    server: askServer,
    join: () => {
      net.reconnect(connection("client"));
      net.join(name, net.token, true, net.heroClass, undefined, undefined, undefined, true);
    },
    now,
  });
  const bot = { net, resumed: [] as number[], walked: 0 };
  net.onResumed = (floor) => bot.resumed.push(floor);
  let last: { x: number; y: number } | undefined;
  const checks = setInterval(() => rejoin.check(), CHECK_MS);
  const inputs = setInterval(() => {
    if (net.self?.offer.length && net.self.picked < 0) net.chooseBoon(0);
    if (net.floor?.camp) net.shop("done", 0, 0);
    net.sendInput({
      stickX: Math.sin(now() / 400 + i),
      stickY: Math.cos(now() / 400 + i),
      buttons: 0,
    });
    const { own } = net;
    if (own && last && net.status === "playing") {
      bot.walked += Math.min(Math.hypot(own.x - last.x, own.y - last.y), 10);
    }
    last = own && { x: own.x, y: own.y };
  }, 1000 / 60);
  stop.push(() => {
    clearInterval(checks);
    clearInterval(inputs);
    net.cut();
  });
  return bot;
}

async function lead(): Promise<AdminClient> {
  const transport = connection("admin");
  const client = new AdminClient(transport, KEY);
  await until("the lead's controls", () => client.status === "ready");
  stop.push(() => transport.close());
  return client;
}

it.each(["SIGKILL", "SIGTERM"] as const)(
  "ten players go on after the server ended on floor 5 by %s",
  async (signal) => {
    await startServer();
    expect(await askServer()).toBe("join");
    const bots = Array.from({ length: 10 }, (_, i) => player(i));
    await until("everybody is in", () => bots.every(({ net }) => net.status === "playing"));
    const before = await lead();
    before.setQuests(3);
    before.send("start");
    before.send("lock");
    await until("the start", async () => (await ask("party")).locked);
    await ask("riches");
    for (let level = 1; level <= 5; level++) {
      await ask("down");
      await until(`floor ${level}`, async () => (await ask("party")).level === level);
    }
    const arrived = await ask("party");
    await until("play on floor 5", async () => (await ask("party")).campTicks === 0);
    const slots = bots.map(({ net }) => net.slot);
    // In the middle of the floor: what is done there is lost.
    await new Promise((done) => setTimeout(done, 500));
    const { endsAt: end } = before;

    const died = performance.now();
    server.kill(signal);
    await once(server, "exit");
    await until("the loss", () => bots.every(({ net }) => net.status !== "playing"));
    await new Promise((done) => setTimeout(done, RESTART_MS));
    for (const bot of bots) bot.walked = 0;
    await startServer();
    await until("everybody is back", () => bots.every(({ net }) => net.status === "playing"));
    const back = performance.now();
    const after = await ask("party");
    await until("everybody walks", () => bots.every(({ walked }) => walked > 50));
    const took = performance.now() - died;
    // Not every reporter shows the console.log of a test that passes.
    writeSync(
      1,
      `${signal}: everybody is back after ${((back - died) / 1000).toFixed(1)} s and plays on ` +
        `after ${(took / 1000).toFixed(1)} s, of which ${RESTART_MS / 1000} s before the restart\n`,
    );
    expect(took).toBeLessThan(LIMIT_MS);

    expect(after).toMatchObject({ phase: "running", locked: true, connected: 10, level: 5 });
    const { seed, gold, quests, questDone, bossesBeaten, deepest } = arrived;
    expect(after).toMatchObject({ seed, gold, quests, questDone, bossesBeaten, deepest });
    expect(quests).toBe(3);
    expect(bossesBeaten).toBe(1);
    expect(after.heroes.map((h) => h?.heroClass)).toEqual(arrived.heroes.map((h) => h?.heroClass));
    expect(after.heroes.map((h) => h?.gear)).toEqual(arrived.heroes.map((h) => h?.gear));
    // Three from the camps before, and the one of floor 5 may have been picked already.
    const boons = (h: Party["heroes"][number]): number => h?.boons.reduce((a, b) => a + b, 0) ?? 0;
    for (const hero of after.heroes) expect([3, 4]).toContain(boons(hero));
    expect(bots.map(({ net }) => net.slot)).toEqual(slots);
    expect(bots.map(({ resumed }) => resumed)).toEqual(bots.map(() => [5]));

    const again = await lead();
    await until("the lead is told", () => again.note !== "");
    expect(again.note).toContain("the start of floor 5");
    expect(again).toMatchObject({ phase: "running", locked: true });
    const names = new Map(again.roster.map(({ slot, name }) => [slot, name]));
    expect(bots.map(({ net }) => names.get(net.slot!))).toEqual(bots.map((_, i) => `Bot ${i}`));
    expect(Math.abs(again.endsAt! - end!)).toBeLessThan(3000);

    expect(readdirSync(join(folder, "runs"))).toEqual([`${CODE}.json`]);
    const file = readFileSync(join(folder, "runs", `${CODE}.json`), "utf8");
    for (const { net } of bots) expect(file).not.toContain(net.token);
    expect(file).not.toContain("Bot");
  },
  3 * LIMIT_MS,
);
