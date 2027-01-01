/**
 * The classes as data: health, recovery, resource, basic attack, skills and the ultimate. The rules are
 * in docs/specs/warrior.md, cleric.md, ranger.md and new-classes.md; what the actions do is in
 * abilities.ts.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";

/** What a hero is doing, as the snapshot carries it: 31 is the highest that fits. */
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
  Brace: 14,
  Inspire: 15,
  FireArrow: 16,
  Guardian: 17,
  NewDawn: 18,
  ArrowRain: 19,
  Orb: 20,
  Pillar: 21,
  Tide: 22,
  Beam: 23,
  Mark: 24,
  Moonrise: 25,
  TwinCut: 26,
  Lunge: 27,
  Trip: 28,
  Soot: 29,
  QuickHands: 30,
  Everywhere: 31,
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
  /** How many the basic attack hits at most, the nearest first; left out: everybody in its arc. */
  most?: number;
  /**
   * The third skill makes unseen: for how long, and the wait that starts when it ends. `ambush`: for so
   * long after that the next blow deals double.
   */
  stealth?: { ticks: number; cooldown: number; ambush?: number };
  /** Keys 1 to 5; the last is the ultimate, which costs nothing but its long wait. */
  skills: readonly [Skill, Skill, Skill, Skill, Skill];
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
  { action: Action.Brace, range: 0, cos: -1, damage: 0, cost: 30, cooldown: 1200 },
  { action: Action.Guardian, range: 160, cos: -1, damage: 0, cost: 0, cooldown: 5400 },
] as const satisfies readonly Skill[];
export const GRIT_PER_SWING = 8;
/** How long a taunted enemy goes for the taunter, whoever else is nearer. */
export const TAUNT_TICKS = 240;

/** The fourth abilities. Brace: percent of damage kept off, and for how long. */
export const BRACE_PERCENT = 40;
export const BRACE_TICKS = 360;
/** Inspire, for every friend in reach, the Cleric included: percent more damage and healing, less harm. */
export const INSPIRE_MIGHT = 25;
export const INSPIRE_ARMOUR = 15;
export const INSPIRE_TICKS = 480;
/** The burning arrow: its damage goes on once a second, the hit itself being the first. */
export const BURN_TICKS = 360;
export const BURN_EVERY = 60;

/** The ultimates. Guardian: percent of damage kept off everybody in reach, and for how long. */
export const GUARDIAN_PERCENT = 50;
export const GUARDIAN_TICKS = 360;
/** New Dawn: percent of their health for the fallen, and what the others get. */
export const DAWN_PERCENT = 50;
export const DAWN_HEAL = 60;
/** It waits until somebody misses at least this share of their health, in percent, or has fallen. */
export const DAWN_MISSING_PERCENT = 25;
/** The rain of arrows: how wide, how long, and how often it does its damage. */
export const RAIN_RADIUS = 110;
export const RAIN_TICKS = 240;
export const RAIN_EVERY = 24;
export const RAIN_DAMAGE = 12;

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

/** The Battlemage's orb: how far around whom it hits it bursts, and the percent of its damage there. */
export const ORB_BURST = 40;
export const ORB_BURST_PERCENT = 50;
/** Pillar and Moonrise: how wide the moonlight is, and how long after the cast it strikes. */
export const PILLAR_RADIUS = 80;
export const PILLAR_TICKS = 30;
export const MOONRISE_RADIUS = 140;
export const MOONRISE_TICKS = 60;
/** How far to each side of the aim the Beam goes. */
export const BEAM_SIDE = 20;
/** Percent more damage that a marked fiend takes from everybody, and for how long. */
export const MARK_PERCENT = 15;
export const MARK_TICKS = 360;

/** Percent more that a Rogue deals to whoever is after somebody else. */
export const BLIND_SIDE_PERCENT = 20;
/** How long whoever she trips does nothing, and how long after that it cannot be tripped again. */
export const TRIP_TICKS = 90;
export const TRIP_PAUSE_TICKS = 240;
/** Quick Hands: for how long, and the ticks from one Twin Cut to the next meanwhile. */
export const QUICK_TICKS = 360;
export const QUICK_COOLDOWN = 18;
/** Everywhere at Once: how long, and how often she strikes. */
export const DANCE_TICKS = 96;
export const DANCE_EVERY = 12;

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
      { action: Action.Inspire, range: 140, cos: -1, damage: 0, cost: 35, cooldown: 1200 },
      { action: Action.NewDawn, range: 200, cos: -1, damage: 0, cost: 0, cooldown: 5400 },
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
    stealth: { ticks: STEALTH_TICKS, cooldown: STEALTH_COOLDOWN },
    skills: [
      { action: Action.Volley, range: 260, cos: 0.5, damage: 12, cost: 35, cooldown: 240 },
      { action: Action.Snare, range: 300, cos: 0.5, damage: 0, cost: 30, cooldown: 480 },
      // Its cooldown starts when it ends (`STEALTH_COOLDOWN`).
      { action: Action.Stealth, range: 0, cos: -1, damage: 0, cost: 0, cooldown: 0 },
      { action: Action.FireArrow, range: 300, cos: 1, damage: 8, cost: 30, cooldown: 600 },
      {
        action: Action.ArrowRain,
        range: 300,
        cos: 0.5,
        damage: RAIN_DAMAGE,
        cost: 0,
        cooldown: 5400,
      },
    ],
  },
  [HeroClass.Battlemage]: {
    maxHealth: 95,
    speed: 90,
    restTicks: 0,
    fightTicks: 0,
    resourceTicks: 9,
    attack: { action: Action.Orb, range: 320, cos: 1, damage: 12, cooldown: 42 },
    ranged: true,
    skills: [
      { action: Action.Pillar, range: 320, cos: 0.5, damage: 32, cost: 30, cooldown: 300 },
      { action: Action.Tide, range: 110, cos: -1, damage: 10, cost: 30, cooldown: 480 },
      { action: Action.Beam, range: 320, cos: 1, damage: 30, cost: 30, cooldown: 480 },
      { action: Action.Mark, range: 320, cos: 0.5, damage: 0, cost: 20, cooldown: 960 },
      { action: Action.Moonrise, range: 320, cos: 0.5, damage: 140, cost: 0, cooldown: 5400 },
    ],
  },
  [HeroClass.Rogue]: {
    maxHealth: 125,
    speed: 120,
    restTicks: 0,
    fightTicks: 0,
    resourceTicks: 5,
    attack: { action: Action.TwinCut, range: 50, cos: Math.SQRT1_2, damage: 17, cooldown: 30 },
    ranged: false,
    most: 2,
    stealth: { ticks: 240, cooldown: 1200, ambush: 60 },
    skills: [
      {
        ...{ action: Action.Lunge, range: 130, cos: Math.SQRT1_2 },
        ...{ damage: 30, cost: 20, cooldown: 240 },
      },
      { action: Action.Trip, range: 80, cos: 0.5, damage: 8, cost: 20, cooldown: 360 },
      // Its cooldown starts when it ends (`stealth`).
      { action: Action.Soot, range: 0, cos: -1, damage: 0, cost: 20, cooldown: 0 },
      { action: Action.QuickHands, range: 0, cos: -1, damage: 0, cost: 25, cooldown: 1200 },
      { action: Action.Everywhere, range: 180, cos: -1, damage: 25, cost: 0, cooldown: 5400 },
    ],
  },
};

export const kitOf = (hero: { heroClass: HeroClassValue }): ClassKit => CLASSES[hero.heroClass];
