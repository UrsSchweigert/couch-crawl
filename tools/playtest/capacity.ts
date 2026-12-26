/// <reference types="node" />
/**
 * Plays whole sessions of bots over real WebSockets against any game server and prints what they
 * cost and how they went (#120). See README.md, "Capacity".
 *
 *   npm run capacity -- --server http://127.0.0.1:8787 [--sessions 1] [--bots 10] [--seconds 60]
 *
 *   --figures <address>   where `capacityServer.ts` tells its figures; without it there are only
 *                         those of the bots, for a server cannot tell its tick times otherwise
 *   --floor 5             the floor, where the server lets one choose
 *   --warmup 20           seconds before anything counts
 *   --wait 0              seconds to wait for the server to answer
 *   --at <ip>             connect there, whatever the server's name points to
 *   --ca <file>           trust this certificate
 *
 * Keys come from the environment and are never printed: CREATE_KEY for a public server, or
 * SESSIONS="<code>:<admin key>,..." for sessions that are there already. Ends with 1 if the test
 * is not passed.
 */
import { readFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { request as httpsRequest, type RequestOptions } from "node:https";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  EntityKind,
  decodeServerMessage,
  decodeSnapshot,
  encodeMessage,
  webSocketTransport,
  type SocketLike,
} from "@couch-crawl/protocol";
import { TICK_RATE } from "@couch-crawl/sim";
import { WebSocket } from "ws";
import { MouseControl } from "../../apps/game/src/mouse";
import { ClientNet } from "../../apps/game/src/netcode";
import { TICKS_PER_SNAPSHOT } from "../../services/game/src/session";
import type { CapacityReport, SessionReport, Times } from "./capacityServer";
import { hunt } from "./crowd";

/** What the issue asks for. */
export const MOST_TICK_MS = 4;
const MOST_SLOW_SECONDS = 1;
/** Over the whole run: many single slow seconds count too. Half a tick is for where it is cut off. */
const LEAST_TICK_RATE = TICK_RATE - 0.5;
/** What a t4g.small in the credit mode "standard" may use for good, in processors: 20% of each of two. */
const BASELINE = 0.4;

export interface LoadOptions {
  server: string;
  figures?: string | undefined;
  sessions: number;
  bots: number;
  seconds: number;
  warmup: number;
  floor: number;
  wait?: number;
  at?: string | undefined;
  ca?: string | undefined;
  createKey?: string | undefined;
  /** Sessions that are there already, instead of new ones. */
  known?: Array<{ code: string; adminKey: string }>;
  log?: (line: string) => void;
}

export interface SessionLoad {
  /** Bots still playing at the end. */
  playing: number;
  /** Snapshots a second: of all bots, and of the one that got fewest. */
  snapshots: number;
  fewestSnapshots: number;
  /** Ticks a second, by the numbers in the snapshots. */
  tickRate: number;
  /** To the server and back, in milliseconds. */
  roundTrip: Times;
  /** Enemies in a snapshot. */
  enemies: number;
  /** Bytes a second to one bot, without what TLS and TCP add. */
  bytes: number;
  /** From the server itself, where it tells. */
  told: SessionReport | undefined;
}

export interface LoadReport {
  sessions: SessionLoad[];
  told: CapacityReport | undefined;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

function times(values: number[]): Times {
  const sorted = [...values].sort((a, b) => a - b);
  const p95 = sorted[Math.min(Math.floor(sorted.length * 0.95), sorted.length - 1)] ?? 0;
  const sum = sorted.reduce((a, b) => a + b, 0);
  return { mean: sum / (sorted.length || 1), p95, max: sorted.at(-1) ?? 0 };
}

/** How to reach the server when its name leads elsewhere, and whom to believe. */
function reach({ at, ca }: LoadOptions): RequestOptions {
  return {
    ...(ca ? { ca } : {}),
    ...(at
      ? {
          lookup: (_name, asked, done) => {
            if (asked.all) done(null, [{ address: at, family: 4 }]);
            else done(null, at, 4);
          },
        }
      : {}),
  };
}

function ask(
  options: LoadOptions,
  method: string,
  url: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; text: string }> {
  const send = url.startsWith("https:") ? httpsRequest : httpRequest;
  return new Promise((done, fail) => {
    const request = send(url, { method, headers, timeout: 10_000, ...reach(options) }, (answer) => {
      let text = "";
      answer.setEncoding("utf8").on("data", (part: string) => (text += part));
      answer.on("end", () => done({ status: answer.statusCode ?? 0, text }));
      answer.on("error", fail);
    });
    request.on("timeout", () => request.destroy(new Error("no answer within 10 s")));
    request.on("error", fail).end();
  });
}

async function untilAnswers(options: LoadOptions): Promise<void> {
  const until = performance.now() + (options.wait ?? 0) * 1000;
  for (;;) {
    try {
      const { status } = await ask(options, "GET", `${options.server}/health`);
      if (status === 200) return;
      if (performance.now() >= until) throw new Error(`the server answers ${status}`);
    } catch (error) {
      if (performance.now() >= until) throw error;
    }
    await sleep(5000);
  }
}

class Bot {
  readonly client: ClientNet;
  private readonly socket: WebSocket;
  private readonly mouse = new MouseControl();
  private pinged = 0;
  trips: number[] = [];
  snapshots = 0;
  bytes = 0;
  enemies = 0;
  firstTick: number | undefined;
  lastTick = 0;

