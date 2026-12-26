/**
 * Counts for how many people of a session the game failed (docs/specs/reports.md, "Crash-free
 * stays"). A person is the digest of their token, as in `runs.ts`: only on this server, and only
 * until the booked time is over. What is handed on are counts.
 */
import {
  MAX_LATEST,
  MAX_STAYS,
  decodeStays,
  versionOf,
  type Browser,
  type Failure,
  type FailureKind,
  type FailureMessage,
  type PageFailure,
  type StayCounts,
} from "@couch-crawl/protocol";

/** Set by infra/aws/publish.sh. */
export const VERSION = versionOf(process.env.VERSION);

/** A tick this late: the players' pages take the connection for lost (`SILENCE_MS` in the game). */
export const STALL_MS = 5000;
/** People whose game could not start, of one session: anybody with its code can say that. */
const MAX_STRANGERS = 10;
/** In place of a digest, for somebody who has not been let in; no digest has it. */
const STRANGER = "?";

/** The counts as they outlive a restart. */
export interface SavedStays {
  counts: StayCounts;
  /** Each person, and how the game has failed for them. */
  people: [id: string, kinds: FailureKind[]][];
  /** Who was connected. */
  here: string[];
  /** The server was told to stop: it does not fall over. */
  stopping: boolean;
}

/** Undefined for what is none, or is of another version of the program. */
export function savedStays(value: unknown): SavedStays | undefined {
  const { counts: given, people, here, stopping } = (value ?? {}) as Record<string, unknown>;
  const counts = decodeStays(given);
  const isId = (id: unknown): boolean => typeof id === "string";
  const good =
    counts &&
    Array.isArray(people) &&
    people.every((one) => Array.isArray(one) && isId(one[0]) && Array.isArray(one[1])) &&
    Array.isArray(here) &&
    here.every(isId) &&
    typeof stopping === "boolean";
  return good ? ({ counts, people, here, stopping } as SavedStays) : undefined;
}

export class Stays {
  /** Who is connected, by digest: set before it is kept. */
  here: string[] = [];
  stopping = false;
  private readonly people: Map<string, Set<FailureKind>>;
  private crashes = 0;
  private stalls = 0;
  private readonly kinds: Partial<Record<FailureKind, number>> = {};
  private readonly latest: Failure[] = [];

  /** `before`: this server or the session was down since. Whoever was connected was cut off. */
  constructor(
    before?: SavedStays,
    private readonly now: () => number = Date.now,
    private readonly version = VERSION,
  ) {
    this.people = new Map(before?.people.map(([id, kinds]) => [id, new Set(kinds)]));
    if (!before) return;
    const { crashes, stalls, kinds, latest, version: then } = before.counts;
    Object.assign(this, { crashes, stalls, kinds: { ...kinds }, latest: [...latest] });
    const cut = before.here.filter((id) => this.people.has(id));
    if (cut.length === 0) return;
    const kind = before.stopping ? "restart" : "crash";
    if (kind === "crash") this.crashes++;
    for (const id of cut) this.people.get(id)!.add(kind);
    this.write({ kind, version: then, n: cut.length });
    console.error(`failure: ${kind}, ${then}, ${cut.length} connected`);
  }

  /** `before`: who they were, if they had to be let in anew after a restart. */
  came(id: string, before?: string): void {
    if (this.people.has(id)) return;
    const known = before === undefined ? undefined : this.people.get(before);
    if (known) this.people.delete(before!);
    else if (this.people.size >= MAX_STAYS) return;
    this.people.set(id, known ?? new Set());
  }

  /** From the page of somebody who is in. Each kind counts once for a person. False: it is no news. */
  failed(id: string, { id: failure, kind, version }: FailureMessage, browser: Browser): boolean {
    const kinds = this.people.get(id);
    if (!kinds) return false;
    // They could not start at first, and it was counted then.
    const told = this.people.delete(STRANGER + failure);
    if (kinds.has(kind)) return false;
    kinds.add(kind);
    if (!told) this.write({ kind, version, browser, n: 1 });
    return !told;
  }

  /** The same from somebody who did not get in. */
  strangerFailed({ id, kind, version }: FailureMessage, browser: Browser): boolean {
    const strangers = [...this.people.keys()].filter((one) => one.startsWith(STRANGER)).length;
    if (this.people.has(STRANGER + id) || strangers >= MAX_STRANGERS) return false;
    if (this.people.size >= MAX_STAYS) return false;
    this.people.set(STRANGER + id, new Set<PageFailure>([kind]));
    this.write({ kind, version, browser, n: 1 });
    return true;
  }

  /** The tick stood still with so many connected. By itself it makes no stay a failed one. */
  stalled(n: number): void {
    this.stalls++;
    this.write({ kind: "stall", version: this.version, n: Math.min(n, MAX_STAYS) });
  }

  private write(one: Omit<Failure, "at">): void {
    const at = new Date(Math.floor(this.now() / 3_600_000) * 3_600_000).toISOString();
    this.kinds[one.kind] = (this.kinds[one.kind] ?? 0) + one.n;
    this.latest.push({ at, ...one });
    if (this.latest.length > MAX_LATEST) this.latest.shift();
  }

  get counts(): StayCounts {
    const { version, crashes, stalls, kinds, latest, people } = this;
    const failed = [...people.values()].filter((of) => of.size > 0).length;
    return structuredClone({ version, n: people.size, failed, crashes, stalls, kinds, latest });
  }

  get saved(): SavedStays {
    const people = [...this.people].map(([id, kinds]): [string, FailureKind[]] => [id, [...kinds]]);
    return { counts: this.counts, people, here: [...this.here], stopping: this.stopping };
  }
}

/** For the log, which is kept for 14 days: no name, no code of a session, no address. */
export const failureLine = (
  { kind, version, text, place }: FailureMessage,
  browser: Browser,
): string =>
  `failure: ${kind}, ${version}, ${browser}: ${text || "no words"} (${place || "no place"})`;
