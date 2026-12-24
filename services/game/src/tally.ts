/**
 * Counts how a session is played, for the operator's reports (docs/specs/reports.md): for all of its
 * players together. Names, addresses, chat and single players never get in here.
 */
import { randomBytes } from "node:crypto";
import {
  SLOW_LOAD_SECONDS,
  boundPlayed,
  nothingPlayed,
  type Browser,
  type HealthMessage,
  type Played,
} from "@couch-crawl/protocol";

/** Hands the counts to where they are kept. False: nobody wants to know (any more). */
export type PlayedStore = (code: string, id: string, played: Played) => Promise<boolean>;

const EVERY_MS = 10 * 60 * 1000;
/** Sooner when nothing much will change any more. */
const SETTLED_EVERY_MS = 60 * 1000;

export class Tally {
  /** Of this run of the server: it may be started again within the time of a session. */
  readonly id = randomBytes(8).toString("hex");
  private readonly counts = nothingPlayed();
  private readonly ticksPerMinute: number;

  constructor(tickRate: number) {
    this.ticksPerMinute = tickRate * 60;
  }

  here(players: number): void {
    this.counts.players = Math.max(this.counts.players, players);
  }

  joined(browser: Browser): void {
    this.counts.browsers[browser] = (this.counts.browsers[browser] ?? 0) + 1;
  }

  cameBack(): void {
    this.counts.reconnects++;
  }

  runBegan(): void {
    this.counts.runs++;
  }

  /** A tick of the running game with somebody connected. */
  tick(floor: number): void {
    this.counts.minutes += 1 / this.ticksPerMinute;
    this.counts.floor = Math.max(this.counts.floor, floor);
  }

  won(): void {
    this.counts.won++;
  }

  fell(floor: number): void {
    this.counts.fell[floor] = (this.counts.fell[floor] ?? 0) + 1;
  }

  health({ load, slow }: HealthMessage): void {
    this.counts.measured++;
    this.counts.loadSeconds += load;
    if (load >= SLOW_LOAD_SECONDS) this.counts.slowLoads++;
    if (slow) this.counts.slowFrames++;
  }

  /** As it is now. */
  get played(): Played {
    // A hair more than the sum of so many small steps.
    return boundPlayed({ ...this.counts, minutes: this.counts.minutes + 1e-6 });
  }
}

/** Tells the store how one session goes: now and then, and at its end. Nothing waits for it. */
export class TallyReport {
  private told = "";
  private triedAt = -Infinity;
  private busy: Promise<void> | undefined;
  private unwanted = false;

  constructor(
    private readonly code: string,
    private readonly tally: Tally,
    private readonly store: PlayedStore,
    private readonly now: () => number,
  ) {}

  /** `settled`: the run is over or nobody is there. `last`: the session is being closed. */
  async tell(settled: boolean, last = false): Promise<void> {
    if (last) await this.busy;
    const { played, id } = this.tally;
    const text = JSON.stringify(played);
    if (this.busy || this.unwanted || played.players === 0 || text === this.told) return;
    const wait = settled ? SETTLED_EVERY_MS : EVERY_MS;
    if (!last && this.now() - this.triedAt < wait) return;
    this.triedAt = this.now();
    this.busy = this.store(this.code, id, played)
      .then(
        (wanted) => {
          this.told = text;
          this.unwanted = !wanted;
        },
        // Without the error: it could hold the address with the code.
        () => console.error("reports: how a session was played could not be handed over"),
      )
      .finally(() => (this.busy = undefined));
    await this.busy;
  }
}
