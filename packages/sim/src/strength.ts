/** What a hero's boons and gear add up to. Percentages of one kind are added, not multiplied. */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { Boon, type BoonValue } from "./boons";
import {
  BLIND_SIDE_PERCENT,
  BRACE_PERCENT,
  CIRCLE_RADIUS,
  CIRCLE_TICKS,
  GUARDIAN_PERCENT,
  INSPIRE_ARMOUR,
  INSPIRE_MIGHT,
  MARK_PERCENT,
  MARK_TICKS,
  MEND_AFTER,
  MEND_HEAL,
  ORB_BURST,
  SHIELD_KEEPS,
  SHIELD_PERCENT,
  SNARE_RADIUS,
  SNARE_TICKS,
  TAUNT_TICKS,
  TRIP_TICKS,
  VOLLEY_ARROWS,
  kitOf,
  type Skill,
} from "./classes";
import {
  hasKnack,
  KNACK_ARROWS,
  KNACK_BURST,
  KNACK_CIRCLE,
  KNACK_CIRCLE_TICKS,
  KNACK_CUTS,
  KNACK_REACH,
  Shrine,
} from "./shrines";
import { GEAR_PERCENT } from "./gear";
import { REVIVE_HEALTH, TICK_RATE } from "./constants";

export interface Build {
  heroClass: HeroClassValue;
  /** How many of each boon; none when left out. */
  boons?: readonly number[];
  /** Rarity by slot; none when left out. */
  gear?: readonly number[];
  /** Has had the merchant's soup, which lasts for the floor. */
  soup?: boolean;
  /** The shrine whose boon is running; 0 or left out: none. */
  shrine?: number;
  /** Left of the own Brace and of a Cleric's Inspire, and whether a Warrior stands guard close by. */
  braceTicks?: number;
  inspireTicks?: number;
  guarded?: boolean;
}

/** What fits in the snapshot's byte, with a little to spare. */
export const HEALTH_CAP = 252;
/** What the Hare, Ember and Tortoise shrines give. */
export const SHRINE_PERCENT = 20;
/** However much protects, a quarter of a hit goes through. */
const ARMOUR_CAP = 75;
/** Percent of health, and of damage and healing, from the merchant's soup. */
export const SOUP_PERCENT = 20;

const held = (hero: Build, boon: BoonValue): number => hero.boons?.[boon] ?? 0;

/** What a piece of gear gives, in percent; the numbers are in gear.ts. */
const worn = (hero: Build, slot: 0 | 1 | 2): number =>
  GEAR_PERCENT[slot][hero.gear?.[slot] ?? 0] ?? 0;

export function maxHealth(hero: Build): number {
  const percent =
    100 + 8 * held(hero, Boon.Hearty) + worn(hero, 1) + (hero.soup ? SOUP_PERCENT : 0);
  return Math.min(Math.round((kitOf(hero).maxHealth * percent) / 100), HEALTH_CAP);
}

/** Percent of the damage and healing of the class. */
export const might = (hero: Build): number =>
  100 +
  8 * held(hero, Boon.Sharp) +
  5 * held(hero, Boon.WideSwing) +
  worn(hero, 0) +
  (hero.soup ? SOUP_PERCENT : 0) +
  (hero.shrine === Shrine.Ember ? SHRINE_PERCENT : 0) +
  (hero.inspireTicks ? INSPIRE_MIGHT : 0);

/** `more`: further percent, which are added to the others. */
export const mighty = (hero: Build, amount: number, more = 0): number =>
  Math.round((amount * (might(hero) + more)) / 100);

/** Percent more that a Rogue deals to whoever is after another hero. */
export const blindSide = (
  hero: Build & { slot: number },
  target: { targetSlot: number },
): number =>
  hero.heroClass === HeroClass.Rogue && target.targetSlot >= 0 && target.targetSlot !== hero.slot
    ? BLIND_SIDE_PERCENT + 6 * held(hero, Boon.SoftSpot)
    : 0;

/** A skill's cooldown as this hero has it. */
export const cooldownOf = (hero: Build, ticks: number): number =>
  Math.round((ticks * (100 - worn(hero, 2))) / 100);

/** Percent of `HERO_SPEED`, whole so that server and client step alike. */
export const heroSpeed = (hero: Build): number =>
  Math.round(
    (kitOf(hero).speed *
      (100 + 5 * held(hero, Boon.Fleet) + (hero.shrine === Shrine.Hare ? SHRINE_PERCENT : 0))) /
      100,
  );