  constructor(address: string, options: LoadOptions, name: string) {
    this.socket = new WebSocket(address, reach(options));
    // A failure shows in who is still playing.
    this.socket.on("error", () => {});
    this.socket.on("pong", () => this.trips.push(performance.now() - this.pinged));
    const transport = webSocketTransport(this.socket as unknown as SocketLike, "client");
    this.client = new ClientNet(transport, () => performance.now());
    transport.onUnreliable((data) => {
      const snapshot = decodeSnapshot(data);
      if (!snapshot) return;
      this.snapshots++;
      this.bytes += data.byteLength;
      this.enemies += snapshot.entities.filter((e) => e.kind === EntityKind.Enemy).length;
      this.firstTick ??= snapshot.tick;
      this.lastTick = snapshot.tick;
    });
    transport.onReliable((text) => (this.bytes += text.length));
    this.client.join(name);
  }

  play(): void {
    const input = hunt(this.client, this.mouse, performance.now());
    if (input) this.client.sendInput(input);
  }

  ping(): void {
    if (this.socket.readyState !== WebSocket.OPEN) return;
    this.pinged = performance.now();
    this.socket.ping();
  }

  begin(): void {
    this.trips = [];
    this.snapshots = this.bytes = this.enemies = this.lastTick = 0;
    this.firstTick = undefined;
  }

