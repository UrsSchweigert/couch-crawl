/** The calls that are on, and where on the screen they point to. */
import type { Signal } from "@couch-crawl/protocol";

export interface Call {
  slot: number;
  signal: Signal;
}

export class Calls {
  private list: Call[] = [];

  /** Says whether this turned one on that was off. */
  set(slot: number, signal: Signal, on: boolean): boolean {
    const was = this.has(slot, signal);
    this.list = this.list.filter((c) => c.slot !== slot || c.signal !== signal);
    if (on) this.list.push({ slot, signal });
    return on && !was;
  }

  has(slot: number, signal: Signal): boolean {
    return this.list.some((c) => c.slot === slot && c.signal === signal);
  }

  /** Those of everybody but `own`: nobody is shown their own call. */
  others(own: number | undefined): readonly Call[] {
    return this.list.filter((c) => c.slot !== own);
  }

  clear(): void {
    this.list = [];
  }
}

/**
 * Where to point to something at `x`, `y` from the middle of the view: the place on the border of
 * a box of the given half size, or undefined if it lies inside and needs no arrow.
 */
export function edgePoint(
  x: number,
  y: number,
  halfWidth: number,
  halfHeight: number,
): { x: number; y: number; angle: number } | undefined {
  const out = Math.max(Math.abs(x) / halfWidth, Math.abs(y) / halfHeight);
  if (out <= 1) return undefined;
  return { x: x / out, y: y / out, angle: Math.atan2(y, x) };
}

/** One call for each player to show in the room: "help" goes before "to me". */
export function oneEach(calls: readonly Call[]): Call[] {
  const bySlot = new Map<number, Call>();
  for (const call of calls) {
    if (call.signal === "help" || !bySlot.has(call.slot)) bySlot.set(call.slot, call);
  }
  return [...bySlot.values()];
}

/** The nearest height from `y` down that is free of the words already placed. */
export function freeHeight(
  x: number,
  y: number,
  placed: readonly { x: number; y: number }[],
): number {
  let free = y;
  while (placed.some((p) => Math.abs(p.x - x) < 130 && Math.abs(p.y - free) < 22)) free += 22;
  return free;
}
