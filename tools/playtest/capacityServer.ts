/// <reference types="node" />
/**
 * The game server as it is, with a watch on it, for `capacity.ts`: how long every tick takes, whether
 * ticks come late, and how busy the machine is. It also keeps the enemies coming. Never for players:
 * anybody who reaches it can open sessions.
 *
 *   GET  /capacity         -> what was measured since the last `begin`
 *   POST /capacity/begin   -> 204, forgets everything measured so far
 *
 * These are on a port of their own (`STATS_PORT`, default 8790).
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { fileURLToPath } from "node:url";
import { TICK_RATE } from "@couch-crawl/sim";
import { startGameServer } from "../../services/game/src/server";
import type { Session } from "../../services/game/src/session";
import { forgetFar, reinforce } from "./crowd";

const TICK_MS = 1000 / TICK_RATE;
/** A second with fewer ticks than this was too slow. The loop's own steps make one or two come over. */
export const FULL_SECOND = TICK_RATE - 2;
/** Enemies further than this from every hero make room for others; players see 640. */
const FAR = 700;

export interface Times {
  mean: number;
  p95: number;
  max: number;
}

export interface SessionReport {
  /** Milliseconds of work for one tick. */
  tick: Times;
  ticks: number;
  /** Ticks that began more than one tick's length late. */
  late: number;
  /** Ticks in the slowest second, and the most slow seconds in a row. */
  fewest: number;
  slowSeconds: number;
  players: number;
  enemies: number;
}

/** One minute of the machine, in processors: 0.4 is 40% of one. */
export interface MachineMinute {
  /** Everything that ran on it. */
  busy: number;
  /** What it wanted and did not get: here the used-up credits show. */
  stolen: number;
  /** The slowest session's p95 in that minute. */
  p95: number;
}

export interface CapacityReport {
  seconds: number;
  processors: number;
  sessions: Record<string, SessionReport>;
  minutes: MachineMinute[];
}

/** Times in steps of a hundredth of a millisecond, so that hours of them stay small. */
export class Histogram {
  private readonly steps = new Uint32Array(10_001);
  private count = 0;
  private sum = 0;
  private max = 0;

  add(ms: number): void {
    this.steps[Math.min(Math.ceil(ms * 100), this.steps.length - 1)]!++;
    this.count++;
    this.sum += ms;
    this.max = Math.max(this.max, ms);
  }

  get times(): Times {
    const wanted = this.count * 0.95;
    let seen = 0;
    let step = 0;
    while (step < this.steps.length - 1 && (seen += this.steps[step]!) < wanted) step++;
    return { mean: this.count ? this.sum / this.count : 0, p95: step / 100, max: this.max };
  }
}

/** Counts the ticks of one session as they come. Times are milliseconds since any fixed moment. */
export class TickMeter {
  private readonly all = new Histogram();
  private minute = new Histogram();
  private ticks = 0;
  private late = 0;
  private last: number;
  private second = 0;
  private inSecond = 0;
  private fewest = Infinity;
  private slow = 0;
  private slowest = 0;

  constructor(private readonly begun: number) {
    this.last = begun;
  }

  add(start: number, took: number): void {
    this.settle(start);
    if (start - this.last > 2 * TICK_MS) this.late++;
    this.last = start;
    this.inSecond++;
    this.ticks++;
    this.all.add(took);
    this.minute.add(took);
  }

  /** Closes the seconds that are over, also those in which nothing came. */
  private settle(now: number): void {
    for (const end = Math.floor((now - this.begun) / 1000); this.second < end; this.second++) {
      this.fewest = Math.min(this.fewest, this.inSecond);
      this.slow = this.inSecond < FULL_SECOND ? this.slow + 1 : 0;
      this.slowest = Math.max(this.slowest, this.slow);
      this.inSecond = 0;
    }
  }

  /** The p95 since this was last asked. */
  takeMinute(): number {
    const { p95 } = this.minute.times;
    this.minute = new Histogram();
    return p95;
  }

  report(now: number): Omit<SessionReport, "players" | "enemies"> {
    this.settle(now);
    const { ticks, late, slowest: slowSeconds } = this;
    const fewest = this.fewest === Infinity ? 0 : this.fewest;
    return { tick: this.all.times, ticks, late, fewest, slowSeconds };
  }
}

