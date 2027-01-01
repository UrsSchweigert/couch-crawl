/**
 * The camp merchant: what Mrs. Tallow has on her barrow, what it costs and what it does. Anybody
 * proposes, and more than half of those at the controls have to agree; it is paid from the
 * party's gold. The floorkeeper's maps (keeper.ts) are sold the same way, on the floor instead of
 * in the camp. The design is in docs/specs/merchant.md, the words are in apps/game.
 */
import type { ShopState } from "@couch-crawl/protocol";
import { TICK_RATE } from "./constants";
import { MOST_RARITY, lowestSlot } from "./gear";
import {
  atKeeper,
  canSellMap,
  canSellNextMap,
  mapPrice,
  takeFloorMap,
  takeNextMap,
} from "./keeper";
import { buyRubbing, canBuyKey, canBuyRubbing } from "./quests";
import { maxHealth } from "./strength";
import type { Hero, World } from "./world";

/** By number, as they are sent. */
export const Ware = {
  Soup: 0,
  Wick: 1,
  Polish: 2,
  ChalkNote: 3,
  CageKey: 4,
  DoorRubbing: 5,
  /** The floorkeeper's, not hers: of his floor, and of the one below. */
  FloorMap: 6,
  NextMap: 7,
} as const;
export type WareValue = (typeof Ware)[keyof typeof Ware];

/** Sold on the floor, by the floorkeeper, and never on the barrow. */
const isMap = (ware: number): boolean => ware === Ware.FloorMap || ware === Ware.NextMap;

/** The target of a ware that is for the whole party. */
export const EVERYBODY = -1;
/** A camp in which something can be bought may take longer than one with boons only. */
export const SHOP_TICKS = 45 * TICK_RATE;
/** By the rarity the piece gets, from common to legendary. */
export const POLISH_PRICE = [0, 20, 40, 80, 140, 220] as const;

export interface Proposal {
  ware: number;
  /** Who proposed it, or who still wants it if that one no longer does. */
  by: number;
  /** A slot, or `EVERYBODY`. */
  target: number;
  /** One bit for every slot that has agreed. */
  yes: number;
}

export interface Purchase {
  ware: number;
  target: number;
  price: number;
}

interface WareKind {
  price(world: World, target: number): number;
  /** Whether it is on the barrow at all, before asking for the price. */
  available(world: World, target: number): boolean;
  apply(world: World, target: number): void;
}

const heroesOf = (world: World): Hero[] => world.heroes.filter((h): h is Hero => h !== undefined);

/** Two better at once, but legendary only from epic; nothing is better than that. */
function polished({ gear }: Hero): number {
  const least = Math.min(...gear);
  return Math.max(Math.min(least + 2, MOST_RARITY - 1), least + 1);
}

const forParty = (each: number, base: number) => (world: World) =>
  base + each * heroesOf(world).length;

export const WARES: Record<WareValue, WareKind> = {
  [Ware.Soup]: {
    price: forParty(15, 20),
    available: (_, target) => target === EVERYBODY,
    apply: (world) => heroesOf(world).forEach(eat),
  },
  [Ware.Wick]: {
    price: forParty(25, 50),
    available: (_, target) => target === EVERYBODY,
    apply: (world) => void (world.wick = true),
  },
  [Ware.Polish]: {
    price: (world, target) => POLISH_PRICE[polished(world.heroes[target]!)]!,
    available: (world, target) => {
      const hero = world.heroes[target];
      return hero !== undefined && polished(hero) <= MOST_RARITY;
    },
    apply: (world, target) => {
      const hero = world.heroes[target]!;
      const before = maxHealth(hero);
      hero.gear[lowestSlot(hero.gear)] = polished(hero);
      if (hero.health > 0) hero.health += maxHealth(hero) - before;
    },
  },
  // For secrets (#43), which are not built: never on the barrow until they are.
  [Ware.ChalkNote]: { price: () => 40, available: () => false, apply: () => {} },
  [Ware.CageKey]: {
    price: () => 60,
    available: (world, target) => target === EVERYBODY && canBuyKey(world),
    apply: (world) => void world.cageKeys++,
  },
  [Ware.DoorRubbing]: {
    price: () => 40,
    available: (world, target) => target === EVERYBODY && canBuyRubbing(world),
    apply: buyRubbing,
  },
  [Ware.FloorMap]: {
    price: (world) => mapPrice(world.gold),
    available: (world, target) => target === EVERYBODY && canSellMap(world),
    apply: takeFloorMap,
  },
  [Ware.NextMap]: {
    price: (world) => mapPrice(world.gold),
    available: (world, target) => target === EVERYBODY && canSellNextMap(world),
    apply: takeNextMap,
  },
};
const NUMBERS = Object.values(Ware);

/** What the soup adds to the maximum health is there at once. */
function eat(hero: Hero): void {
  if (hero.soup) return;
  const before = maxHealth(hero);
  hero.soup = true;
  if (hero.health > 0) hero.health += maxHealth(hero) - before;
}

const sold = (world: World, ware: number, target: number): boolean =>
  world.bought.some((b) => b.ware === ware && b.target === target);

/** On the barrow in this camp, or at the floorkeeper's on the floor, whatever is in the pot. */
function offered(world: World, ware: number, target: number): boolean {
  const kind = WARES[ware as WareValue] as WareKind | undefined;
  const here = world.campTicks > 0 !== isMap(ware);
  return here && !!kind?.available(world, target) && !sold(world, ware, target);
}

