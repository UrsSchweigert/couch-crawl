/**
 * Gear: three slots with one number each, so better is never a question. What is better is put on
 * at once, anything else turns into gold. A drop belongs to one hero. Design: docs/specs/run.md.
 */
import { PICKUP_RANGE } from "./constants";
import { FINAL_FLOOR, FOUNDRY, placeOf } from "./run";
import { maxHealth } from "./strength";
import { DropKind, type Drop } from "./loot";
import type { Rng } from "./rng";
import type { Point } from "./room";
import type { Hero, World } from "./world";

export const GearSlot = { Weapon: 0, Armour: 1, Charm: 2 } as const;
/** By slot, then by rarity from none to legendary. The meaning of each is in strength.ts. */
export const GEAR_PERCENT = [
  [0, 5, 10, 16, 24, 35],
  [0, 3, 6, 9, 12, 16],
  [0, 4, 8, 12, 16, 20],
] as const;
/** Legendary. */
export const MOST_RARITY = 5;
/** The slot of the weakest piece, on a tie the first. */
export const lowestSlot = (gear: readonly number[]): number => gear.indexOf(Math.min(...gear));
/** Common to legendary are 1 to 5; percent by place. */
const ODDS = [
  [60, 30, 10, 0, 0],
  [20, 40, 30, 10, 0],
  [0, 25, 40, 25, 10],
  [0, 0, 30, 40, 30],
] as const;
/** How many looks weapons and armour have. */
export const GEAR_LOOKS = 3;
/** The look of a rarity: plain (none, common), fine (fine, rare) or grand (epic, legendary). */
export const lookOf = (rarity: number): number => (rarity >= 4 ? 2 : rarity >= 2 ? 1 : 0);
/** How a hero's weapon and armour look; nobody sees a charm. */
export const looksOf = ({ gear }: { gear: readonly number[] }): [number, number] => [
  lookOf(gear[GearSlot.Weapon] ?? 0),
  lookOf(gear[GearSlot.Armour] ?? 0),
];
/** The look of the weapon that light or an arrow comes from; plain when its hero has left. */
export const weaponLook = (world: World, { owner }: { owner: number }): number => {
  const hero = world.heroes[owner];
  return hero ? looksOf(hero)[0] : 0;
};
/** What a piece no better than one's own is worth. */
export const GEAR_GOLD = 10;
/** Gear is taken from further off than the rest, and flies to its owner after this time. */
export const GEAR_RANGE = 40;
export const GEAR_TICKS = 480;
/** Heroes this near get their share of an elite. */
export const SHARE_RANGE = 480;

export const noGear = (): number[] => [0, 0, 0];

export function rollRarity(place: number, rng: Rng, least = 1): number {
  let roll = rng.int(1, 100);
  const odds = ODDS[place]!;
  let rarity = 1;
  while (roll > odds[rarity - 1]!) roll -= odds[rarity++ - 1]!;
  return Math.max(rarity, least);
}

/** What a hero will have once everything that lies there for them is theirs. */
export function gearToCome(world: World, hero: Hero): number[] {
  const gear = [...hero.gear];
  for (const { owner, slot, rarity } of world.drops) {
    if (owner === hero.slot) gear[slot!] = Math.max(gear[slot!]!, rarity!);
  }
  return gear;
}

/** A piece for the slot in which the hero has the weakest. */
export function leaveGear(world: World, owner: Hero, at: Point, least = 1): void {
  world.drops.push({
    x: at.x,
    y: at.y,
    kind: DropKind.Gear,
    owner: owner.slot,
    slot: lowestSlot(gearToCome(world, owner)),
    rarity: rollRarity(placeOf(world.room.level), world.rng, least),
    ticks: GEAR_TICKS,
  });
}

/** One piece for everybody near, downed heroes included. */
export function shareGear(world: World, at: Point, least = 1): void {
  for (const hero of world.heroes) {
    if (hero && Math.hypot(hero.x - at.x, hero.y - at.y) <= SHARE_RANGE) {
      leaveGear(world, hero, at, least);
    }
  }
}

/** What armour adds to the maximum is there at once. */
export function takeGear(world: World, hero: Hero, slot: number, rarity: number): void {
  if (rarity <= hero.gear[slot]!) {
    world.gold += GEAR_GOLD;
    return;
  }
  const before = maxHealth(hero);
  hero.gear[slot] = rarity;
  if (hero.health > 0) hero.health += maxHealth(hero) - before;
}

/** True when the drop is gone: taken, or nobody's any more. */
export function stepGear(world: World, drop: Drop, leaving = false): boolean {
  const owner = world.heroes[drop.owner!];
  if (!owner) return true;
  drop.ticks!--;
  const near =
    owner.health > 0 &&
    Math.hypot(owner.x - drop.x, owner.y - drop.y) <= Math.max(GEAR_RANGE, PICKUP_RANGE);
  if (!near && drop.ticks! > 0 && !leaving) return false;
  takeGear(world, owner, drop.slot!, drop.rarity!);
  return true;
}

/** For a hero who starts further down: a piece in every slot, as the floor has them. */
export function outfit(world: World, hero: Hero): void {
  if (world.deepest < 2 || hero.gear.some((rarity) => rarity > 0)) return;
  // The Casting Hall lies below the Foundry, whatever its stone.
  const place = world.deepest > FINAL_FLOOR ? FOUNDRY : placeOf(world.deepest);
  for (let slot = 0; slot < 3; slot++) {
    takeGear(world, hero, slot, rollRarity(place, world.rng));
  }
}
