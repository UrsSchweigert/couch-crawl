/**
 * What the box says to whoever has just done a step of a quest: what it was, why it matters in the
 * story and what comes next. The words are in questWords.ts, and when it is due is decided by `QuestNews` in
 * questText.ts. No DOM, so it is tested in Node.
 */
import { PRISONERS, favourLate } from "@couch-crawl/sim";
import { fill } from "./language";
import { questWords } from "./questWords";
import { CALM_MS, MAX_FRAME_MS } from "./story";

export interface Deed {
  /** What was done. */
  title: string;
  /** Why it matters. */
  text: string;
  /** What comes next. */
  next: string;
  /** The quest whose last step it was: of no use once the boss has fallen. */
  favour?: number;
}

/** Looked up as it is shown: the player may switch the language while it waits or is read. */
export const lazyDeed = (words: () => Deed, favour?: number): Deed => ({
  get title() {
    return words().title;
  },
  get text() {
    return words().text;
  },
  get next() {
    return words().next;
  },
  ...(favour === undefined ? {} : { favour }),
});

/** `free`: how many are free by now; `keys`: how many the party has left. */
export function cageDeed(node: number, people: number, free: number, keys: number): Deed {
  const { cageDeed, lastCage, freed } = questWords();
  const values = { who: freed[node]!, people, free, all: PRISONERS, keys };
  if (free === PRISONERS) {
    return { title: lastCage.title, text: fill(lastCage.text, values), next: lastCage.next };
  }
  const { title, text, nextNone, nextOne, nextMore } = cageDeed;
  const next = keys > 0 ? fill(keys === 1 ? nextOne : nextMore, values) : nextNone;
  return { title: fill(title, values), text: fill(text, values), next };
}

/** `open`: how many are open by now; `next`: the floor of one that is not. */
export function doorDeed(node: number, open: number, next: number | undefined): Deed {
  const { doorDeed: words, behind } = questWords();
  return {
    title: words.title,
    text: fill(words.text, { behind: behind[node]!, open, all: behind.length }),
    next: next === undefined ? words.nextNone : fill(words.next, { floor: next }),
  };
}

export function keyDeed(mark: string, door: number, alone: boolean): Deed {
  const { title, text, next, nextAlone } = questWords().keyDeed;
  return {
    title: fill(title, { mark }),
    text: fill(text, { floor: door }),
    next: alone ? nextAlone : next,
  };
}

/** Long enough for somebody who reads slowly, in a language that is not their own. */
export const deedMs = ({ title, text, next }: Deed): number =>
  Math.min(4000 + 60 * (title.length + text.length + next.length), 25_000);
/** Held up for so long by a fight, it is no longer about what somebody has "just" done. */
export const LATE_MS = 120_000;

/** So long after a box was last seen the X key is still meant for it, not for the practice. */
export const X_MS = 1000;

export interface DeedScene {
  /** Nothing can be read now: camp, help, the introduction of a boss. */
  covered: boolean;
  /** Fiends are at the own hero, or something more urgent stands in its place. */
  busy: boolean;
  /** On another floor "this floor" and "next" would no longer be true. */
  level: number;
  /** How many bosses the party has beaten. */
  beaten: number;
}

interface Waiting {
  kind: string;
  deed: Deed;
  left: number;
  waited: number;
  /** `frame` has returned it: it is being read, or was when a fight began. */
  seen: boolean;
}

/** One box at a time. In a fight it is away and its time stands still. */
export class DeedBox {
  private queue: Waiting[] = [];
  private calm = CALM_MS;
  private level: number | undefined;
  /** Milliseconds since a box was last seen. */
  private gone = Infinity;

  /**
   * Of one kind only the latest waits, but each step of the King's Staff has its own story. False
   * if it cannot be seen at once: then the short line has to tell of it meanwhile.
   */
  add(kind: string, deed: Deed, scene: DeedScene): boolean {
    this.enter(scene);
    this.queue = this.queue.filter((d) => d.seen || kind === "step" || d.kind !== kind);
    const first = this.queue.length === 0;
    this.queue.push({ kind, deed, left: deedMs(deed), waited: 0, seen: false });
    return first && !scene.covered && !scene.busy && this.calm >= CALM_MS;
  }

  /**
   * Once per drawn frame, with all the time since the last one: what is to be seen now. Without a
   * scene there is no floor, and nothing is kept for the next.
   */
  frame(scene: DeedScene | undefined, ms: number): Deed | undefined {
    this.gone += ms;
    if (!scene) this.clear();
    else this.enter(scene);
    if (!scene || scene.covered) return undefined;
    const passed = Math.min(ms, MAX_FRAME_MS);
    this.calm = scene.busy ? 0 : this.calm + passed;
    const hidden = this.calm < CALM_MS;
    this.queue.forEach((d, i) => {
      if (hidden || i > 0) d.waited += passed;
      else d.left -= passed;
    });
    this.queue = this.queue.filter((d) => d.left > 0 && d.waited < LATE_MS);
    const [first] = this.queue;
    if (hidden || !first) return undefined;
    first.seen = true;
    this.gone = 0;
    return first.deed;
  }

  /** The reader is done with it, also if it has just gone. False: that was not meant for a box. */
  close(): boolean {
    if (this.gone >= X_MS) return false;
    if (this.queue[0]?.seen) this.queue.shift();
    return true;
  }

  clear(): void {
    this.queue = [];
  }

  /** Away with what is no longer true. */
  private enter({ level, beaten }: DeedScene): void {
    if (level !== this.level) this.clear();
    this.level = level;
    this.queue = this.queue.filter(
      ({ deed: { favour } }) => favour === undefined || !favourLate(favour, beaten),
    );
  }
}
