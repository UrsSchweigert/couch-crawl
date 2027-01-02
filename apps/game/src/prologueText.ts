/**
 * The story from the beginning: it scrolls slowly up the screen where a run begins
 * (docs/specs/onboarding.md, "The intro"). The words, and when they are there. No DOM, so it is
 * tested. Not to be confused with intro.ts, the films of the bosses.
 */
import { PROLOGUE_DE } from "./german/prologue";
import { inLanguage } from "./language";
import { MAX_FRAME_MS } from "./story";

export const PROLOGUE = {
  title: "The town without a light",
  /** The setting, and at the end the mission; the last one stays in the middle for a while. */
  lines: [
    "There was once a town that never got dark. Every evening for thirty years, one man lit its lamps.",
    "One night they all went out. He had carried the lights down the cellar stairs and made himself a crown of them. Now he is the Lantern King.",
    "Below lies what the town used and then forgot: a cellar, a kitchen garden, an ice house. Whoever was left there works for him now. They are not wicked. He was only the first to ask.",
    "The mayor is looking for volunteers: you. Go down together, past a bell, a cook and a hog. Ten floors down waits the King.",
    "Bring the lights home.",
  ],
  /** While it scrolls. */
  skip: "Skip",
  /** While it stands still, and once it waits at its end. */
  done: "Go on",
} as const;
export const prologueWords = inLanguage(PROLOGUE, PROLOGUE_DE);

/** From the first line to the last: as long as it takes to read it. */
export const SCROLL_MS = 40_000;
/** So long the last line stays, and fades at the end of it. */
export const REST_MS = 5_000;
const FADE_MS = 1_000;
/** Who closes the still page sooner has not read it. */
export const READ_MS = 15_000;

export interface PrologueState {
  /** The same on all floors of a run, another one for every run. */
  run: number;
  level: number;
  /** The run has not been started: the start brings a new one, but it is the same evening. */
  lobby: boolean;
  /** A run begins on this floor. */
  begins: boolean;
  /** It cannot be read now, so no time runs. */
  covered: boolean;
  /** The system asks for less motion. */
  calm: boolean;
  /** At its end it waits for a press: where the game waits for it, a run never starts by itself. */
  waits: boolean;
}

export interface PrologueSight {
  /** It does not move, and is scrolled by hand. */
  still: boolean;
  /** How far it has come, 0 to 1. */
  share: number;
  /** 1, and less as it goes. */
  opacity: number;
  /** There is nothing to skip: it stands still, or waits at its end. */
  done: boolean;
}

/** What is kept of a run whose intro was read to its end, behind the run. */
const READ = "read";

/** Once a run, where that begins; from the help again on any floor. */
export class Prologue {
  private run: number | undefined;
  private level: number | undefined;
  /** This run was seen before its start. */
  private waited = false;
  /** The first run to come has been played before. */
  private goesOn = false;
  /** `ms`: how far it has scrolled; `stood`: how long it has been there without that. */
  private now: { ms: number; stood: number; asked: boolean } | undefined;
  /** It was there in the last frame. */
  private visible = false;

  /** `kept`: what `keep` was last given in this tab, so that a reload does not bring it again. */
  constructor(
    private kept = "",
    private readonly keep: (kept: string) => void = () => {},
  ) {}

  /** The player takes up a saved run. */
  resume(): void {
    this.goesOn = true;
  }

  /** Once per drawn frame, with the time since the last one; no state: the floor is not known. */
  frame(state: PrologueState | undefined, ms: number): PrologueSight | undefined {
    this.visible = false;
    if (!state) return undefined;
    const { run, level, lobby, begins, covered, calm, waits } = state;
    if (run !== this.run) {
      if (this.waited && this.seen) this.remember(run, this.told);
      else {
        this.now = undefined;
        if (this.goesOn) this.remember(run, false);
      }
      this.goesOn = this.waited = false;
      this.run = run;
    }
    if (lobby) this.waited = true;
    if (level !== this.level) this.now = undefined;
    this.level = level;
    if (begins && !this.seen) {
      this.remember(run, false);
      this.now = { ms: 0, stood: 0, asked: false };
    }
    if (!this.now || covered) return undefined;
    this.visible = true;
    const still = calm || this.now.asked;
    const passed = Math.min(ms, MAX_FRAME_MS);
    if (still) this.now.stood += passed;
    else this.now.ms = Math.min(this.now.ms + passed, waits ? SCROLL_MS : Infinity);
    const left = SCROLL_MS + REST_MS - this.now.ms;
    if (left <= 0) {
      this.close();
      return undefined;
    }
    return {
      still,
      share: Math.min(this.now.ms / SCROLL_MS, 1),
      opacity: still ? 1 : Math.min(left / FADE_MS, 1),
      done: still || (waits && this.now.ms >= SCROLL_MS),
    };
  }

  /** It is there, or waits behind something that covers it. */
  get open(): boolean {
    return this.now !== undefined;
  }

  /** It has been there in this run, before a reload too, and is gone. */
  get past(): boolean {
    return this.seen && !this.open;
  }

  /** It can be seen, and nothing covers it. */
  get shown(): boolean {
    return this.open && this.visible;
  }

  /** It has been read to its end in this run: nobody has to be told in short how that began. */
  get told(): boolean {
    return this.seen && this.kept.endsWith(` ${READ}`);
  }

  /** From the help: it stands still then, as somebody wants to look something up. */
  again(): void {
    this.now = { ms: 0, stood: 0, asked: true };
  }

  /** The button, or the key that closes what is open; false if it was not there to be seen. */
  close(): boolean {
    if (!this.now || !this.visible) return false;
    const whole = this.now.ms >= SCROLL_MS || this.now.stood >= READ_MS;
    this.now = undefined;
    if (whole && this.run !== undefined) this.remember(this.run, true);
    return true;
  }

  private get seen(): boolean {
    return this.kept.split(" ")[0] === String(this.run);
  }

  private remember(run: number, read: boolean): void {
    this.kept = read ? `${run} ${READ}` : String(run);
    this.keep(this.kept);
  }
}

/** Where the title begins, and where the middle of the last line comes to rest, as shares of the height. */
const FROM = 0.55;
const TO = 0.45;

/**
 * How far down the text stands, in pixels, in a window of this height. `last`: from the top of the
 * text to the middle of its last line.
 */
export const scrolled = (share: number, height: number, last: number): number =>
  FROM * height + (TO * height - last - FROM * height) * share;
