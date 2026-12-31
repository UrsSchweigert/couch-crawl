/**
 * What a secret and a boss give at once: everybody is healed, and there is a chest with the name of
 * the hero whose gear is weakest, or several in a large party. Only that hero opens it, and it makes
 * their weakest piece better. Design: docs/specs/loot.md.
 */
import { heal } from "./abilities";
import { HERO_RADIUS, TICK_RATE } from "./constants";
import { MOST_RARITY, gearToCome, lowestSlot } from "./gear";
import { collide, lineOfSight, type Point, type Room } from "./room";
import { maxHealth } from "./strength";
import type { Hero, World } from "./world";

export interface Chest extends Point {
  /** The slot of whose name is on it. */
  owner: number;
  /** So long it stays shut, for everybody to read the name. */
  wait: number;
  opened: boolean;
}

export const CHEST_REACH = 40;
export const CHEST_WAIT = TICK_RATE;
/** Between two chests, along a line that lies across the screen. */
const APART = 64;
/** For somebody who has nothing left to improve. */
export const CHEST_GOLD = 50;

/** One for up to four heroes, two for up to seven, three for more. */
export const chestCount = (heroes: number): number => (heroes <= 4 ? 1 : heroes <= 7 ? 2 : 3);

const present = (world: World, leaving = -1): Hero[] => {
  const all = world.heroes.filter((h): h is Hero => h !== undefined && h.slot !== leaving);
  const steered = all.filter((h) => !h.away);
  return steered.length > 0 ? steered : all;
};

/** The heroes in the order in which a chest would help them most; what still waits for them counts. */
function neediest(world: World, leaving = -1): Hero[] {
  const worth = new Map(
    present(world, leaving).map((hero) => {
      const gear = gearToCome(world, hero);
      for (const { owner, opened } of world.chests) {
        if (owner === hero.slot && !opened) improve(gear);
      }
      const sum = gear.reduce((a, b) => a + b, 0);
      return [hero, [sum, Math.min(...gear), hero.slot]] as const;
    }),
  );
  return [...worth.keys()].sort((a, b) => {
    const [one, other] = [worth.get(a)!, worth.get(b)!];
    const i = one.findIndex((value, n) => value !== other[n]);
    return one[i]! - other[i]!;
  });
}

/** The weakest piece becomes one better, if there is anything better: that slot, or -1. */
function improve(gear: number[]): number {
  const slot = lowestSlot(gear);
  if (gear[slot]! >= MOST_RARITY) return -1;
  gear[slot]!++;
  return slot;
}

/** So far aside, across the screen, or less where a wall is in between: never behind it. */
function beside(room: Room, at: Point, aside: number): Point {
  for (const share of [1, 0.75, 0.5, 0.25]) {
    const off = (aside * share) / Math.SQRT2;
    const spot = collide(room, at.x + off, at.y - off, HERO_RADIUS);
    if (lineOfSight(room, at, spot)) return spot;
  }
  return collide(room, at.x, at.y, HERO_RADIUS);
}

/** Everybody who stands is whole again, and the chests are there. */
export function reward(world: World, at: Point): void {
  for (const hero of world.heroes) {
    if (hero && hero.health > 0) heal(world, hero, maxHealth(hero));
  }
  const heroes = present(world).length;
  if (heroes === 0) return;
  const chests = Math.min(chestCount(heroes), heroes);
  // Before the first is there: nobody gets two at once.
  neediest(world)
    .slice(0, chests)
    .forEach(({ slot }, i) => {
      const { x, y } = beside(world.room, at, (i - (chests - 1) / 2) * APART);
      world.chests.push({ x, y, owner: slot, wait: CHEST_WAIT, opened: false });
    });
}

function open(world: World, chest: Chest): void {
  const hero = world.heroes[chest.owner];
  if (!hero || chest.opened) return;
  chest.opened = true;
  const before = maxHealth(hero);
  // Better than what already lies there for them, or that would take its place.
  const gear = gearToCome(world, hero);
  const slot = improve(gear);
  if (slot < 0) world.gold += CHEST_GOLD;
  else hero.gear[slot] = gear[slot]!;
  // What armour adds to the maximum is there at once.
  if (hero.health > 0) hero.health += maxHealth(hero) - before;
}

/** Once per tick: a chest opens to the hero whose name is on it. */
export function stepChests(world: World): void {
  for (const chest of world.chests) {
    if (chest.opened) continue;
    if (chest.wait > 0) {
      chest.wait--;
      continue;
    }
    const hero = world.heroes[chest.owner];
    const near = hero && Math.hypot(hero.x - chest.x, hero.y - chest.y) <= CHEST_REACH;
    if (near && hero.health > 0) open(world, chest);
  }
}

/** On leaving the floor nothing is lost: whatever is still shut is had all the same. */
export function takeChests(world: World): void {
  for (const chest of world.chests) open(world, chest);
}

/**
 * Somebody is about to leave the game: what they have not opened is for whoever needs it most now.
 * With nobody else there it is theirs all the same, to have when they come back.
 */
export function passOnChests(world: World, slot: number): void {
  const [left, kept] = [[] as Chest[], [] as Chest[]];
  for (const chest of world.chests) {
    if (chest.owner !== slot) kept.push(chest);
    else if (!chest.opened) left.push(chest);
  }
  world.chests = kept;
  for (const chest of left) {
    const next = neediest(world, slot)[0];
    if (next) world.chests.push({ ...chest, owner: next.slot, wait: CHEST_WAIT });
    else open(world, chest);
  }
}
