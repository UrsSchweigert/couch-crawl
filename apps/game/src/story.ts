/**
 * Which line of the story is due, from what the game shows anyway. No DOM, so it is tested in
 * Node. The lines of camps and of the end screen are not captions: campView.ts and summary.ts.
 */
import { EnemyState, EnemyType } from "@couch-crawl/sim";
import { storyLine, type Line, type StoryKey } from "./storyText";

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
  /** The intro has told how it began (prologueText.ts). */
  told?: boolean;
  /** The own hero stands by the floorkeeper, whose panel is where captions are: only a boss's come. */
  atKeeper: boolean;
  enemies: readonly { type: number; state: number }[];
  exitOpen: boolean;
  /** The party has done the boss of this floor its favour. */
  favoured: boolean;
  /** A line about the quests is being said. */
  news: boolean;
  /** Fiends are at the own hero. Only asked while the caption of a place is due. */
  attacked: () => boolean;
}

/** The first floor of each place, and what it was. */
const PLACES: Partial<Record<number, StoryKey>> = {
  1: "placeCrypt",
  4: "placeMoss",
  7: "placeIce",
  11: "placeFoundry",
};

/** How it began, in short: for who has skipped the intro, or joins further down. */
const OPENING: readonly StoryKey[] = ["yard1", "yard2", "late"];

const isPlace = (key?: StoryKey): boolean =>
  key !== undefined && Object.values(PLACES).includes(key);

/** Fiends this near are on the screen or about to be. */
const NEAR = 400;
/** So long without fiends before the caption of a place comes, or comes back. */
export const CALM_MS = 1500;

export function underAttack(
  own: { x: number; y: number },
  enemies: readonly { x: number; y: number; state: number }[],
): boolean {
  return enemies.some(
    ({ x, y, state }) =>
      state !== EnemyState.Asleep &&
      state !== EnemyState.Dying &&
      Math.hypot(x - own.x, y - own.y) < NEAR,
  );
}

/** By floor: figures of the last floor may still be drawn for a moment on this one. */
const BOSSES: Partial<
  Record<
    number,
    { type: number; wakes: StoryKey; falls?: StoryKey } & {
      /** With its favour done; `calm` in place of `falls`. */
      favoured: StoryKey;
      calm?: StoryKey;
    }
  >
> = {
  3: { type: EnemyType.Clapper, wakes: "clapper", favoured: "clapperSock", falls: "clapperDown" },
  6: { type: EnemyType.Morel, wakes: "morel", favoured: "morelSoup", falls: "morelDown" },
  9: {
    ...{ type: EnemyType.Hog, wakes: "hog", favoured: "hogRibbon" },
    ...{ falls: "hogDown", calm: "hogRibbonDown" },
  },
  10: { type: EnemyType.King, wakes: "king", favoured: "kingCard" },
};

