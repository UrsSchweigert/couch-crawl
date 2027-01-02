/**
 * The guided first minute: one thing to do at a time, ticked by the own input, and the tips that
 * come when they are needed. No DOM, so it is tested in Node. What a skill does is not judged:
 * several do nothing without somebody to do it to. The fourth ability and the ultimate are only
 * named at the end: five in a row would be too much for the first minute.
 */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { TICK_RATE, type Point } from "@couch-crawl/sim";
import { say } from "./keymap";
import { STAIRS_NEAR } from "./stairs";
import {
  GOOD,
  HOLD_TO,
  RIGHT_CLICK,
  SKILL_TEXT,
  STEP_TEXT,
  STEP_TOUCH,
  TIP_TEXT,
  type TipKey,
} from "./storyText";
import { useOf } from "./thumbs";

const SKILLS = ["skill1", "skill2", "skill3"] as const;
export type Step =
  "walk" | "attack" | (typeof SKILLS)[number] | "dodge" | "stairs" | "friends" | "done";

const BY_BUTTON: readonly (readonly [Step, number])[] = [
  ["attack", Button.Attack],
  ["skill1", Button.Skill1],
  ["skill2", Button.Skill2],
  ["skill3", Button.Skill3],
  ["dodge", Button.Dodge],
];
/** These are over after a time. */
const LASTS: Partial<Record<Step, number>> = { friends: 8 * TICK_RATE, done: 8 * TICK_RATE };
const GOOD_TICKS = TICK_RATE;
/** World units in all until one knows how to walk. */
const WALKED = 150;
/** Further than this in one tick the hero was put there. */
const JUMP = 40;
export const TIP_TICKS = 6 * TICK_RATE;

export interface PracticeTick {
  buttons: number;
  at: Point;
  heroClass: HeroClassValue;
  level: number;
  /** The way down. */
  stairs: Point | undefined;
  /** Whether the card can be seen: otherwise no time runs. */
  visible: boolean;
}

export interface Card {
  text: string;
  small?: string;
  kind: "step" | "good" | "tip";
  /** For thumbs: what is asked for, whose control glows meanwhile. */
  wants?: Step;
}

/** Played with the thumbs, alone, and from the first floor on. */
export interface ForThumbs {
  /** The stick is under the right thumb, the buttons under the left one. */
  left: () => boolean;
  healers: number;
}

export class Practice {
  private on: boolean;
  private readonly ticked = new Set<Step>();
  private travelled = 0;
  private last: Point | undefined;
  private stepTicks = 0;
  /** The step they were counted for. */
  private counted: Step | undefined;
  private good = 0;
  private heroClass: HeroClassValue = HeroClass.Warrior;
  private below = false;

  constructor(
    done: boolean,
    /** Remembers whether it is done. */
    private readonly remember: (done: boolean) => void,
    private readonly thumbs?: ForThumbs,
  ) {
    this.on = !done;
  }

  get running(): boolean {
    return this.on;
  }

  /** What is asked for now; undefined when there is nothing left. */
  get step(): Step | undefined {
    if (!this.on) return undefined;
    const last = this.below || this.thumbs ? "friends" : "stairs";
    const steps: Step[] = ["walk", "attack", ...SKILLS, "dodge", last, "done"];
    // Nobody is there to be told of.
    if (this.thumbs?.healers === 0) steps.splice(steps.indexOf(last), 1);
    // Whoever has found the stairs may go down them in peace.
    const together = this.ticked.has("stairs") || this.ticked.has("friends");
    return steps.find((step) => !this.ticked.has(step) && !(step === last && together));
  }

  get card(): Card | undefined {
    const { step } = this;
    if (!step) return undefined;
    if (this.good > 0) return { text: GOOD, kind: "good" };
    const skill = SKILLS.indexOf(step as (typeof SKILLS)[number]);
    const { thumbs } = this;
    const wants = thumbs ? { wants: step } : {};
    if (skill < 0 && thumbs) {
      const hand = thumbs.left() ? "right" : "left";
      const text = STEP_TOUCH[step as keyof typeof STEP_TOUCH].replaceAll("{hand}", hand);
      return { text, kind: "step", ...wants };
    }
    if (skill < 0) {
      return { text: say(STEP_TEXT[step as keyof typeof STEP_TEXT]), kind: "step" };
    }
    const text = say(SKILL_TEXT[this.heroClass][skill]!);
    const small = thumbs ? this.holding(skill, thumbs.healers) : skill === 0 && RIGHT_CLICK;
    return { text, kind: "step", ...(small ? { small } : {}), ...wants };
  }

