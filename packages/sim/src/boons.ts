/**
 * Boons and the camp: on every new floor the world waits while each player picks one of three
 * cards. What a boon does is in strength.ts; the design is in docs/specs/run.md.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { POTIONS_MOST } from "./abilities";
import { TICK_RATE } from "./constants";
import { outfit } from "./gear";
import { SHOP_TICKS, canShop, settleShop, shareSoup } from "./merchant";
import { payGifts } from "./quests";
import { floorsDown } from "./run";
import { heroSpeed, maxHealth } from "./strength";
import type { Rng } from "./rng";
import type { Hero, World } from "./world";

/** By number, as they are sent and counted in `Hero.boons`. */
export const Boon = {
  Hearty: 0,
  Sharp: 1,
  Fleet: 2,
  HelpingHands: 3,
  WideSwing: 4,
  IronShout: 5,
  ThickSkin: 6,
  WarmLight: 7,
  BroadCircle: 8,
  BrightBolt: 9,
  FullQuiver: 10,
  StrongNet: 11,
  KeenArrows: 12,
  HeavyOrb: 13,
  WideMoon: 14,
  LongMark: 15,
  LongLunge: 16,
  LongStumble: 17,
  SoftSpot: 18,
} as const;
export type BoonValue = (typeof Boon)[keyof typeof Boon];
export const BOON_COUNT = Object.keys(Boon).length;

const FOR_ALL: readonly number[] = [Boon.Hearty, Boon.Sharp, Boon.Fleet, Boon.HelpingHands];
const OF_CLASS: Record<HeroClassValue, readonly number[]> = {
  [HeroClass.Warrior]: [Boon.WideSwing, Boon.IronShout, Boon.ThickSkin],
  [HeroClass.Cleric]: [Boon.WarmLight, Boon.BroadCircle, Boon.BrightBolt],
  [HeroClass.Ranger]: [Boon.FullQuiver, Boon.StrongNet, Boon.KeenArrows],
  [HeroClass.Battlemage]: [Boon.HeavyOrb, Boon.WideMoon, Boon.LongMark],
  [HeroClass.Rogue]: [Boon.LongLunge, Boon.LongStumble, Boon.SoftSpot],
};
/** Nobody is offered a boon they already have this often. */
export const BOON_STACKS = 3;
export const OFFER_SIZE = 3;
export const CAMP_TICKS = 30 * TICK_RATE;

export const noBoons = (): number[] => new Array<number>(BOON_COUNT).fill(0);

/** How many there were before the Battlemage and the Rogue, and a hero's from back then. */
export const BOONS_BEFORE = 13;
export const withNewBoons = (boons: readonly number[]): number[] =>
  noBoons().map((none, boon) => boons[boon] ?? none);

/** Three different cards in any order, at least one of the hero's own class. */
export function rollOffer(hero: Pick<Hero, "heroClass" | "boons">, rng: Rng): number[] {
  const open = (list: readonly number[]): number[] =>
    list.filter((boon) => hero.boons[boon]! < BOON_STACKS);
  const own = open(OF_CLASS[hero.heroClass]);
  const offer = own.splice(rng.int(0, own.length - 1), 1);
  const rest = [...own, ...open(FOR_ALL)];
  while (offer.length < OFFER_SIZE && rest.length > 0) {
    offer.push(...rest.splice(rng.int(0, rest.length - 1), 1));
  }
  // Or the class card would always be the first, which is also the one for those who do not pick.
  for (let i = offer.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [offer[i], offer[j]] = [offer[j]!, offer[i]!];
  }
  return offer;
}

/** More strength at once: what it adds to the maximum health is there right away. */
export function gainBoon(hero: Hero, boon: number): void {
  const before = maxHealth(hero);
  hero.boons[boon]!++;
  if (hero.health > 0) hero.health += maxHealth(hero) - before;
  hero.speed = heroSpeed(hero);
}

/** How many camps the party has had, so how many boons everybody should hold. */
const camps = (world: World): number => Math.max(floorsDown(world.deepest) - 1, 0);

/** Gives a hero who was not there for it what the others have had: the first card each time, gear, and the potions of a camp. */
export function catchUp(world: World, hero: Hero): void {
  let held = hero.boons.reduce((sum, n) => sum + n, 0);
  // A camp they missed would have filled up their potions too.
  if (held < camps(world)) hero.potions = POTIONS_MOST;
  for (; held < camps(world); held++) gainBoon(hero, rollOffer(hero, world.rng)[0]!);
  hero.offer = [];
  hero.picked = -1;
  hero.shopped = true;
  outfit(world, hero);
  shareSoup(world, hero);
}

export function startCamp(world: World): void {
  // The barrow is only there in a camp, so this comes before looking at it.
  world.campTicks = CAMP_TICKS;
  payGifts(world);
  const shopping = canShop(world);
  if (shopping) world.campTicks = SHOP_TICKS;
  for (const hero of world.heroes) {
    if (!hero) continue;
    hero.offer = rollOffer(hero, world.rng);
    hero.picked = -1;
    hero.shopped = !shopping;
    hero.potions = POTIONS_MOST;
  }
}

/** The player's choice among the three cards, once. */
export function pickBoon(world: World, slot: number, index: number): boolean {
  const hero = world.heroes[slot];
  const boon = hero?.offer[index];
  if (!hero || boon === undefined || world.campTicks === 0 || hero.picked >= 0) return false;
  hero.picked = index;
  gainBoon(hero, boon);
  return true;
}

/**
 * Whether the camp waits for this hero: for the pick of a boon, or for the word that they want
 * nothing more from the merchant. It does not wait for somebody who is away, but a connected player
 * for whom a bot stands in has all its time to come back and pick; at the merchant's nobody waits
 * for them.
 */
export const stillChoosing = ({ away, expected, offer, picked, shopped }: Hero): boolean =>
  ((!away || expected) && offer.length > 0 && picked < 0) || (!away && !shopped);

/** One tick of waiting. It ends when nobody is choosing any more, or after its time if it has one. */
export function stepCamp(world: World): void {
  const heroes = world.heroes.filter((h): h is Hero => h !== undefined);
  settleShop(world);
  // With nothing left that the pot can pay, nobody has to say so.
  if (!canShop(world)) for (const hero of heroes) hero.shopped = true;
  const waiting = heroes.some(stillChoosing);
  if (world.patient && waiting) return;
  if (--world.campTicks > 0 && waiting) return;
  world.campTicks = 1;
  for (const hero of heroes) {
    pickBoon(world, hero.slot, 0);
    hero.offer = [];
    hero.picked = -1;
  }
  world.proposals = [];
  world.campTicks = 0;
}
