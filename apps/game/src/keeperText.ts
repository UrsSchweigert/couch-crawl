/**
 * What the floorkeeper by the stairs down says (docs/specs/floorkeeper.md), and what of his offer can
 * be pressed; in German: german/keeper.ts. No DOM and no Phaser, so it is tested in Node.
 */
import type { ShopAct, ShopState } from "@couch-crawl/protocol";
import { EVERYBODY, Ware, anyLeft, mapPrice, type Left } from "@couch-crawl/sim";
import { KEEPER_DE } from "./german/keeper";
import { fill, inLanguage } from "./language";

export const KEEPER_WORDS = {
  name: "The Floorkeeper",
  left: "Still on this floor: {things}.",
  /** One of them, and more than one. */
  things: {
    secrets: ["1 secret", "{n} secrets"],
    quests: ["1 thing for the quests", "{n} things for the quests"],
    shrines: ["1 shrine", "{n} shrines"],
    loot: ["1 bit of loot", "{n} bits of loot"],
  },
  nothing: "Nothing left on this floor. Mind the step.",
  mapped: "It is all on your map.",
  offer: "My map shows where. It costs {price} gold.",
  short: "My map shows where. It costs {price} gold, and you have none.",
  mine: "You want to buy his map of this floor: {price} gold",
  theirs: "{name} wants to buy the floorkeeper's map: {price} gold",
  /** The map of the floor below. */
  next: {
    mapped: "You have my map of the next floor.",
    offer: "My map of the next floor costs {price} gold.",
    short: "My map of the next floor costs {price} gold, and you have none.",
    mine: "You want to buy his map of the next floor: {price} gold",
    theirs: "{name} wants to buy the floorkeeper's map of the next floor: {price} gold",
    buy: "Buy the next map",
    propose: "Propose the next map",
  },
  agreed: "You said yes: {votes} of {needed}",
  /** On the button after the first press of the key, which buys nothing yet. */
  again: "press {key} again",
  buttons: {
    buy: "Buy the map",
    propose: "Propose the map",
    yes: "Yes: {votes} of {needed}",
    takeBack: "Take back",
  },
} as const;
export const keeperWords = inLanguage(KEEPER_WORDS, KEEPER_DE);

export interface KeeperSight {
  /** What the floor still holds, as the server and the simulation count it. */
  left: Left;
  /** The own hero stands by him. */
  near: boolean;
  /** The party has his map of this floor. */
  mapped: boolean;
  shop: ShopState;
  gold: number;
  own: number;
  nameOf: (slot: number) => string;
}

/** One of his maps: of this floor, or of the one below. */
export interface KeeperOffer {
  ware: typeof Ware.FloorMap | typeof Ware.NextMap;
  lines: string[];
  /** What the button does; without one there is none. */
  press?: ShopAct;
  label: string;
  /** The own yes can be taken back. */
  back: boolean;
}

export interface KeeperPanel {
  name: string;
  /** What the floor still holds; empty for who is only asked about the next floor's map. */
  left: string;
  offers: KeeperOffer[];
}

/** "1 secret, 2 shrines"; no line ends between a number and its word. */
export function leftList(left: Left): string {
  const { things } = keeperWords();
  return (Object.keys(things) as (keyof Left)[])
    .filter((kind) => left[kind] > 0)
    .map((kind) => fill(things[kind][left[kind] === 1 ? 0 : 1], { n: left[kind] }))
    .map((text) => text.replace(" ", "\u00a0"))
    .join(", ");
}

const count = (mask: number): number => {
  let bits = 0;
  for (let rest = mask; rest > 0; rest &= rest - 1) bits++;
  return bits;
};

/** For who stands by him, and for everybody while one of his maps is up for the vote. */
export function keeperPanel(sight: KeeperSight): KeeperPanel | undefined {
  const { left, near, mapped } = sight;
  const offers = [
    ...(anyLeft(left) ? mapOffer(sight, Ware.FloorMap, mapped) : []),
    ...mapOffer(
      sight,
      Ware.NextMap,
      sight.shop.bought.some(([ware]) => ware === Ware.NextMap),
    ),
  ];
  const asked = sight.shop.proposals.some(([ware]) => ware === Ware.FloorMap) && !mapped;
  if (!near && !asked && offers.length === 0) return undefined;
  const words = keeperWords();
  const list = anyLeft(left) ? fill(words.left, { things: leftList(left) }) : words.nothing;
  return { name: words.name, left: near || asked ? list : "", offers };
}

/** What he says of one of his maps; nothing where there is nothing to say of it. */
function mapOffer(
  { near, shop, gold, own, nameOf }: KeeperSight,
  ware: KeeperOffer["ware"],
  has: boolean,
): KeeperOffer[] {
  const all = keeperWords();
  const words = ware === Ware.NextMap ? all.next : { ...all, ...all.buttons };
  const quiet = { ware, label: "", back: false };
  const proposal = has ? undefined : shop.proposals.find((p) => p[0] === ware);
  if (!near && !proposal) return [];
  if (has) return [{ ...quiet, lines: [words.mapped] }];
  const offer = shop.offers.find((o) => o[0] === ware);
  const price = offer?.[2] ?? mapPrice(gold);
  if (proposal) {
    const [, by, , yes] = proposal;
    const agreed = (yes & (1 << own)) !== 0;
    const votes = { votes: count(yes), needed: shop.needed };
    const asked = fill(by === own ? words.mine : words.theirs, { name: nameOf(by), price });
    return [
      {
        ...quiet,
        lines: agreed ? [asked, fill(all.agreed, votes)] : [asked],
        ...(agreed ? {} : { press: "yes" as const, label: fill(all.buttons.yes, votes) }),
        back: agreed,
      },
    ];
  }
  // Only who runs the floor knows whether there is anything on the next one.
  if (ware === Ware.NextMap && !offer) return [];
  if (price > gold) return [{ ...quiet, lines: [fill(words.short, { price })] }];
  return [
    {
      ...quiet,
      lines: [fill(words.offer, { price })],
      // Until the server has seen the hero there it would refuse.
      ...(offer ? { press: "propose" as const } : {}),
      label: shop.needed > 1 ? words.propose : words.buy,
    },
  ];
}

/** The target of all that is said about his maps. */
export const MAP_FOR = EVERYBODY;