/** Percent of damage that is kept off; `shouting`: while the own Taunt lasts. */
export const armour = (hero: Build, shouting: boolean): number =>
  Math.min(
    6 * held(hero, Boon.ThickSkin) +
      (shouting ? 15 * held(hero, Boon.IronShout) : 0) +
      (hero.shrine === Shrine.Tortoise ? SHRINE_PERCENT : 0) +
      (hero.braceTicks ? BRACE_PERCENT : 0) +
      (hero.inspireTicks ? INSPIRE_ARMOUR : 0) +
      (hero.guarded ? GUARDIAN_PERCENT : 0),
    ARMOUR_CAP,
  );

/** How much one helper adds to a revive in a tick, and what a hero helped up starts with. */
export const helpingSpeed = (hero: Build): number => 1 + 0.25 * held(hero, Boon.HelpingHands);
export const revivedHealth = (helper: Build): number =>
  REVIVE_HEALTH + 15 * held(helper, Boon.HelpingHands);

export const swingReach = (hero: Build): number =>
  kitOf(hero).attack.range +
  10 * held(hero, Boon.WideSwing) +
  (hasKnack(hero, "warrior") ? KNACK_REACH : 0);
/** How far round the basic attack goes: -1 is all round. */
export const swingArc = (hero: Build): number =>
  hasKnack(hero, "warrior") ? -1 : kitOf(hero).attack.cos;
export const tauntTicks = (hero: Build): number =>
  TAUNT_TICKS + TICK_RATE * held(hero, Boon.IronShout);
export const mendHeal = (hero: Build): number =>
  mighty(hero, MEND_HEAL + 12 * held(hero, Boon.WarmLight));
/** What a Mend goes on giving after that, in all. */
export const mendAfter = (hero: Build): number => mighty(hero, MEND_AFTER);
/** How much of a hit the Cleric's Mana takes, in whole points; nobody else has such a shield. */
export const shielded = (hero: Build & { resource: number }, amount: number): number =>
  hero.heroClass === HeroClass.Cleric
    ? Math.min(
        Math.floor((amount * SHIELD_PERCENT) / 100),
        Math.max(hero.resource - SHIELD_KEEPS, 0),
      )
    : 0;
export const boltDamage = (hero: Build, damage: number): number =>
  mighty(hero, damage + 3 * held(hero, Boon.BrightBolt));
export const orbDamage = (hero: Build, damage: number): number =>
  mighty(hero, damage + 3 * held(hero, Boon.HeavyOrb));
export const orbBurst = (hero: Build): number =>
  ORB_BURST * (hasKnack(hero, "battlemage") ? KNACK_BURST : 1);
/** Of Pillar and Moonrise. */
export const moonRadius = (hero: Build, radius: number): number =>
  radius + 10 * held(hero, Boon.WideMoon);
export const markOf = (hero: Build): { percent: number; ticks: number } => ({
  percent: MARK_PERCENT + 3 * held(hero, Boon.LongMark),
  ticks: MARK_TICKS + TICK_RATE * held(hero, Boon.LongMark),
});
/** How many a basic attack hits at most. */
export const cutsMost = (hero: Build): number =>
  hasKnack(hero, "rogue") ? KNACK_CUTS : (kitOf(hero).most ?? Infinity);
export const tripTicks = (hero: Build): number => TRIP_TICKS + 20 * held(hero, Boon.LongStumble);
/** A skill as this hero has it: how far it goes and what it does. */
export const skillOf = (hero: Build, index: number): Skill => {
  const skill = kitOf(hero).skills[index]!;
  if (hero.heroClass !== HeroClass.Rogue || index > 1) return skill;
  const [lunge, stumble] = [held(hero, Boon.LongLunge), held(hero, Boon.LongStumble)];
  return index === 0
    ? { ...skill, range: skill.range + 20 * lunge, damage: skill.damage + 6 * lunge }
    : { ...skill, range: skill.range + 10 * stumble };
};
export const volleyArrows = (hero: Build): number =>
  VOLLEY_ARROWS + 2 * held(hero, Boon.FullQuiver) + (hasKnack(hero, "ranger") ? KNACK_ARROWS : 0);
/** Every so many arrows one deals double; 0: none does. */
export const keenEvery = (hero: Build): number => {
  const keen = held(hero, Boon.KeenArrows);
  return keen > 0 ? 5 - keen : 0;
};

export const circleSize = (hero: Build): { radius: number; ticks: number } => ({
  radius:
    CIRCLE_RADIUS +
    20 * held(hero, Boon.BroadCircle) +
    (hasKnack(hero, "cleric") ? KNACK_CIRCLE : 0),
  ticks:
    CIRCLE_TICKS +
    TICK_RATE * held(hero, Boon.BroadCircle) +
    (hasKnack(hero, "cleric") ? KNACK_CIRCLE_TICKS : 0),
});
export const netSize = (hero: Build): { radius: number; ticks: number } => ({
  radius: SNARE_RADIUS + 15 * held(hero, Boon.StrongNet),
  ticks: SNARE_TICKS + TICK_RATE * held(hero, Boon.StrongNet),
});
