/**
 * The numbers over a fight: what one's own blows and heals have done, and nobody else's
 * (docs/specs/interface.md). No Phaser, so it is tested; numbersView.ts draws them.
 */
import type { NumberRow } from "@couch-crawl/protocol";

/** Blows on the same one within this time make one number. */
export const ADD_UP_MS = 250;
/** So long a number is there after the last blow that counts in it. */
export const NUMBER_MS = 900;
/** More than there is to read; the oldest go. */
const MOST = 40;

interface Entry {
  heal: boolean;
  of: number;
  x: number;
  y: number;
  amount: number;
  from: number;
  last: number;
}
export interface Shown {
  heal: boolean;
  x: number;
  y: number;
  text: string;
  /** 0 as it comes to 1 as it goes. */
  age: number;
}

export class Numbers {
  private entries: Entry[] = [];

  /** `on`: whether the player wants them. */
  constructor(public on = true) {}

  add(rows: readonly NumberRow[], now: number): void {
    if (!this.on) return;
    for (const [healed, of, x, y, amount] of rows) {
      const heal = healed === 1;
      const open = this.entries.find(
        (e) => e.heal === heal && e.of === of && now - e.from < ADD_UP_MS,
      );
      if (open) Object.assign(open, { x, y, amount: open.amount + amount, last: now });
      else this.entries.push({ heal, of, x, y, amount, from: now, last: now });
    }
    this.entries.splice(0, this.entries.length - MOST);
  }

  /** Once per drawn frame. */
  frame(now: number): Shown[] {
    this.entries = this.on ? this.entries.filter(({ last }) => now - last < NUMBER_MS) : [];
    return this.entries.map(({ heal, x, y, amount, last }) => ({
      ...{ heal, x, y, text: heal ? `+${amount}` : String(amount) },
      age: Math.max(now - last, 0) / NUMBER_MS,
    }));
  }

  /** Another floor. */
  clear(): void {
    this.entries = [];
  }
}
