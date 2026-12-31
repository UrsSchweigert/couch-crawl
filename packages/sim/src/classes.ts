/**
 * The three classes as data: health, recovery, resource, basic attack and skills. The rules are in
 * docs/specs/warrior.md, cleric.md and ranger.md; what the actions do is in abilities.ts.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";

/** What a hero is doing, as the snapshot carries it: 15 is the highest that fits. */
export const Action = {
  None: 0,
  Swing: 1,
  BigSweep: 2,
  BackOff: 3,
  Taunt: 4,
  Dodge: 5,
  Bolt: 6,
  Mend: 7,
  HealingCircle: 8,
  Flash: 9,
  Shot: 10,
  Volley: 11,
  Snare: 12,
  Stealth: 13,
} as const;
export type ActionValue = (typeof Action)[keyof typeof Action];

export interface Attack {
  action: ActionValue;
  range: number;
  /** Cosine of half the arc it reaches; -1 is all around. */
  cos: number;
  damage: number;
  cooldown: number;
}
export interface Skill extends Attack {
  cost: number;
}

export interface ClassKit {
  maxHealth: number;
  /** Percent of `HERO_SPEED`. */
  speed: number;
  /** Ticks for 1 health with no enemy near, and in a fight; 0: none. Only the Cleric has any. */
  restTicks: number;
  fightTicks: number;
  /** Ticks for 1 of the class resource, of which everybody has up to `RESOURCE_MAX`. */
  resourceTicks: number;
  attack: Attack;
  /** The basic attack flies; its range is how far. */
  ranged: boolean;
  /** Keys 1 to 3. */
  skills: readonly [Skill, Skill, Skill];
}

export const RESOURCE_MAX = 100;

/** The Warrior's basic attack and skills. */
export const SWING = {
  action: Action.Swing,
  range: 56,
  cos: 0.5,
  damage: 12,
  cooldown: 30,
} as const satisfies Attack;
export const SKILLS = [
  { action: Action.BigSweep, range: 80, cos: -1, damage: 30, cost: 35, cooldown: 240 },
  { action: Action.BackOff, range: 96, cos: 0, damage: 10, cost: 25, cooldown: 360 },
  { action: Action.Taunt, range: 140, cos: -1, damage: 0, cost: 30, cooldown: 600 },
] as const satisfies readonly Skill[];
export const GRIT_PER_SWING = 8;
/** How long a taunted enemy goes for the taunter, whoever else is nearer. */
export const TAUNT_TICKS = 240;

/** What Mend gives at once, and what it goes on giving over `MEND_TICKS`, a part every `MEND_EVERY`. */
export const MEND_HEAL = 35;
export const MEND_AFTER = 30;
export const MEND_TICKS = 360;
export const MEND_EVERY = 60;
/** The Cleric's shield: Mana takes this percent of every hit, but leaves enough for one Mend. */
export const SHIELD_PERCENT = 30;
export const SHIELD_KEEPS = 20;
export const CIRCLE_RADIUS = 130;
export const CIRCLE_TICKS = 300;
/** The circle heals this much each time. */
export const CIRCLE_HEAL = 6;
export const CIRCLE_EVERY = 24;

/** Arrows in a Volley, and the angle between two that fly without a fiend to go for. */
export const VOLLEY_ARROWS = 5;
export const VOLLEY_SPREAD = 0.16;
/** So many of them go for one fiend at most, once every fiend in front has one; and how they part. */
export const VOLLEY_ON_ONE = 3;
export const VOLLEY_PAIR = 0.04;
export const SNARE_RADIUS = 80;
export const SNARE_TICKS = 240;
/** Speed of an enemy in the net. */
export const SNARE_SLOW = 0.25;
/** How long Stealth lasts, and the wait that starts when it ends. */
export const STEALTH_TICKS = 1800;
export const STEALTH_COOLDOWN = 7200;

export const CLASSES: Record<HeroClassValue, ClassKit> = {
  [HeroClass.Warrior]: {
    maxHealth: 180,
    speed: 100,
    restTicks: 0,
    fightTicks: 0,
    resourceTicks: 12,
    attack: SWING,
    ranged: false,
    skills: SKILLS,
  },
  [HeroClass.Cleric]: {
    maxHealth: 85,
    speed: 90,
    restTicks: 6,
    fightTicks: 15,
    resourceTicks: 6,
    attack: { action: Action.Bolt, range: 280, cos: 1, damage: 9, cooldown: 36 },
    ranged: true,
    skills: [
      { action: Action.Mend, range: 360, cos: -1, damage: 0, cost: SHIELD_KEEPS, cooldown: 60 },
      { action: Action.HealingCircle, range: 360, cos: -1, damage: 0, cost: 45, cooldown: 720 },
      { action: Action.Flash, range: 100, cos: -1, damage: 15, cost: 30, cooldown: 480 },
    ],
  },
  [HeroClass.Ranger]: {
    maxHealth: 100,
    speed: 110,
    restTicks: 0,
    fightTicks: 0,
    resourceTicks: 9,
    attack: { action: Action.Shot, range: 300, cos: 1, damage: 11, cooldown: 30 },
    ranged: true,
    skills: [
      { action: Action.Volley, range: 260, cos: 0.5, damage: 12, cost: 35, cooldown: 240 },
      { action: Action.Snare, range: 300, cos: 0.5, damage: 0, cost: 30, cooldown: 480 },
      // Its cooldown starts when it ends (`STEALTH_COOLDOWN`).
      { action: Action.Stealth, range: 0, cos: -1, damage: 0, cost: 0, cooldown: 0 },
    ],
  },
};

export const kitOf = (hero: { heroClass: HeroClassValue }): ClassKit => CLASSES[hero.heroClass];