/** They are about what has just happened, and would be lost when the party goes down. */
const BOSS_LINES: ReadonlySet<StoryKey | undefined> = new Set(
  Object.values(BOSSES).flatMap((b) => (b ? [b.wakes, b.favoured, b.falls, b.calm] : [])),
);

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
  /** The first run to come has been played before. */
  private goesOn = false;
  private readonly shown = new Set<StoryKey>();
  private current: { key: StoryKey; left: number } | undefined;
  /** The boss of this floor, once seen asleep: whoever comes later has missed its entrance. */
  private asleep = false;
  /** The boss of this floor, once seen at all. */
  private met = false;
  private exitWasOpen = false;
  /** The caption of this place, until there is a quiet moment for it. */
  private place: StoryKey | undefined;
  /** For so long no fiend has been near. */
  private calm = CALM_MS;

  /** `kept`: what `keep` was last given in this tab, so that a reload tells no place again. */
  constructor(
    private kept = "",
    private readonly keep: (kept: string) => void = () => {},
  ) {}

  /** The player takes up a saved run: nobody has to be told how it began. */
  resume(): void {
    this.goesOn = true;
  }

  /** Once per drawn frame, with the time since the last one: the caption to be seen now. */
  frame(state: StoryState, ms: number): Line | undefined {
    if (state.run !== this.run) this.begin(state);
    if (state.lobby) this.waited = true;
    if (state.told) this.leaveOut(OPENING);
    if (state.level !== this.level) this.enter(state);
    const fight = this.fighting(state, ms);
    const hidden = (): boolean =>
      state.covered ||
      (fight && isPlace(this.current?.key)) ||
      (state.atKeeper && !BOSS_LINES.has(this.current?.key));
    if (this.current && !hidden()) {
      this.current.left -= Math.min(ms, MAX_FRAME_MS);
      if (this.current.left <= 0) this.close();
    }
    this.watchBoss(state);
    const { level, practising } = state;
    // Only when nothing else is said; and further down it would no longer be true.
    if (!practising && !this.current && level <= 1 && this.shown.has("yard1")) this.say("yard2");
    const yard = level === 1 && this.shown.has("yard1") && !this.shown.has("yard2");
    const free = !state.covered && !state.atKeeper;
    if (this.place && !this.current && free && !fight && !yard && !state.news) {
      this.say(this.place);
      this.place = undefined;
    }
    return this.current && !hidden() ? storyLine(this.current.key) : undefined;
  }

  /** The reader is done with it. */
  close(): void {
    this.current = undefined;
  }

  private leaveOut(keys: readonly StoryKey[]): void {
    for (const key of keys) this.shown.add(key);
    if (this.current && keys.includes(this.current.key)) this.close();
  }

  /** Only for the caption of a place, which makes way; the others are about what is going on. */
  private fighting({ covered, attacked }: StoryState, ms: number): boolean {
    if (covered || !(this.place || isPlace(this.current?.key))) return false;
    this.calm = attacked() ? 0 : this.calm + Math.min(ms, MAX_FRAME_MS);
    return this.calm < CALM_MS;
  }

  private begin({ run, level }: StoryState): void {
    const again = this.waited;
    this.run = run;
    this.waited = false;
    if (again) return;
    this.shown.clear();
    this.level = level;
    this.arrive();
    if (!this.goesOn) this.say(level === 0 ? "yard1" : "late");
    this.goesOn = false;
  }

  private enter({ run, level }: StoryState): void {
    const place = PLACES[level];
    const down = level > (this.level ?? level);
    this.level = level;
    this.arrive();
    this.close();
    if (!place || !down || this.told(run).includes(place)) return;
    this.place = place;
    // From now on: whoever leaves before it could be said does not get it later.
    this.kept = [run, ...this.told(run), place].join(" ");
    this.keep(this.kept);
  }

  /** The places of this run whose caption has been due. */
  private told(run: number): string[] {
    const [of, ...places] = this.kept.split(" ");
    return of === String(run) ? places : [];
  }

  private arrive(): void {
    this.place = undefined;
    this.calm = CALM_MS;
    this.asleep = this.met = false;
    this.exitWasOpen = false;
  }

  private watchBoss({ level, enemies, exitOpen, favoured }: StoryState): void {
    const boss = BOSSES[level];
    const there = boss && enemies.find(({ type }) => type === boss.type);
    if (there) {
      this.met = true;
      if (there.state === EnemyState.Asleep) this.asleep = true;
      else if (this.asleep && there.state !== EnemyState.Dying) {
        // Once only, also when the favour is done in the middle of the fight.
        this.asleep = false;
        this.say(favoured ? boss.favoured : boss.wakes);
      }
    }
    if (exitOpen && !this.exitWasOpen && this.met && boss?.falls) {
      this.say((favoured ? boss.calm : undefined) ?? boss.falls);
    }
    this.exitWasOpen = exitOpen;
  }

  private say(key: StoryKey): void {
    if (this.shown.has(key)) return;
    this.shown.add(key);
    this.current = { key, left: captionMs(storyLine(key).text) };
  }
}
