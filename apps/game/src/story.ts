/**
 * Which line of the story is due, from what the game shows anyway. No DOM, so it is tested in
 * Node. The lines of camps and of the end screen are not captions: campView.ts and summary.ts.
 */
import { EnemyState, EnemyType } from "@couch-crawl/sim";
import { STORY, type Line, type StoryKey } from "./storyText";

export interface StoryState {
  /** The same on all floors of a run, another one for every run. */
  run: number;
  level: number;
  /** The run has not been started: the start brings a new one, but it is the same evening. */
  lobby: boolean;
  /** The guided first minute is still going on. */
  practising: boolean;
  /** Nothing can be read now, so no time runs: camp, end screen, help. */
  covered: boolean;
  enemies: readonly { type: number; state: number }[];
  exitOpen: boolean;
}

/** By floor: figures of the last floor may still be drawn for a moment on this one. */
const BOSSES: Partial<Record<number, { type: number; wakes: StoryKey; falls?: StoryKey }>> = {
  3: { type: EnemyType.Clapper, wakes: "clapper", falls: "clapperDown" },
  6: { type: EnemyType.Morel, wakes: "morel", falls: "morelDown" },
  9: { type: EnemyType.Hog, wakes: "hog", falls: "hogDown" },
  10: { type: EnemyType.King, wakes: "king" },
};

/**
 * No frame takes more than this from a caption. While pages load, or on a computer that draws a
 * frame a second, a caption would otherwise be gone before anybody could read or close it.
 */
export const MAX_FRAME_MS = 100;

export const captionMs = (text: string): number => Math.min(3000 + 50 * text.length, 10_000);

export class Story {
  private run: number | undefined;
  private level: number | undefined;
  /** This run was seen before its start. */
  private waited = false;
  private readonly shown = new Set<StoryKey>();
  private current: { key: StoryKey; left: number } | undefined;
  /** The boss of this floor, once seen asleep: whoever comes later has missed its entrance. */
  private asleep = false;
  /** The boss of this floor, once seen at all. */
  private met = false;
  private exitWasOpen = false;

  /** Once per drawn frame, with the time since the last one: the caption to be seen now. */
  frame(state: StoryState, ms: number): Line | undefined {
    if (state.run !== this.run) this.begin(state);
    if (state.lobby) this.waited = true;
    if (state.level !== this.level) this.enter(state);
    if (this.current && !state.covered) {
      this.current.left -= Math.min(ms, MAX_FRAME_MS);
      if (this.current.left <= 0) this.close();
    }
    this.watchBoss(state);
    const { level, practising } = state;
    // Only when nothing else is said; and further down it would no longer be true.
    if (!practising && !this.current && level <= 1 && this.shown.has("yard1")) this.say("yard2");
    return this.current && !state.covered ? STORY[this.current.key] : undefined;
  }

  /** The reader is done with it. */
  close(): void {
    this.current = undefined;
  }

  private begin({ run, level }: StoryState): void {
    const again = this.waited;
    this.run = run;
    this.waited = false;
    if (again) return;
    this.shown.clear();
    this.level = level;
    this.arrive();
    this.say(level === 0 ? "yard1" : "late");
  }

  private enter({ level }: StoryState): void {
    this.level = level;
    this.arrive();
    this.close();
  }

  private arrive(): void {
    this.asleep = this.met = false;
    this.exitWasOpen = false;
  }

  private watchBoss({ level, enemies, exitOpen }: StoryState): void {
    const boss = BOSSES[level];
    const there = boss && enemies.find(({ type }) => type === boss.type);
    if (there) {
      this.met = true;
      if (there.state === EnemyState.Asleep) this.asleep = true;
      else if (this.asleep && there.state !== EnemyState.Dying) this.say(boss.wakes);
    }
    if (exitOpen && !this.exitWasOpen && this.met && boss?.falls) this.say(boss.falls);
    this.exitWasOpen = exitOpen;
  }

  private say(key: StoryKey): void {
    if (this.shown.has(key)) return;
    this.shown.add(key);
    this.current = { key, left: captionMs(STORY[key].text) };
  }
}
