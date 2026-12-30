/**
 * Counts how a session is played, for the operator's reports (docs/specs/reports.md): for all of its
 * players together. Names, addresses, chat and single players never get in here.
 */
import { randomBytes } from "node:crypto";
import {
  SLOW_LOAD_SECONDS,
  boundPlayed,
  decodePlayed,
  forKeeping,
  nothingPlayed,
  type Browser,
  type HealthMessage,
  type Played,
} from "@couch-crawl/protocol";
import {
  CASTING_HALL,
  allHandsBeaten,
  foundCount,
  questResults,
  type World,
} from "@couch-crawl/sim";
import { Stays, savedStays, type SavedStays } from "./stays";

/** Hands the counts to where they are kept. False: nobody wants to know (any more). */
export type PlayedStore = (code: string, id: string, played: Played) => Promise<boolean>;

const EVERY_MS = 10 * 60 * 1000;
/** Sooner when nothing much will change any more. */
const SETTLED_EVERY_MS = 60 * 1000;

/** The counts as they outlive a restart of the server (`runs.ts`), to be gone on with. */
export interface SavedTally {
  id: string;
  played: Played;
  /** Missing from a program that did not count them. */
  stays?: SavedStays | undefined;
}

/** Undefined for what is none, or is of another version of the program. */
export function savedTally(value: unknown): SavedTally | undefined {
  const { id, played: given } = (value ?? {}) as Record<string, unknown>;
  const played = decodePlayed(given);
  if (typeof id !== "string" || !/^[0-9a-f]{16}$/.test(id) || !played) return undefined;
  const stays = savedStays((value as Record<string, unknown>).stays);
  return { id, played, ...(stays ? { stays } : {}) };
}

export class Tally {
  /** Stays the same when the counts go on after a restart, so that nothing is counted twice. */
  readonly id: string;
  /** For whom the game failed. */
  readonly stays: Stays;
  private readonly counts: Played;
  private readonly ticksPerMinute: number;

  constructor(tickRate: number, before?: SavedTally) {
    this.ticksPerMinute = tickRate * 60;
    this.id = before?.id ?? randomBytes(8).toString("hex");
    this.stays = new Stays(before?.stays);
    this.counts = before ? structuredClone(before.played) : nothingPlayed();
    // This server counts them: none so far is known to be none.
    this.counts.bosses ??= 0;
    this.counts.secrets ??= 0;
    this.counts.ended ??= false;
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
  tick(world: World): void {
    this.counts.minutes += 1 / this.ticksPerMinute;
    this.reached(world);
  }

  /** How far the party is: the most of any run counts. */
  reached(world: World): void {
    const { counts } = this;
    counts.floor = Math.max(counts.floor, world.deepest);
    counts.bosses = Math.max(counts.bosses ?? 0, world.bossesBeaten);
    counts.secrets = Math.max(counts.secrets ?? 0, foundCount(world.found));
    if (world.deepest === CASTING_HALL) {
      counts.allHands = Math.max(counts.allHands ?? 0, allHandsBeaten(world) ? 1 : 0);
    }
    if (!world.quests) return;
    const done = questResults(world).filter(([, part, whole]) => part === whole).length;
    counts.quests = Math.max(counts.quests ?? 0, done);
  }

  /** The team lead has ended the session, or taken that back. */
  ended(yes: boolean): void {
    this.counts.ended = yes;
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
    const { counts, stays } = this;
    return boundPlayed({ ...counts, minutes: counts.minutes + 1e-6, stays: stays.counts });
  }

  /** For the server's disk. A minute that has begun is not in it. */
  get saved(): SavedTally {
    const played = forKeeping(this.played);
    delete played.stays;
    return { id: this.id, played, stays: this.stays.saved };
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
    const nobody = played.players === 0 && !played.stays?.n;
    if (this.busy || this.unwanted || nobody || text === this.told) return;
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
