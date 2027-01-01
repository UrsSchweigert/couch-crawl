/**
 * What the merchant's cards say, from what the simulation knows; in German: german/shop.ts. No DOM,
 * so it is tested in Node.
 */
import type { OfferRow, ShopAct, ShopState } from "@couch-crawl/protocol";
import { EVERYBODY, Ware, type WareValue } from "@couch-crawl/sim";
import { rarityName, slotName } from "./gearText";
import { SHOP_DE } from "./german/shop";
import { fill, inLanguage } from "./language";

export const SHOP_WORDS = {
  barrow: "Mrs. Tallow's barrow",
  pot: "pot: {gold} gold",
  greeting: "Mrs. Tallow: Gold is no use in a pocket, dears. Have some soup.",
  wares: {
    [Ware.Soup]: {
      name: "Barrow Soup",
      text: "Hot soup all round. 20% more health, damage and healing until the next stairs.",
    },
    [Ware.Wick]: { name: "Spare Wick", text: "One of you gets up again without help. Once." },
    [Ware.Polish]: {
      name: "Mend and Polish",
      text: "One hero's weakest piece of gear gets better, for good.",
    },
    [Ware.ChalkNote]: {
      name: "Chalk Note",
      text: "Somebody scribbled where the secret is.",
    },
    [Ware.CageKey]: {
      name: "Spare Cage Key",
      text: "Fits a cage. Do not ask where she got it.",
    },
    [Ware.DoorRubbing]: { name: "Door Rubbing", text: "Shows which keys the door wants." },
    // The floorkeeper's (keeperText.ts), never on her barrow: here for the receipt.
    [Ware.FloorMap]: { name: "Floor Map", text: "Marks what is still on this floor." },
    [Ware.NextMap]: { name: "Next Floor's Map", text: "Marks what waits on the next floor." },
  },
  short: "The pot needs {more} more",
  price: "{price} gold",
  from: "From {price} gold",
  becomes: "{name}'s {piece} becomes {rarity}.",
  choice: "{piece} becomes {rarity}: {price} gold",
  mine: "You propose this for {whom}: {price} gold",
  theirs: "{name} proposes this for {whom}: {price} gold",
  everybody: "everybody",
  you: "you",
  agreed: "You said yes: {votes} of {needed}",
  bought: "Bought",
  notToday: "Not today",
  allOfOne: "All {name}'s gear is legendary",
  allOfAll: "All your gear is legendary",
  allLegendary: "All legendary",
  whom: "For whom?",
  thing: "{ware} for {whom}, {price} gold",
  receipt: "Bought: {things}. Pot: {gold}.",
  buttons: {
    propose: "Propose",
    buy: "Buy",
    yes: "Yes: {votes} of {needed}",
    takeBack: "Take back",
    somebodyElse: "Somebody else",
    back: "Back",
    /** With its key. */
    done: "Done (0)",
  },
} as const;
/** In the language of the player. */
export const shopWords = inLanguage(SHOP_WORDS, SHOP_DE);
const wareOf = (ware: number): { name: string; text: string } =>
  shopWords().wares[ware as WareValue];

/** Always on the barrow, if only to say why not; the others come with their features. */
const ALWAYS: readonly number[] = [Ware.Soup, Ware.Wick, Ware.Polish];

export interface ShopView {
  shop: ShopState;
  gold: number;
  /** The own slot, and those of the whole party. */
  own: number;
  party: readonly number[];
  nameOf: (slot: number) => string;
}

/** What a click does: tell the server, or ask first whom it is for. */
export type Press = { act: ShopAct; ware: number; target: number } | "whom";

export interface WareCard {
  ware: number;
  name: string;
  text: string;
  /** Who proposes it for whom, or why it cannot be had. */
  status: string;
  /** On the card's button; without one there is nothing to press. */
  press?: Press;
  label: string;
  /** Up for the vote. */
  open: boolean;
  /** Can be had now or is up for the vote. */
  live: boolean;
  /** Smaller, below the card. */
  back?: Press;
  other?: Press;
}

const short = (gold: number, price: number): string =>
  fill(shopWords().short, { more: price - gold });
/** "Ann's armour becomes rare." */
const becomes = ([, target, , slot, rarity]: OfferRow, nameOf: ShopView["nameOf"]): string =>
  fill(shopWords().becomes, {
    ...{ name: nameOf(target), piece: slotName(slot), rarity: rarityName(rarity) },
  });