  /** What a finger that stays on it can do, with the first skill of each kind. */
  private holding(skill: number, healers: number): string | undefined {
    const kinds = SKILLS.map((_, i) => useOf(this.heroClass, i, healers));
    return kinds.indexOf(kinds[skill]!) === skill ? HOLD_TO[kinds[skill]!] : undefined;
  }

  /** Once per simulation tick in which the hero can act. */
  tick({ buttons, at, heroClass, level, stairs, visible }: PracticeTick): void {
    if (!this.on) return;
    if (heroClass !== this.heroClass) {
      this.heroClass = heroClass;
      for (const skill of SKILLS) this.ticked.delete(skill);
      this.good = 0;
    }
    this.below = level > 0;
    if (this.good > 0) this.good--;
    const before = this.step;

    const moved = this.last ? Math.hypot(at.x - this.last.x, at.y - this.last.y) : 0;
    this.last = { x: at.x, y: at.y };
    if (moved < JUMP) this.travelled += moved;
    if (this.travelled >= WALKED) this.ticked.add("walk");
    for (const [step, button] of BY_BUTTON) if (buttons & button) this.ticked.add(step);
    if (!this.below && stairs && Math.hypot(at.x - stairs.x, at.y - stairs.y) <= STAIRS_NEAR)
      this.ticked.add("stairs");

    if (before !== this.counted) this.stepTicks = 0;
    this.counted = before;
    const lasts = before && LASTS[before];
    if (lasts && visible && ++this.stepTicks >= lasts) this.tickOff(before);
    if (this.step === before) return;
    if (SKILLS.some((skill) => skill === before)) this.good = GOOD_TICKS;
    if (!this.step) this.finish();
  }

  /** On to the next step without doing this one. */
  next(): void {
    const { step } = this;
    // Nothing is asked for while it says "Good."
    if (!step || this.good > 0) return;
    this.tickOff(step);
    if (!this.step) this.finish();
  }

  /** Done, or no wish to do it. */
  finish(): void {
    this.on = false;
    this.good = 0;
    this.remember(true);
  }

  /** From the start. */
  again(): void {
    this.on = true;
    this.ticked.clear();
    this.travelled = this.stepTicks = this.good = 0;
    this.last = this.counted = undefined;
    this.remember(false);
  }

  private tickOff(step: Step): void {
    this.ticked.add(step);
  }
}

/** One line at the moment it helps, each once in this browser. */
export class Tips {
  private readonly seen: Set<string>;
  private current: { key: TipKey; left: number } | undefined;

  constructor(
    seen: string,
    private readonly remember: (seen: string) => void,
  ) {
    this.seen = new Set(seen.split(",").filter(Boolean));
  }

  get card(): Card | undefined {
    return this.current && { text: say(TIP_TEXT[this.current.key]), kind: "tip" };
  }

  /** Once per tick while the card can be seen: which of them would help now. */
  tick(due: Readonly<Record<TipKey, () => boolean>>): void {
    if (this.current) {
      if (--this.current.left <= 0) this.close();
      return;
    }
    const key = (Object.keys(TIP_TEXT) as TipKey[]).find((k) => !this.seen.has(k) && due[k]());
    if (!key) return;
    this.current = { key, left: TIP_TICKS };
    this.seen.add(key);
    this.remember([...this.seen].join(","));
  }

  close(): void {
    this.current = undefined;
  }
}

/** Half of what is seen around the hero, less what the panels cover, in layout pixels. */
const SEEN = { x: 560, y: 220 };
/** From the hero to an arrow that points off the screen. */
const AROUND = 90;
/** Above the thing it points at. */
const ABOVE = 70;

/** Where the arrow is and which way it points; both places are on the drawn screen. */
export function pointer(hero: Point, target: Point): Point & { angle: number } {
  const [dx, dy] = [target.x - hero.x, target.y - hero.y];
  if (Math.abs(dx) <= SEEN.x && Math.abs(dy) <= SEEN.y)
    return { x: target.x, y: target.y - ABOVE, angle: Math.PI / 2 };
  const angle = Math.atan2(dy, dx);
  // From the middle of the figure, not from its feet.
  return {
    x: hero.x + Math.cos(angle) * AROUND,
    y: hero.y - 45 + Math.sin(angle) * AROUND,
    angle,
  };
}
