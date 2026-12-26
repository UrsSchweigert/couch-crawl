/**
 * What the team lead has decided about who may be in a session: mutes, removals and the switch of
 * the shared link. It outlives a restart of the server: for booked sessions, the only ones that a
 * restarted server opens again, it is kept in a file until their time is over. The run has files of
 * its own (`runs.ts`).
 *
 * The file names nobody. It has the code of the session, and of a player only a digest of the token,
 * with which nobody can join.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { open, rename } from "node:fs/promises";

/** As in the file. */
interface Saved {
  shared: boolean;
  hostMuted: boolean;
  hostRemoved: boolean;
  muted: string[];
  removed: string[];
  inside: string[];
}

/** In place of the token of somebody of whom only the digest is known; no token begins with it. */
export const DIGEST_MARK = "#";

/** How a token stands in a file. */
export const digest = (token: string): string =>
  token.startsWith(DIGEST_MARK)
    ? token.slice(DIGEST_MARK.length)
    : createHash("sha256").update(token).digest("base64url");

export class Decisions {
  /** Called after every change. */
  onChange: (() => void) | undefined;
  private link: boolean;
  private host: { muted: boolean; removed: boolean };
  private readonly muted: Set<string>;
  private readonly removed: Set<string>;
  /** Who had come by the shared link when it was switched off: they may come back. */
  private inside: Set<string>;

  constructor(saved?: Saved) {
    this.link = saved?.shared ?? true;
    this.host = { muted: saved?.hostMuted ?? false, removed: saved?.hostRemoved ?? false };
    this.muted = new Set(saved?.muted);
    this.removed = new Set(saved?.removed);
    this.inside = new Set(saved?.inside);
  }

  /** The link without a seat lets new players in. */
  get shared(): boolean {
    return this.link;
  }

  share(): void {
    if (this.link) return;
    this.link = true;
    this.inside.clear();
    this.onChange?.();
  }

  /** `inside`: the tokens of those who may come back all the same. */
  unshare(inside: Iterable<string>): void {
    if (!this.link) return;
    this.link = false;
    this.inside = new Set([...inside].map(digest));
    this.onChange?.();
  }

  wasInside(token: string): boolean {
    return this.inside.has(digest(token));
  }

  /** The session has ended: whoever came by the shared link needs it again. */
  forgetInside(): void {
    if (this.inside.size === 0) return;
    this.inside.clear();
    this.onChange?.();
  }

  mute(token: string, on: boolean): void {
    if (this.isMuted(token) === on) return;
    if (on) this.muted.add(digest(token));
    else this.muted.delete(digest(token));
    this.onChange?.();
  }

  isMuted(token: string): boolean {
    return this.muted.has(digest(token));
  }

  remove(token: string): void {
    const id = digest(token);
    this.removed.add(id);
    this.muted.delete(id);
    this.inside.delete(id);
    this.onChange?.();
  }

  isRemoved(token: string): boolean {
    return this.removed.has(digest(token));
  }

  /** The host is known by their link, in whichever browser they open it. */
  get hostMuted(): boolean {
    return this.host.muted;
  }

  get hostRemoved(): boolean {
    return this.host.removed;
  }

  muteHost(on: boolean): void {
    if (this.host.muted === on) return;
    this.host.muted = on;
    this.onChange?.();
  }

  removeHost(): void {
    this.host.removed = true;
    this.onChange?.();
  }

  /** Undefined if nothing is decided: then there is nothing to keep. */
  get saved(): Saved | undefined {
    const { link, host, muted, removed, inside } = this;
    if (link && !host.muted && !host.removed && muted.size === 0 && removed.size === 0) {
      return undefined;
    }
    return {
      shared: link,
      hostMuted: host.muted,
      hostRemoved: host.removed,
      muted: [...muted],
      removed: [...removed],
      inside: [...inside],
    };
  }
}

/** `until`: the end of the booked time, in milliseconds since 1970: a restart ends other clocks. */
interface Entry {
  until: number;
  decisions: Decisions;
}

const isSaved = (value: unknown): value is Saved & { until: number } => {
  if (typeof value !== "object" || value === null) return false;
  const { until, shared, hostMuted, hostRemoved, ...lists } = value as Record<string, unknown>;
  const flags = [shared, hostMuted, hostRemoved].every((flag) => typeof flag === "boolean");
  const isList = (list: unknown): boolean =>
    Array.isArray(list) && list.every((id) => typeof id === "string");
  return (
    typeof until === "number" && flags && [lists.muted, lists.removed, lists.inside].every(isList)
  );
};

/** The decisions of all booked sessions. */
export class DecisionStore {
  private readonly entries = new Map<string, Entry>();
  private unwritten = false;
  private writing: Promise<void> | undefined;

  /** Without a `path` they last as long as the program. */
  constructor(
    private readonly path?: string,
    private readonly now: () => number = Date.now,
  ) {
    if (path === undefined) return;
    try {
      const saved = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      for (const [code, entry] of Object.entries(saved)) {
        if (!isSaved(entry)) throw new Error("not a decision");
        this.add(code, entry.until, new Decisions(entry));
      }
    } catch (error) {
      // The first start. Anything else must not keep the game from starting.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.error("decisions: the file could not be read, some may be forgotten");
      }
    }
    this.sweep();
  }

  /** The sessions something is kept of, also from before a restart. */
  get codes(): string[] {
    return [...this.entries.keys()];
  }

  /** Those of a session that is over at `until`, from before a restart if there are any. */
  of(code: string, until: number): Decisions {
    const decisions = this.entries.get(code)?.decisions ?? new Decisions();
    this.add(code, until, decisions);
    if (decisions.saved) this.write();
    return decisions;
  }

  forget(code: string): void {
    const entry = this.entries.get(code);
    if (!entry) return;
    entry.decisions.onChange = undefined;
    this.entries.delete(code);
    if (entry.decisions.saved) this.write();
  }

  /** Forgets the sessions whose time is over, and tries again what could not be written. */
  sweep(): void {
    for (const [code, { until }] of this.entries) if (until <= this.now()) this.forget(code);
    if (this.unwritten) this.write();
  }

  /** Resolves once everything is in the file, or could not be written. */
  async settled(): Promise<void> {
    while (this.writing) await this.writing;
  }

  private add(code: string, until: number, decisions: Decisions): void {
    decisions.onChange = () => this.write();
    this.entries.set(code, { until, decisions });
  }

  private write(): void {
    if (this.path === undefined) return;
    this.unwritten = true;
    this.writing ??= this.writeAll(this.path).finally(() => (this.writing = undefined));
  }

  private async writeAll(path: string): Promise<void> {
    while (this.unwritten) {
      this.unwritten = false;
      const all: Record<string, unknown> = {};
      for (const [code, { until, decisions }] of this.entries) {
        const { saved } = decisions;
        if (saved) all[code] = { until, ...saved };
      }
      try {
        // Beside it and then in its place: a crash leaves the old file or the new one, never half.
        const file = await open(`${path}.new`, "w", 0o600);
        try {
          await file.writeFile(JSON.stringify(all));
          await file.sync();
        } finally {
          await file.close();
        }
        await rename(`${path}.new`, path);
      } catch {
        // The game goes on; the next sweep tries again.
        this.unwritten = true;
        console.error("decisions: the file could not be written");
        return;
      }
    }
  }
}