/** Busy and stolen time of the whole machine so far, in ticks of its clock; zeros but on Linux. */
function machineClock(): { busy: number; stolen: number; all: number } {
  try {
    const line = readFileSync("/proc/stat", "utf8").split("\n", 1)[0]!;
    // user nice system idle iowait irq softirq steal
    const n = line.trim().split(/\s+/).slice(1, 9).map(Number);
    const all = n.reduce((a, b) => a + b, 0);
    const stolen = n[7]!;
    return { busy: all - n[3]! - n[4]! - stolen, stolen, all };
  } catch {
    return { busy: 0, stolen: 0, all: 0 };
  }
}

export interface CapacityServer {
  port: number;
  statsPort: number;
  close(): Promise<void>;
}

export async function startCapacityServer(options: {
  port: number;
  statsPort: number;
  enemies: number;
}): Promise<CapacityServer> {
  const { port, statsPort, enemies } = options;
  // The floor may be chosen, for the surface has nothing to fight.
  const server = await startGameServer({ port, plan: "team", devFloors: true });
  let begun = performance.now();
  let meters = new Map<string, TickMeter>();
  let minutes: MachineMinute[] = [];
  let clock = machineClock();
  const watched = new WeakSet<Session>();

  const watch = (code: string, session: Session): void => {
    watched.add(session);
    const tick = session.tick.bind(session);
    session.tick = () => {
      // The work of the test itself is not measured.
      if (enemies > 0 && session.phase === "running") {
        forgetFar(session, FAR);
        reinforce(session, enemies);
      }
      const start = performance.now();
      tick();
      const took = performance.now() - start;
      if (!meters.has(code)) meters.set(code, new TickMeter(start));
      meters.get(code)!.add(start, took);
    };
  };
  const looks = setInterval(() => {
    for (const [code, session] of server.sessions) if (!watched.has(session)) watch(code, session);
  }, 20);

  const processors = cpus().length;
  const lookAtMachine = (): void => {
    const now = machineClock();
    const share = (from: number, to: number): number =>
      now.all > clock.all ? ((to - from) / (now.all - clock.all)) * processors : 0;
    minutes.push({
      busy: share(clock.busy, now.busy),
      stolen: share(clock.stolen, now.stolen),
      p95: Math.max(0, ...[...meters.values()].map((meter) => meter.takeMinute())),
    });
    clock = now;
  };
  let everyMinute = setInterval(lookAtMachine, 60_000);

  const begin = (): void => {
    begun = performance.now();
    meters = new Map([...server.sessions.keys()].map((code) => [code, new TickMeter(begun)]));
    minutes = [];
    clock = machineClock();
    clearInterval(everyMinute);
    everyMinute = setInterval(lookAtMachine, 60_000);
  };
  const report = (): CapacityReport => {
    const now = performance.now();
    const reports = [...meters].flatMap(([code, meter]) => {
      const session = server.sessions.get(code);
      if (!session) return [];
      const [players, foes] = [session.players.size, session.world.enemies.length];
      return [[code, { ...meter.report(now), players, enemies: foes }] as const];
    });
    // A short run has no whole minute.
    if (minutes.length === 0) lookAtMachine();
    const sessions = Object.fromEntries(reports);
    return { seconds: (now - begun) / 1000, processors, sessions, minutes };
  };

  const http = createServer((request, response) => {
    if (request.method === "GET" && request.url === "/capacity") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(report()));
    } else if (request.method === "POST" && request.url === "/capacity/begin") {
      begin();
      response.writeHead(204).end();
    } else response.writeHead(404).end();
  });
  await new Promise<void>((done, fail) => {
    http.once("error", fail);
    http.listen(statsPort, "127.0.0.1", done);
  });
  const address = http.address();
  return {
    port: server.port,
    statsPort: typeof address === "object" && address ? address.port : 0,
    close: async () => {
      clearInterval(looks);
      clearInterval(everyMinute);
      http.close();
      http.closeAllConnections();
      await server.close();
    },
  };
}

// Started by itself, also as one bundled file.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await startCapacityServer({
    port: Number(process.env.GAME_PORT ?? 8787),
    statsPort: Number(process.env.STATS_PORT ?? 8790),
    enemies: Number(process.env.ENEMIES ?? 100),
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void server.close().finally(() => process.exit(0)));
  }
  console.log(`capacity test server on ${server.port}, figures on ${server.statsPort}`);
}
