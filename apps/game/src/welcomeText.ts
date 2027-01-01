/** The short page on entering, and when it is there; docs/specs/onboarding.md. No DOM, so it is tested. */
import { WELCOME_DE } from "./german/welcome";
import { inLanguage } from "./language";

export const WELCOME = {
  title: "Bring the lights back.",
  lines: [
    "Stay together. Help up whoever has fallen: just stand beside them.",
    "Each floor hides a secret. Each one weakens the bosses and brings better gear.",
    "Better gear puts itself on. Spend your gold together at the merchant.",
    "Red on the floor means: step out.",
  ],
  button: "Got it",
} as const;
export const welcomeWords = inLanguage(WELCOME, WELCOME_DE);

/**
 * It comes by itself where a run begins, after the intro (prologueText.ts), which says who waits below, until somebody has said "Got it" once in this browser, and
 * goes when the party goes down. From the help it can be had again on any floor.
 */
export class Welcome {
  private floor: number | undefined;
  private due: boolean;

  /** `due`: it comes by itself. `keep`: remembers that it has been read. */
  constructor(
    due: boolean,
    private readonly keep: () => void,
  ) {
    this.due = due;
  }

  /**
   * Once per drawn frame; `begins`: a run begins on this floor. `later`: the intro is there, and
   * this waits for it. It is due until it has been seen.
   */
  frame(level: number | undefined, begins: boolean, later = false): boolean {
    if (level === undefined) return false;
    if (this.due && begins && !later) {
      this.due = false;
      this.floor = level;
    }
    if (this.floor !== level) this.floor = undefined;
    return this.open;
  }

  get open(): boolean {
    return this.floor !== undefined;
  }

  /** From the help. */
  again(level: number | undefined): void {
    this.due = false;
    this.floor = level;
  }

  /** "Got it", or the key that closes what is open; false if it was not there. */
  close(): boolean {
    if (!this.open) return false;
    this.floor = undefined;
    this.keep();
    return true;
  }
}
