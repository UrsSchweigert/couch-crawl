/**
 * The parts of the connection test that need the game server: whether it is there, the WebSocket and
 * the way into a voice room. No DOM; `voice.ts` tries the ways of the sound.
 */
import {
  CHECK_BUSY,
  CHECK_EVERY_MS,
  CHECK_PATH,
  CHECK_REFUSED,
  CHECK_ROUND_TRIPS_MS,
  type CheckAnswer,
  type CheckRequest,
} from "@couch-crawl/protocol";
import { WAYS, type Game, type Voice, type Way } from "./answers";

const HEALTH_MS = 4000;
const AGAIN_MS = 3000;
/** Only then is our own service asked whether the server is up: that costs it time. */
const ASK_AFTER_MS = 20_000;
const ASK_EVERY_MS = 15_000;
/** From its start until it answers it is mostly two to four minutes. */
const START_MS = 7 * 60_000;
/** A name that led nowhere is remembered for a while, in the browser and in the network. */
const NAME_MS = 100_000;
const OPEN_MS = 10_000;
/** So long without an answer is no connection any more. */
const SILENT_MS = 8000;
const VOICE_WAIT_MS = 5000;
const VOICE_LATE_MS = 3 * 60_000;

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export interface Waiting {
  /** The game server's `/health` from here; undefined if it does not answer. */
  health(): Promise<{ checks?: boolean } | undefined>;
  /** Whether our own service reaches it; rejects if that cannot be found out. */
  up(): Promise<boolean>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Waits for the server. "blocked": our own service has reached it, and for long enough this browser
 * has not. Nothing else may be called blocked.
 */
export async function waitForServer(
  wait: Waiting,
): Promise<"up" | "old" | "blocked" | "silent" | "unknown"> {
  const { now = () => performance.now(), sleep = pause } = wait;
  const began = now();
  let asked = began + ASK_AFTER_MS - ASK_EVERY_MS;
  let upSince: number | undefined;
  /** Whether the last question to our service was answered. */
  let told = true;
  for (;;) {
    const health = await wait.health();
    if (health) return health.checks ? "up" : "old";
    const time = now();
    if (upSince !== undefined && time - upSince >= NAME_MS) {
      // Asked once more: it may have gone meanwhile.
      const still = await wait.up().catch(() => undefined);
      return still === undefined ? "unknown" : still ? "blocked" : "silent";
    }
    if (time - began >= START_MS && upSince === undefined) return told ? "silent" : "unknown";
    if (time - asked >= ASK_EVERY_MS && upSince === undefined) {
      asked = time;
      const up = await wait.up().catch(() => undefined);
      told = up !== undefined;
      if (up) upSince = now();
    }
    await sleep(AGAIN_MS);
  }
}

/**
 * What it means that the connection has broken, or does not open any more. The server may have gone,
 * and that is not the network's doing: our own service is asked before anybody is blamed.
 */
export async function whyBroken({
  health,
  up,
}: Pick<Waiting, "health" | "up">): Promise<"unsteady" | "silent" | "unknown"> {
  if (await health()) return "unsteady";
  const there = await up().catch(() => undefined);
  return there === undefined ? "unknown" : there ? "unsteady" : "silent";
}

export async function healthOf(server: string): Promise<{ checks?: boolean } | undefined> {
  try {
    const answer = await fetch(`${server}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(HEALTH_MS),
    });
    const health = (await answer.json()) as { idleSeconds?: unknown; checks?: boolean };
    // A proxy may answer in its place.
    return typeof health.idleSeconds === "number" ? health : undefined;
  } catch {
    return undefined;
  }
}

/** Of the round trips: the middle one and the longest. */
export function figures(trips: readonly number[]): { median: number; worst: number } {
  const sorted = [...trips].sort((a, b) => a - b);
  return { median: sorted[sorted.length >> 1] ?? 0, worst: sorted.at(-1) ?? 0 };
}

/** One open test at the game server. */
export class Line {
  private onAnswer: ((answer: CheckAnswer) => void) | undefined;
  private readonly gone: Promise<undefined>;
  closed = false;
  /** Why the server itself has ended it: too many tests, or it does not take the ticket. */
  private no: "busy" | "refused" | undefined;

  private constructor(private readonly socket: WebSocket) {
    socket.onmessage = ({ data }) => this.onAnswer?.(JSON.parse(String(data)) as CheckAnswer);
    this.gone = new Promise((done) => {
      const end = (): void => {
        this.closed = true;
        done(undefined);
      };
      socket.addEventListener("close", ({ code }) => {
        this.no = code === CHECK_BUSY ? "busy" : code === CHECK_REFUSED ? "refused" : undefined;
        end();
      });
      socket.addEventListener("error", end);
    });
  }

  /** Undefined if it does not open; a word if it does and the server says no. */
  static async open(
    server: string,
    ticket: string,
  ): Promise<Line | "busy" | "refused" | undefined> {
    let line: Line;
    try {
      line = new Line(new WebSocket(`${server}${CHECK_PATH}`));
    } catch {
      return undefined;
    }
    const ready = line.next((answer) => answer.type === "ready", OPEN_MS);
    line.socket.onopen = () => line.socket.send(ticket);
    if (await ready) return line;
    line.close();
    return line.no;
  }

  private say(request: CheckRequest): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(request));
  }

  /** The next answer that fits; undefined if none comes in time or the connection ends. */
  private async next(
    fits: (answer: CheckAnswer) => boolean,
    ms: number,
  ): Promise<CheckAnswer | undefined> {
    const heard = new Promise<CheckAnswer>((done) => {
      this.onAnswer = (answer) => void (fits(answer) && done(answer));
    });
    return Promise.race([heard, this.gone, pause(ms).then(() => undefined)]);
  }

  /** Twenty seconds of round trips. `share`: how far it is, from 0 to 1. */
  async roundTrips(
    share: (part: number) => void,
    ms = CHECK_ROUND_TRIPS_MS,
  ): Promise<Extract<Game, { is: "works" | "unsteady" }>> {
    const sent = new Map<number, number>();
    const trips: number[] = [];
    this.onAnswer = (answer) => {
      if (answer.type !== "ping") return;
      const at = sent.get(answer.n);
      if (at !== undefined) trips.push(performance.now() - at);
      sent.delete(answer.n);
    };
    const began = performance.now();
    let last = began;
    let heard = 0;
    for (let n = 0; performance.now() - began < ms; n++) {
      sent.set(n, performance.now());
      this.say({ type: "ping", n });
      await Promise.race([pause(CHECK_EVERY_MS), this.gone]);
      const now = performance.now();
      // A tab in the background is given little time: what matters is that answers come.
      if (trips.length > heard) last = now;
      heard = trips.length;
      if (this.closed || now - last > SILENT_MS) return { is: "unsteady" };
      share(Math.min((now - began) / ms, 1));
    }
    return trips.length > 0 ? { is: "works", ...figures(trips) } : { is: "unsteady" };
  }

  /**
   * Tries each way with a way in of its own. `trying`: one tries, how far it is.
   * `connect` says whether the sound could go that way; undefined if our server did not offer it.
   */
  async voice(
    connect: (way: Way, url: string, token: string) => Promise<boolean | undefined>,
    trying: (way: Way | "waiting") => void,
    { waitMs = VOICE_WAIT_MS, lateMs = VOICE_LATE_MS } = {},
  ): Promise<Voice> {
    const ways: Voice["ways"] = {};
    const until = performance.now() + lateMs;
    for (const way of WAYS) {
      for (;;) {
        const answer = this.next(({ type }) => type === "voice", OPEN_MS);
        this.say({ type: "voice" });
        const got = await answer;
        if (got?.type !== "voice") {
          return Object.keys(ways).length > 0 ? { is: "tried", ways } : { is: "untried", ways };
        }
        if (got.state === "off") return { is: "off", ways };
        if (got.state === "on") {
          trying(way);
          const through = await connect(way, got.url, got.token);
          // The server may have gone meanwhile: then that says nothing about this way.
          if (!through && this.closed) return { is: "tried", ways };
          ways[way] = through ?? "none";
          break;
        }
        if (performance.now() > until) return { is: "late", ways };
        trying("waiting");
        await pause(waitMs);
      }
    }
    return { is: "tried", ways };
  }

  close(): void {
    this.socket.close();
  }
}