  close(): void {
    this.socket.terminate();
  }
}

/** The team lead, who starts the run and starts it again if the party falls. */
function lead(address: string, options: LoadOptions, key: string): () => void {
  const socket = new WebSocket(address, reach(options));
  socket.on("error", () => {});
  const command = (name: "start" | "restart" | "end"): void =>
    socket.send(encodeMessage({ type: "admin", command: name }));
  socket.on("open", () => socket.send(encodeMessage({ type: "auth", key })));
  socket.on("message", (data, binary) => {
    const message = binary ? undefined : decodeServerMessage(String(data));
    if (message?.type !== "state") return;
    if (message.phase === "lobby") command("start");
    else if (message.phase === "over") command("restart");
  });
  return () => socket.close();
}

export async function load(options: LoadOptions): Promise<LoadReport> {
  const { server, figures, bots, seconds, floor, createKey, log = () => {} } = options;
  await untilAnswers(options);
  const headers = createKey ? { "X-Create-Key": createKey } : undefined;
  const known = [...(options.known ?? [])];
  const wanted = known.length > 0 ? known.length : options.sessions;
  const parties: Array<{ code: string; bots: Bot[]; leave: () => void }> = [];
  let playing: ReturnType<typeof setInterval> | undefined;
  let pinging: ReturnType<typeof setInterval> | undefined;
  try {
    for (let i = 0; i < wanted; i++) {
      let session = known[i];
      if (!session) {
        const made = await ask(options, "POST", `${server}/sessions?floor=${floor}`, headers);
        if (made.status !== 201) throw new Error(`no session: the server answers ${made.status}`);
        session = JSON.parse(made.text) as { code: string; adminKey: string };
      }
      const address = `${server.replace(/^http/, "ws")}/s/${session.code}`;
      const party = Array.from(
        { length: bots },
        (_, n) => new Bot(`${address}?role=client`, options, `Bot ${n + 1}`),
      );
      // Known at once: whatever fails from here on, they are sent home.
      const entry = { code: session.code, bots: party, leave: () => {} };
      parties.push(entry);
      const until = performance.now() + 20_000;
      while (party.some(({ client }) => client.status !== "playing")) {
        if (performance.now() > until) throw new Error("not every bot could join");
        await sleep(50);
      }
      entry.leave = lead(`${address}?role=admin`, options, session.adminKey);
    }
    const all = parties.flatMap((party) => party.bots);
    const step = 1000 / TICK_RATE;
    let last = performance.now();
    let owed = 0;
    playing = setInterval(() => {
      const now = performance.now();
      owed = Math.min(owed + now - last, step * 6);
      last = now;
      for (; owed >= step; owed -= step) for (const bot of all) bot.play();
    }, 4);
    pinging = setInterval(() => all.forEach((bot) => bot.ping()), 1000);

    await sleep(options.warmup * 1000);
    if (figures) await ask(options, "POST", `${figures}/capacity/begin`);
    for (const bot of all) bot.begin();
    const begun = performance.now();
    const passed = (): number => (performance.now() - begun) / 1000;
    let nextWord = 300;
    while (passed() < seconds) {
      await sleep(Math.min(1000, Math.max(seconds - passed(), 0) * 1000));
      const there = all.filter(({ client }) => client.status === "playing").length;
      if (there === 0) throw new Error(`all bots are gone after ${Math.round(passed())} s`);
      if (passed() >= nextWord) {
        log(`after ${Math.round(nextWord / 60)} min: ${there} of ${all.length} bots playing`);
        nextWord += 300;
      }
    }
    const took = passed();
    const sessions = parties.map((party) => summary(party.bots, took));
    let told: CapacityReport | undefined;
    if (figures) {
      const answer = await ask(options, "GET", `${figures}/capacity`);
      if (answer.status !== 200) throw new Error(`no figures: the server answers ${answer.status}`);
      told = JSON.parse(answer.text) as CapacityReport;
      parties.forEach(({ code }, i) => (sessions[i]!.told = told!.sessions[code]));
    }
    return { sessions, told };
  } finally {
    clearInterval(playing);
    clearInterval(pinging);
    for (const party of parties) {
      party.leave();
      for (const bot of party.bots) bot.close();
    }
  }
}

function summary(bots: Bot[], seconds: number): SessionLoad {
  const sum = (of: (bot: Bot) => number): number => bots.reduce((all, bot) => all + of(bot), 0);
  const snapshots = sum((bot) => bot.snapshots);
  return {
    playing: bots.filter(({ client }) => client.status === "playing").length,
    snapshots: snapshots / bots.length / seconds,
    fewestSnapshots: Math.min(...bots.map((bot) => bot.snapshots)) / seconds,
    tickRate: sum((bot) => bot.lastTick - (bot.firstTick ?? 0)) / bots.length / seconds,
    roundTrip: times(bots.flatMap((bot) => bot.trips)),
    enemies: sum((bot) => bot.enemies) / Math.max(snapshots, 1),
    bytes: sum((bot) => bot.bytes) / bots.length / seconds,
    told: undefined,
  };
}

/** What stands against it; empty if the test is passed. */
export function failures(report: LoadReport, bots: number): string[] {
  return report.sessions.flatMap(({ playing, tickRate, told }, i) => {
    const name = `session ${i + 1}`;
    const found: string[] = [];
    if (playing < bots) found.push(`${name}: only ${playing} of ${bots} bots still playing`);
    if (tickRate < LEAST_TICK_RATE)
      found.push(`${name}: ${tickRate.toFixed(1)} ticks a second over the whole run`);
    if (!told) return found;
    if (told.tick.p95 >= MOST_TICK_MS)
      found.push(`${name}: p95 tick ${told.tick.p95.toFixed(2)} ms, not under ${MOST_TICK_MS}`);
    if (told.slowSeconds > MOST_SLOW_SECONDS)
      found.push(`${name}: under ${TICK_RATE} ticks a second for ${told.slowSeconds} s`);
    return found;
  });
}

export function lines(report: LoadReport): string[] {
  const three = ({ mean, p95, max }: Times, digits: number): string =>
    `mean ${mean.toFixed(digits)}, p95 ${p95.toFixed(digits)}, worst ${max.toFixed(digits)} ms`;
  const out: string[] = [];
  report.sessions.forEach((s, i) => {
    out.push(
      `session ${i + 1}: ${s.playing} bots playing, ${s.enemies.toFixed(0)} enemies in view`,
    );
    if (s.told) {
      const { tick, late, ticks, fewest, slowSeconds } = s.told;
      out.push(`  tick         ${three(tick, 2)}`);
      out.push(`  late ticks   ${late} of ${ticks}; slowest second ${fewest} ticks`);
      out.push(`  too slow     ${slowSeconds} s in a row at most`);
    } else out.push("  tick         not told by this server");
    const full = TICK_RATE / TICKS_PER_SNAPSHOT;
    out.push(
      `  snapshots    ${s.snapshots.toFixed(1)} a second of ${full}, ${s.fewestSnapshots.toFixed(1)}` +
        ` for the worst bot; ${s.tickRate.toFixed(1)} ticks a second`,
    );
    out.push(`  round trip   ${three(s.roundTrip, 0)}`);
    out.push(`  to one bot   ${(s.bytes / 1024).toFixed(1)} KiB/s`);
  });
  const { told } = report;
  if (!told) return out;
  const { minutes } = told;
  const mean = (of: "busy" | "stolen", from = minutes): number =>
    from.reduce((all, minute) => all + minute[of], 0) / (from.length || 1);
  const percent = (share: number): string => `${(share * 100).toFixed(0)}%`;
  const busy = mean("busy");
  // What it was refused it wanted too: a throttled machine never looks busier than its share.
  const wanted = busy + mean("stolen");
  out.push(
    `machine: ${percent(busy)} of one processor used, ${percent(mean("stolen"))} refused;` +
      ` ${told.processors} processors`,
  );
  out.push(
    `  a t4g.small may use ${percent(BASELINE)} for good: ` +
      (wanted < BASELINE ? "it saves up credits" : "it wants more, and uses up its credits"),
  );
  // Twelve lines at most, however long it was.
  const size = Math.ceil(minutes.length / 12);
  for (let from = 0; minutes.length > 1 && from < minutes.length; from += size) {
    const part = minutes.slice(from, from + size);
    const p95 = Math.max(...part.map((minute) => minute.p95));
    out.push(
      `  from minute ${String(from).padStart(3)}: used ${percent(mean("busy", part))},` +
        ` refused ${percent(mean("stolen", part))}, worst p95 ${p95.toFixed(2)} ms`,
    );
  }
  return out;
}

async function main(): Promise<void> {
  const text = (value?: string): { type: "string"; default?: string } =>
    value === undefined ? { type: "string" } : { type: "string", default: value };
  const { values } = parseArgs({
    options: {
      server: text("http://127.0.0.1:8787"),
      ...{ figures: text(), at: text(), ca: text() },
      ...{ sessions: text("1"), bots: text("10"), seconds: text("60") },
      ...{ warmup: text("20"), wait: text("0"), floor: text("5") },
    },
  });
  const number = (name: "sessions" | "bots" | "seconds" | "warmup" | "wait" | "floor"): number => {
    const value = Number(values[name]);
    if (!Number.isInteger(value) || value < 0) throw new Error(`--${name} is a whole number`);
    return value;
  };
  const known = (process.env.SESSIONS ?? "")
    .split(",")
    .filter(Boolean)
    .map((entry) => {
      const [code = "", adminKey = ""] = entry.trim().split(":");
      return { code, adminKey };
    });
  const bots = number("bots");
  const report = await load({
    server: values.server!.replace(/\/$/, ""),
    figures: values.figures?.replace(/\/$/, ""),
    at: values.at,
    ca: values.ca ? readFileSync(values.ca, "utf8") : undefined,
    ...{ sessions: number("sessions"), bots, seconds: number("seconds") },
    ...{ warmup: number("warmup"), wait: number("wait"), floor: number("floor") },
    ...{ createKey: process.env.CREATE_KEY, known, log: console.log },
  });
  for (const line of lines(report)) console.log(line);
  const found = failures(report, bots);
  for (const line of found) console.log(`NOT PASSED: ${line}`);
  if (found.length > 0) process.exitCode = 1;
  else console.log(report.told ? "passed" : "passed, as far as the bots can tell");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    // Without the rest of it: that may hold addresses.
    console.error(`capacity: ${error instanceof Error ? error.message : "failed"}`);
    process.exitCode = 2;
  });
}
