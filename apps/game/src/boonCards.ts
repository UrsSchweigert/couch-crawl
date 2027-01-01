/**
 * What the camp and its boon cards say, by number (`Boon` in packages/sim); in German:
 * german/boons.ts. No DOM, so it is tested in Node.
 */
import { Boon, type BoonValue } from "@couch-crawl/sim";
import { CAMP_DE } from "./german/boons";
import { fill, inLanguage } from "./language";

export const CAMP_WORDS = {
  title: "A quiet moment. What have you learned?",
  pick: "Pick one",
  /** On a phone, before and after the first tap on a card. */
  look: "Tap one of the three",
  take: "Tap it again to take it",
  buy: "Buy something together, or press Done",
  /** On a phone one plays alone. */
  buyAlone: "Tap what you want to buy, then Done",
  wait: "Waiting for the others",
  held: "You have: {boons}",
  /** The same in the pause of a phone, beside gold and gear. */
  learned: "You have learned: {boons}",
  /** What one pick does, in words anybody understands. */
  cards: {
    [Boon.Hearty]: { name: "Hearty", text: "+8% health" },
    [Boon.Sharp]: { name: "Sharp", text: "+8% damage and healing" },
    [Boon.Fleet]: { name: "Fleet", text: "You run 5% faster" },
    [Boon.HelpingHands]: {
      name: "Helping Hands",
      text: "You help fallen friends up 25% faster, with 15 more health",
    },
    [Boon.WideSwing]: { name: "Wide Swing", text: "Your sword reaches further, +5% damage" },
    [Boon.IronShout]: {
      name: "Iron Shout",
      text: "Taunt lasts 1 s longer, and you take 15% less damage meanwhile",
    },
    [Boon.ThickSkin]: { name: "Thick Skin", text: "You take 6% less damage" },
    [Boon.WarmLight]: { name: "Warm Light", text: "Mend gives 12 more health at once" },
    [Boon.BroadCircle]: {
      name: "Broad Circle",
      text: "Your healing circle is wider and lasts 1 s longer",
    },
    [Boon.BrightBolt]: { name: "Bright Bolt", text: "Your bolts of light deal 3 more damage" },
    [Boon.FullQuiver]: { name: "Full Quiver", text: "Volley shoots 2 more arrows" },
    [Boon.StrongNet]: { name: "Strong Net", text: "Your net is wider and lasts 1 s longer" },
    [Boon.KeenArrows]: { name: "Keen Arrows", text: "Every 4th arrow deals double damage" },
    [Boon.HeavyOrb]: {
      name: "Heavy Orb",
      text: "Your orb deals 3 more damage, and half of that around it",
    },
    [Boon.WideMoon]: { name: "Wide Moon", text: "Pillar and Moonrise are wider" },
    [Boon.LongMark]: { name: "Long Mark", text: "Mark adds 3% more damage and lasts 1 s longer" },
    [Boon.LongLunge]: {
      name: "Long Lunge",
      text: "Lunge reaches further and deals 6 more damage",
    },
    [Boon.LongStumble]: {
      name: "Long Stumble",
      text: "Trip reaches further, and fiends stumble for longer",
    },
    [Boon.SoftSpot]: {
      name: "Soft Spot",
      text: "You deal 6% more damage to fiends that are after your friends",
    },
  },
  /** Keen Arrows count down to every 3rd and 2nd arrow. */
  keener: ["Every 3rd arrow deals double damage", "Every 2nd arrow deals double damage"],
} as const;
/** In the language of the player. */
export const campWords = inLanguage(CAMP_WORDS, CAMP_DE);

const cardOf = (boon: number): { name: string; text: string } | undefined =>
  campWords().cards[boon as BoonValue];

export const boonName = (boon: number): string => cardOf(boon)?.name ?? "";

/** `held`: how many of it the hero has already. */
export function boonText(boon: number, held: number): string {
  const { keener } = campWords();
  if (boon === Boon.KeenArrows && held > 0) return held === 1 ? keener[0] : keener[1];
  return cardOf(boon)?.text ?? "";
}

/** "You have: Sharp x2, Fleet": what a hero has picked so far; empty before that. */
export function boonList(held: readonly number[], words: "held" | "learned" = "held"): string {
  const boons = held
    .flatMap((n, i) => (n > 0 ? [`${boonName(i)}${n > 1 ? ` x${n}` : ""}`] : []))
    .join(", ");
  return boons && fill(campWords()[words], { boons });
}
