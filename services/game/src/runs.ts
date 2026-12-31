/**
 * The run of a booked session on the game server's own disk, so that a restart of the server costs
 * the party no more than the floor they were on. One file for each session, written anew whenever
 * the party comes to another floor, a boss falls, or who plays and what the lead has set changes;
 * gone when the booked time is over.
 *
 * The files name nobody: a player is the digest of their token, as in `decisions.ts`.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { open, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { PLAYER_COLORS, isHeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { packRun, readKeptHero, unpackRun, type KeptHero, type SavedRun } from "@couch-crawl/sim";
import { CODE_PATTERN } from "./limits";
import { savedTally, type SavedTally } from "./tally";

/** The run as it was at one moment, to go on from there. */
export interface Checkpoint {
  run: SavedRun;
  /**
   * By the digest of the token, for a slot may pass to somebody else: also of those who had left by
   * then.
   */
  heroes: Map<string, KeptHero>;
  /** Seconds the run had taken of the session by then. */
  taken: number;
}

export interface SavedMember {
  /** The digest of the token. */
  id: string;
  slot: number;
  heroClass: HeroClassValue;
  color: number;
  bot: boolean;
  /** Their hero was in the game; the others had left it and could come back. */
  here: boolean;
}

/** What a session needs to go on after a restart, once a run has been started in it. */
export interface SavedSession {
  /** Milliseconds left of the session. */
  endsIn: number;
  /** "lobby" also when the last run was won, or the lead has ended the session. */
  phase: "lobby" | "running" | "paused";
  /** Seconds of the session that had passed when the run began. */
  since: number;
  locked: boolean;
  decorations: boolean;
  /** Whether the end screen names the website; not in files of an earlier program. */
  website?: boolean;
  /** Those of the next run and of this one, one bit for each. */
  quests: number;
  questsNow: number;
  introsSeen: number;
  /** The seed of the latest run begun (`session.ts`); not in files of an earlier program. */
  run?: number;
  members: SavedMember[];
  /** Where the run goes on; undefined on the surface it starts from. */
  floor: Checkpoint | undefined;
  /** Where the lead can restart from. */
  boss: Checkpoint | undefined;
  /** How the session was played so far, in counts; undefined where nobody counts. */
  tally: SavedTally | undefined;
}

/** A session that has been taken up again this often without lasting is not tried once more. */
export const MAX_TRIES = 5;
/** So long it has to last. */
export const STEADY_MS = 60_000;

const packPoint = ({ run, heroes, taken }: Checkpoint) => ({
  run: packRun(run),
  heroes: Object.fromEntries(heroes),
  taken,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Throws if it does not fit; undefined if there is none. */
function unpackPoint(value: unknown): Checkpoint | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value) || !isRecord(value.heroes)) throw new Error("not a run");
  const run = unpackRun(value.run);
  const heroes = Object.entries(value.heroes);
  if (!run || !Number.isFinite(value.taken)) throw new Error("not a run");
  return {
    run,
    heroes: new Map(
      heroes.map(([id, hero]) => {
        const kept = readKeptHero(hero);
        if (!kept) throw new Error("not a hero");
        return [id, kept];
      }),
    ),
    taken: value.taken as number,
  };
}

const isMember = (value: unknown): value is SavedMember =>
  isRecord(value) &&
  typeof value.id === "string" &&
  Number.isInteger(value.slot) &&
  isHeroClass(value.heroClass) &&
  PLAYER_COLORS[value.color as number] !== undefined &&
  typeof value.bot === "boolean" &&
  typeof value.here === "boolean";

const PHASES = ["lobby", "running", "paused"] as const;

/** Throws if the text is not of this version of the program. */
function unpack(text: string, now: number): SavedSession {
  const all = JSON.parse(text) as Record<string, unknown>;
  const { endsAt, since, locked, decorations, quests, questsNow, introsSeen, members } = all;
  const phase = PHASES.find((p) => p === all.phase);
  const good =
    phase &&
    [endsAt, since, quests, questsNow, introsSeen].every(Number.isFinite) &&
    [locked, decorations].every((flag) => typeof flag === "boolean") &&
    Array.isArray(members) &&
    members.every(isMember);
  if (!good) throw new Error("not a session");
  return {
    ...({ since, locked, decorations, quests, questsNow, introsSeen, members } as SavedSession),
    phase,
    ...(typeof all.website === "boolean" ? { website: all.website } : {}),
    run: Number.isInteger(all.run) ? (all.run as number) : undefined,
    endsIn: (endsAt as number) - now,
    floor: unpackPoint(all.floor),
    boss: unpackPoint(all.boss),
    // Without it the run goes on all the same.
    tally: savedTally(all.tally),
  };
}

/** `until`: the end of the booked time, in milliseconds since 1970. */
interface Entry {
  until: number;
  /** As in the file, but for `until` and `tries`; undefined: there is nothing to keep. */
  text: string | undefined;
  tries: number;
  triedAt: number;
}

/** The runs of all booked sessions. */
export class RunStore {
  private readonly entries = new Map<string, Entry>();
  /** Sessions whose file is not as it should be. */
  private readonly unwritten = new Set<string>();
  private writing: Promise<void> | undefined;

