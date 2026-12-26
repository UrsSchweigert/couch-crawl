/**
 * How many players were connected, on the server's own disk: a server that has just started learns
 * from it that it was stopped while people played, and says so in `/health`. The file holds a
 * number and a time, nothing about anybody.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** An older one says nothing: the machine was off in between, or nobody was there any more. */
export const RECENT_MS = 5 * 60_000;

export class Presence {
  /** Who was playing when the server went down; 0 if nobody was. */
  readonly interrupted: number;
  private readonly path: string | undefined;
  private written: number;

  /** Without a `folder` nothing is kept. */
  constructor(
    folder?: string,
    private readonly now: () => number = Date.now,
  ) {
    // Not `<code>.json`: `runs.ts` leaves it alone.
    this.path = folder === undefined ? undefined : join(folder, "presence");
    this.interrupted = this.written = this.read();
  }

  private read(): number {
    if (this.path === undefined) return 0;
    try {
      const { at, players } = JSON.parse(readFileSync(this.path, "utf8")) as Record<
        string,
        unknown
      >;
      const recent = typeof at === "number" && Math.abs(this.now() - at) < RECENT_MS;
      return recent && Number.isInteger(players) ? (players as number) : 0;
    } catch {
      // The first start, or half a file: then nobody is told, and the game starts all the same.
      return 0;
    }
  }

  /** Called every half minute. */
  keep(players: number): void {
    if (this.path === undefined || (players === 0 && this.written === 0)) return;
    try {
      mkdirSync(join(this.path, ".."), { recursive: true, mode: 0o700 });
      writeFileSync(this.path, JSON.stringify({ at: this.now(), players }), { mode: 0o600 });
      this.written = players;
    } catch {
      console.error("presence: the file could not be written");
    }
  }
}