const priceOf = (world: World, ware: number, target: number): number =>
  WARES[ware as WareValue].price(world, target);

const buyable = (world: World, ware: number, target: number): boolean =>
  offered(world, ware, target) && priceOf(world, ware, target) <= world.gold;

/** Everything on the barrow, polish once for every hero. */
function offers(world: World): { ware: number; target: number }[] {
  const targets = [EVERYBODY, ...heroesOf(world).map((h) => h.slot)];
  return NUMBERS.flatMap((ware) => targets.map((target) => ({ ware, target }))).filter((o) =>
    offered(world, o.ware, o.target),
  );
}

export const canShop = (world: World): boolean =>
  offers(world).some(({ ware, target }) => buyable(world, ware, target));

/** Those at the controls, one bit each: only they are asked, and only their yes counts. */
const voters = (world: World): number =>
  heroesOf(world).reduce((mask, h) => (h.away ? mask : mask | (1 << h.slot)), 0);

function count(mask: number): number {
  let bits = 0;
  for (let left = mask; left > 0; left &= left - 1) bits++;
  return bits;
}

/** How many have to say yes: more than half, as on the stairs. */
const needed = (world: World): number => Math.floor(count(voters(world)) / 2) + 1;

/** Buys what enough have agreed to, and drops what can no longer be bought. */
export function settleShop(world: World): void {
  for (;;) {
    world.proposals = world.proposals.filter((p) => p.yes && buyable(world, p.ware, p.target));
    const agreed = world.proposals.find((p) => count(p.yes & voters(world)) >= needed(world));
    if (!agreed) return;
    const { ware, target } = agreed;
    const price = priceOf(world, ware, target);
    world.gold -= price;
    WARES[ware as WareValue].apply(world, target);
    world.bought.push({ ware, target, price });
  }
}

/**
 * Once per tick on a floor: whoever has left no longer counts, and what is up for the vote at the
 * floorkeeper's is dropped once nobody is there.
 */
export function stepShop(world: World): void {
  if (world.proposals.length > 0) settleShop(world);
}

/** Puts a ware up for the vote and says yes to it. There is one proposal for every ware. */
export function propose(world: World, slot: number, ware: number, target: number): boolean {
  if (!world.heroes[slot] || !buyable(world, ware, target)) return false;
  // One goes to the floorkeeper for it; the others can agree from where they are.
  if (isMap(ware) && !atKeeper(world, slot)) return false;
  const old = world.proposals.find((p) => p.ware === ware);
  if (old?.target === target) return vote(world, slot, ware, target, true);
  world.proposals = world.proposals.filter((p) => p !== old);
  world.proposals.push({ ware, by: slot, target, yes: 1 << slot });
  settleShop(world);
  return true;
}

/**
 * Agrees to a proposal or takes that back. The target says which one was meant: another player
 * may have changed it in the meantime.
 */
export function vote(
  world: World,
  slot: number,
  ware: number,
  target: number,
  yes: boolean,
): boolean {
  const proposal = world.proposals.find((p) => p.ware === ware && p.target === target);
  if (!world.heroes[slot] || !proposal) return false;
  if (yes) proposal.yes |= 1 << slot;
  else withdraw(proposal, slot);
  settleShop(world);
  return true;
}

function withdraw(proposal: Proposal, slot: number): void {
  proposal.yes &= ~(1 << slot);
  if (proposal.by === slot && proposal.yes) proposal.by = 31 - Math.clz32(proposal.yes);
}

/** This player wants nothing more: the camp need not wait for them. */
export function doneShopping(world: World, slot: number): boolean {
  const hero = world.heroes[slot];
  if (!hero || world.campTicks === 0 || hero.shopped) return false;
  hero.shopped = true;
  return true;
}

/** Whoever takes the slot next has not said yes to anything. */
export function leaveShop(world: World, slot: number): void {
  for (const proposal of world.proposals) withdraw(proposal, slot);
  world.proposals = world.proposals.filter((p) => p.yes && p.target !== slot);
  world.bought = world.bought.filter((b) => b.target !== slot);
}

/** A new floor: nothing bought before lasts any longer. */
export function clearShop(world: World): void {
  world.proposals = [];
  world.bought = [];
  world.wick = false;
  for (const hero of heroesOf(world)) hero.soup = false;
}

/** For who comes after it was served, or comes back after it has worn off. */
export function shareSoup(world: World, hero: Hero): void {
  if (sold(world, Ware.Soup, EVERYBODY)) eat(hero);
  else {
    hero.soup = false;
    hero.health = Math.min(hero.health, maxHealth(hero));
  }
}

/** What the players are shown of all this; the server sends it. */
export function shopState(world: World): ShopState {
  const all = voters(world);
  return {
    offers: offers(world).map(({ ware, target }) => {
      const hero = ware === Ware.Polish ? world.heroes[target]! : undefined;
      const slot = hero ? lowestSlot(hero.gear) : -1;
      return [ware, target, priceOf(world, ware, target), slot, hero ? polished(hero) : 0];
    }),
    proposals: world.proposals.map((p) => [p.ware, p.by, p.target, p.yes & all]),
    bought: world.bought.map((b) => [b.ware, b.target, b.price]),
    shopped: heroesOf(world).reduce((mask, h) => (h.shopped ? mask | (1 << h.slot) : mask), 0),
    needed: needed(world),
  };
}