  /** Without a `folder` they last as long as the program. */
  constructor(
    private readonly folder?: string,
    private readonly now: () => number = Date.now,
  ) {
    if (folder === undefined) return;
    try {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      for (const name of readdirSync(folder)) this.read(folder, name);
    } catch {
      // It must not keep the game from starting.
      console.error("runs: the folder could not be read, some may be lost");
    }
    this.sweep();
  }

  /** The sessions something is kept of, also from before a restart. */
  get codes(): string[] {
    return [...this.entries.keys()];
  }

  /** How a session was played so far: also before its first run, and where that does not fit. */
  tallyOf(code: string): SavedTally | undefined {
    const text = this.entries.get(code)?.text;
    return text === undefined ? undefined : savedTally(JSON.parse(text).tally);
  }

  /**
   * What there is of a session that is over at `until`. If it does not fit, or has been tried too
   * often, it is dropped.
   */
  take(code: string, until: number): SavedSession | undefined {
    const entry = this.entries.get(code) ?? { until, text: undefined, tries: 0, triedAt: 0 };
    entry.until = until;
    this.entries.set(code, entry);
    // Without a phase there are only the counts: no run had been begun.
    if (entry.text === undefined || !("phase" in JSON.parse(entry.text))) return undefined;
    if (entry.tries >= MAX_TRIES) {
      console.error("runs: one was dropped, it has not lasted after several restarts");
      this.keep(code, undefined);
      return undefined;
    }
    try {
      const saved = unpack(entry.text, this.now());
      entry.tries++;
      entry.triedAt = this.now();
      this.write(code);
      return saved;
    } catch {
      this.drop(code);
      return undefined;
    }
  }

  /** It did not fit after all. */
  drop(code: string): void {
    console.error("runs: one from another version of the program was dropped");
    this.keep(code, undefined);
  }

  /**
   * Remembers a session as it is now; one that is not known (any more) is not kept. `tally`: what
   * there is of one that has had no run.
   */
  keep(code: string, saved: SavedSession | undefined, tally?: SavedTally): void {
    const entry = this.entries.get(code);
    if (!entry) return;
    let text: string | undefined;
    if (saved) {
      const { endsIn, floor, boss, ...rest } = saved;
      text = JSON.stringify({
        ...rest,
        // The clock goes on while the server is off.
        endsAt: this.now() + endsIn,
        floor: floor && packPoint(floor),
        boss: boss && packPoint(boss),
      });
    }
    if (!saved && tally) text = JSON.stringify({ tally });
    if (text === undefined && entry.text === undefined) return;
    entry.text = text;
    this.write(code);
  }

  forget(code: string): void {
    const entry = this.entries.get(code);
    if (!entry) return;
    this.entries.delete(code);
    if (entry.text !== undefined) this.write(code);
  }

  /** Forgets the sessions whose time is over, and tries again what could not be written. */
  sweep(): void {
    for (const [code, entry] of this.entries) {
      if (entry.until <= this.now()) this.forget(code);
      else if (entry.tries > 0 && this.now() - entry.triedAt >= STEADY_MS) {
        entry.tries = 0;
        this.write(code);
      }
    }
    this.start();
  }

  /** Resolves once everything is in the files, or could not be written. */
  async settled(): Promise<void> {
    while (this.writing) await this.writing;
  }

  private read(folder: string, name: string): void {
    const code = name.replace(/\.json$/, "");
    if (code !== name && CODE_PATTERN.test(code)) {
      try {
        const { until, tries, ...rest } = JSON.parse(readFileSync(join(folder, name), "utf8"));
        if (!Number.isFinite(until) || !Number.isInteger(tries)) throw new Error("not a session");
        this.entries.set(code, { until, tries, triedAt: this.now(), text: JSON.stringify(rest) });
        return;
      } catch {
        console.error("runs: a file could not be read and was dropped");
      }
      this.write(code);
    }
    // Left by a crash while it was written: the whole one is beside it.
    else if (name.endsWith(".new")) rmSync(join(folder, name), { force: true });
  }

  private write(code: string): void {
    this.unwritten.add(code);
    this.start();
  }

  private start(): void {
    if (this.folder === undefined || this.unwritten.size === 0) return;
    this.writing ??= this.writeAll(this.folder).finally(() => (this.writing = undefined));
  }

  private async writeAll(folder: string): Promise<void> {
    const failed: string[] = [];
    for (const code of this.unwritten) {
      this.unwritten.delete(code);
      try {
        await this.writeOne(join(folder, `${code}.json`), this.entries.get(code));
      } catch {
        failed.push(code);
      }
    }
    if (failed.length === 0) return;
    // The game goes on; the next sweep tries again.
    for (const code of failed) this.unwritten.add(code);
    console.error("runs: a file could not be written");
  }

  private async writeOne(path: string, entry: Entry | undefined): Promise<void> {
    if (entry?.text === undefined) return rm(path, { force: true });
    const { until, tries, text } = entry;
    // Beside it and then in its place: a crash leaves the old file or the new one, never half.
    const file = await open(`${path}.new`, "w", 0o600);
    try {
      await file.writeFile(JSON.stringify({ until, tries, ...JSON.parse(text) }));
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(`${path}.new`, path);
  }
}