export function wareCards(view: ShopView): WareCard[] {
  const { shop, gold } = view;
  const words = shopWords();
  const there = new Set([...ALWAYS, ...[...shop.offers, ...shop.bought].map(([ware]) => ware)]);
  return Object.values(Ware)
    .filter((ware) => there.has(ware))
    .map((ware): WareCard => {
      const offers = shop.offers.filter((o) => o[0] === ware);
      const base = { ware, ...wareOf(ware), label: "", open: false, live: false };
      const proposal = shop.proposals.find((p) => p[0] === ware);
      if (proposal) return { ...base, ...proposed(view, proposal, offers) };
      const cheapest = Math.min(...offers.map((o) => o[2]));
      if (offers.length === 0) return { ...base, status: gone(view, ware) };
      if (cheapest > gold) return { ...base, status: short(gold, cheapest) };
      const one = offers.length === 1 ? offers[0]! : undefined;
      const forHero = ware === Ware.Polish;
      return {
        ...base,
        ...(one && forHero ? { text: becomes(one, view.nameOf) } : {}),
        status: fill(one ? words.price : words.from, { price: cheapest }),
        press:
          // Alone there is nobody to choose from.
          forHero && view.party.length > 1
            ? "whom"
            : { act: "propose", ware, target: offers[0]![1] },
        label: view.shop.needed > 1 ? words.buttons.propose : words.buttons.buy,
        live: true,
      };
    });
}

function proposed(
  { shop, own, party, nameOf }: ShopView,
  [ware, by, target, yes]: ShopState["proposals"][number],
  offers: OfferRow[],
): Partial<WareCard> & { status: string } {
  const offer = offers.find((o) => o[1] === target);
  const words = shopWords();
  const whom = target === EVERYBODY ? words.everybody : target === own ? words.you : nameOf(target);
  const agreed = (yes & (1 << own)) !== 0;
  let count = 0;
  for (let left = yes; left > 0; left &= left - 1) count++;
  const votes = { votes: count, needed: shop.needed };
  return {
    ...(offer && target !== EVERYBODY ? { text: becomes(offer, nameOf) } : {}),
    status: fill(by === own ? words.mine : words.theirs, {
      ...{ name: nameOf(by), whom, price: offer?.[2] ?? 0 },
    }),
    ...(agreed ? {} : { press: { act: "yes" as const, ware, target } }),
    label: fill(agreed ? words.agreed : words.buttons.yes, votes),
    open: true,
    live: true,
    ...(agreed ? { back: { act: "no" as const, ware, target } } : {}),
    ...(target !== EVERYBODY && party.length > 1 ? { other: "whom" as const } : {}),
  };
}

/** Why there is nothing left of it. */
function gone({ shop, party, nameOf }: ShopView, ware: number): string {
  const words = shopWords();
  if (shop.bought.some((b) => b[0] === ware)) return words.bought;
  if (ware !== Ware.Polish) return words.notToday;
  return party.length === 1 ? fill(words.allOfOne, { name: nameOf(party[0]!) }) : words.allOfAll;
}

export interface Choice {
  slot: number;
  name: string;
  text: string;
  press?: Press;
}

/** "For whom?": everybody in the party, and what polish would do for them. */
export function polishChoices({ shop, gold, party, nameOf }: ShopView): Choice[] {
  const words = shopWords();
  return party.map((slot) => {
    const name = nameOf(slot);
    const offer = shop.offers.find((o) => o[0] === Ware.Polish && o[1] === slot);
    if (!offer) {
      const done = shop.bought.some((b) => b[0] === Ware.Polish && b[1] === slot);
      return { slot, name, text: done ? words.bought : words.allLegendary };
    }
    const [, , price, piece, rarity] = offer;
    if (price > gold) return { slot, name, text: short(gold, price) };
    return {
      slot,
      name,
      text: fill(words.choice, {
        ...{ piece: slotName(piece), rarity: rarityName(rarity), price },
      }),
      press: { act: "propose", ware: Ware.Polish, target: slot },
    };
  });
}

/** Said to everybody for a few seconds: what has just been bought, mostly one thing. */
export function receipt(bought: ShopState["bought"], view: ShopView): string {
  const words = shopWords();
  const things = bought.map(([ware, target, price]) => {
    const whom = target === EVERYBODY ? words.everybody : view.nameOf(target);
    return fill(words.thing, { ware: wareOf(ware).name, whom, price });
  });
  return fill(words.receipt, { things: things.join("; "), gold: view.gold });
}
