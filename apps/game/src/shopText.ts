/** What the merchant's cards say, from what the simulation knows. No DOM, so it is tested in Node. */
import type { OfferRow, ShopAct, ShopState } from "@couch-crawl/protocol";
import { EVERYBODY, Ware } from "@couch-crawl/sim";
import { RARITIES, SLOTS } from "./gearText";

export const GREETING = "Mrs. Tallow: Gold is no use in a pocket, dears. Have some soup.";

const WARES: Record<number, { name: string; text: string }> = {
  [Ware.Soup]: {
    name: "Barrow Soup",
    text: "Hot soup all round. 15% more health until the next stairs.",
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
};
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

const short = (gold: number, price: number): string => `The pot needs ${price - gold} more`;
/** "Ann's armour becomes rare." */
const becomes = ([, target, , slot, rarity]: OfferRow, nameOf: ShopView["nameOf"]): string =>
  `${nameOf(target)}'s ${SLOTS[slot]} becomes ${RARITIES[rarity]}.`;

export function wareCards(view: ShopView): WareCard[] {
  const { shop, gold } = view;
  const there = new Set([...ALWAYS, ...[...shop.offers, ...shop.bought].map(([ware]) => ware)]);
  return Object.keys(WARES)
    .map(Number)
    .filter((ware) => there.has(ware))
    .map((ware): WareCard => {
      const offers = shop.offers.filter((o) => o[0] === ware);
      const base = { ware, ...WARES[ware]!, label: "", open: false, live: false };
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
        status: one ? `${one[2]} gold` : `From ${cheapest} gold`,
        press:
          // Alone there is nobody to choose from.
          forHero && view.party.length > 1
            ? "whom"
            : { act: "propose", ware, target: offers[0]![1] },
        label: view.shop.needed > 1 ? "Propose" : "Buy",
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
  const who = by === own ? "You propose" : `${nameOf(by)} proposes`;
  const whom = target === EVERYBODY ? "everybody" : target === own ? "you" : nameOf(target);
  const agreed = (yes & (1 << own)) !== 0;
  let count = 0;
  for (let left = yes; left > 0; left &= left - 1) count++;
  const votes = `${count} of ${shop.needed}`;
  return {
    ...(offer && target !== EVERYBODY ? { text: becomes(offer, nameOf) } : {}),
    status: `${who} this for ${whom}: ${offer?.[2] ?? 0} gold`,
    ...(agreed ? {} : { press: { act: "yes" as const, ware, target } }),
    label: agreed ? `You said yes: ${votes}` : `Yes: ${votes}`,
    open: true,
    live: true,
    ...(agreed ? { back: { act: "no" as const, ware, target } } : {}),
    ...(target !== EVERYBODY && party.length > 1 ? { other: "whom" as const } : {}),
  };
}

/** Why there is nothing left of it. */
function gone({ shop, party, nameOf }: ShopView, ware: number): string {
  if (shop.bought.some((b) => b[0] === ware)) return "Bought";
  if (ware !== Ware.Polish) return "Not today";
  return party.length === 1
    ? `All ${nameOf(party[0]!)}'s gear is legendary`
    : "All your gear is legendary";
}

export interface Choice {
  slot: number;
  name: string;
  text: string;
  press?: Press;
}

/** "For whom?": everybody in the party, and what polish would do for them. */
export function polishChoices({ shop, gold, party, nameOf }: ShopView): Choice[] {
  return party.map((slot) => {
    const name = nameOf(slot);
    const offer = shop.offers.find((o) => o[0] === Ware.Polish && o[1] === slot);
    if (!offer) {
      const done = shop.bought.some((b) => b[0] === Ware.Polish && b[1] === slot);
      return { slot, name, text: done ? "Bought" : "All legendary" };
    }
    const [, , price, piece, rarity] = offer;
    if (price > gold) return { slot, name, text: short(gold, price) };
    return {
      slot,
      name,
      text: `${SLOTS[piece]} becomes ${RARITIES[rarity]}: ${price} gold`,
      press: { act: "propose", ware: Ware.Polish, target: slot },
    };
  });
}

/** Said to everybody for a few seconds: what has just been bought, mostly one thing. */
export function receipt(bought: ShopState["bought"], view: ShopView): string {
  const things = bought.map(([ware, target, price]) => {
    const whom = target === EVERYBODY ? "everybody" : view.nameOf(target);
    return `${WARES[ware]?.name ?? ""} for ${whom}, ${price} gold`;
  });
  return `Bought: ${things.join("; ")}. Pot: ${view.gold}.`;
}
