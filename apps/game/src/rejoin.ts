/**
 * Gets a tab back into its session after the connection was lost: notices the loss, also where the
 * browser does not, and tries again until it works or the session is gone. The server knows the
 * player by their token, so they get the same hero. No DOM, so it is tested in Node.
 */
import type { ClientNet } from "./netcode";
import type { DeadLink } from "./trouble";
import { ASK_ACCOUNT_AGAIN_MS, type AccountAnswer, type ServerAnswer } from "./waiting";

/** The server sends 20 snapshots a second, in a pause too: this long without one is a loss. */
export const SILENCE_MS = 5000;
/** A connection that has not let the player in by then is given up. */
export const ATTEMPT_MS = 8000;
/** Before each next try. */
export const RETRY_MS = [0, 1000, 2000, 4000, 8000];
/** Only after this long back in is the next loss a new one, tried again at once. */
const STEADY_MS = 10_000;
/** Out for this long: the server may have stopped, so the account service is asked too. */
const ASK_ACCOUNT_AFTER_MS = 30_000;
export const CHECK_MS = 500;
/** Whoever is out for longer has not had a crash-free stay, if the reason is ours. */
const OUT_SECONDS = 60;
/** So many connections that came to nothing, although the server answered just before. */
const FAILED_JOINS = 2;

export interface Ways {
  server: () => Promise<ServerAnswer>;
  /** Absent where the build names no account service. */
  account?: (() => Promise<AccountAnswer>) | undefined;
  /** Makes a new connection for `net` and asks to join on it. */
  join: () => void;
  /** Once for each loss: out for more than a minute, and not for want of a network here. */
  failed?: () => void;
  now: () => number;
}

export class Rejoin {
  private tries = 0;
  private nextAt = 0;
  private triedAt: number;
  private backAt: number | undefined;
  private askedAccount: number | undefined;
  /** An answer is awaited. */
  private asking = false;
  private suspected = false;
  /** Whether a connection is being tried, and how many came to nothing since the loss. */
  private joining = false;
  private failedJoins = 0;
  /** The account service answered and the game server did not: the network here is fine. */
  private ours = false;
  private told = false;

  constructor(
    private readonly net: ClientNet,
    private readonly ways: Ways,
  ) {
    this.triedAt = ways.now();
  }

  /** The network is back, says the browser: no more waiting. */
  hurry(): void {
    this.nextAt = 0;
  }

  /** Call every `CHECK_MS`, in a hidden tab too. */
  check(): void {
    const { net } = this;
    const now = this.ways.now();
    if (net.status === "playing") {
      this.backAt ??= now;
      this.joining = this.ours = this.told = false;
      this.failedJoins = 0;
      if (now - this.backAt > STEADY_MS) this.tries = 0;
      const silent = net.silentFor() > SILENCE_MS;
      // Twice: after a sleep the messages that wait are read between two checks.
      if (silent && this.suspected) net.cut();
      this.suspected = silent;
    } else if (net.awaitsWelcome && now - this.triedAt > ATTEMPT_MS) net.cut();
    if (net.status !== "disconnected") return;
    if (this.backAt !== undefined) {
      this.backAt = undefined;
      this.askedAccount = undefined;
      this.plan(now);
    }
    this.judge();
    if (this.asking || net.awaitsWelcome || now < this.nextAt) return;
    void this.attempt();
  }

  /** Whose fault it is that somebody who was in does not get back. */
  private judge(): void {
    if (this.joining && !this.net.awaitsWelcome) {
      this.joining = false;
      this.failedJoins++;
    }
    const out = (this.net.lostFor() ?? 0) > OUT_SECONDS && this.net.token !== undefined;
    if (!out || this.told || !(this.ours || this.failedJoins >= FAILED_JOINS)) return;
    this.told = true;
    this.ways.failed?.();
  }

  private plan(now: number): void {
    this.nextAt = now + RETRY_MS[Math.min(this.tries, RETRY_MS.length - 1)]!;
    this.tries++;
  }

  private async attempt(): Promise<void> {
    const { net, ways } = this;
    this.asking = true;
    const answer = await ways.server();
    const dead = answer === "join" || answer === "ended" ? undefined : await this.gone(answer);
    this.asking = false;
    if (net.status !== "disconnected") return;
    this.plan(ways.now());
    if (dead) net.gone(dead);
    else if (answer !== undefined && answer !== "none") {
      this.triedAt = ways.now();
      this.joining = true;
      ways.join();
    }
  }

  /** Why there is nothing to come back to; undefined while that is not certain. */
  private async gone(answer: ServerAnswer): Promise<DeadLink | undefined> {
    const { account, now } = this.ways;
    // Moved to a later time: the link waits for it, on a page loaded anew.
    if (typeof answer === "object") return "link-moved";
    const due =
      this.askedAccount === undefined || now() - this.askedAccount >= ASK_ACCOUNT_AGAIN_MS;
    const long = (this.net.lostFor() ?? 0) * 1000 > ASK_ACCOUNT_AFTER_MS;
    let said: AccountAnswer;
    if (account && due && (long || answer === "none")) {
      this.askedAccount = now();
      said = await account();
      // It knows of a session that the game server does not answer for, or knows nothing of.
      if (typeof said === "object") this.ours = true;
    }
    if (typeof said === "string") return said;
    // The account service knows better than a game server that has just started.
    return answer === "none" && typeof said !== "object" ? "not-found" : undefined;
  }
}
