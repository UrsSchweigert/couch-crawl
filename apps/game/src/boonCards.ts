/** What the boon cards say, by number (`Boon` in packages/sim). No DOM, so it is tested in Node. */
import { Boon } from "@couch-crawl/sim";

interface Card {
  name: string;
  /** What one pick does, in words anybody understands. */
  text: string;
}

export const BOON_CARDS: Record<number, Card> = {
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
  [Boon.WarmLight]: { name: "Warm Light", text: "Mend gives 12 more health" },
  [Boon.BroadCircle]: {
    name: "Broad Circle",
    text: "Your healing circle is wider and lasts 1 s longer",
  },
  [Boon.BrightBolt]: { name: "Bright Bolt", text: "Your bolts of light deal 3 more damage" },
  [Boon.FullQuiver]: { name: "Full Quiver", text: "Volley shoots 2 more arrows" },
  [Boon.StrongNet]: { name: "Strong Net", text: "Your net is wider and lasts 1 s longer" },
  [Boon.KeenArrows]: { name: "Keen Arrows", text: "Every 4th arrow deals double damage" },
};

/** Keen Arrows count down to every 3rd and 2nd arrow. */
export function boonText(boon: number, held: number): string {
  if (boon === Boon.KeenArrows && held > 0) {
    return `Every ${held === 1 ? "3rd" : "2nd"} arrow deals double damage`;
  }
  return BOON_CARDS[boon]?.text ?? "";
}

/** "Sharp x2, Fleet": what a hero has picked so far. */
export function boonList(boons: readonly number[]): string {
  return boons
    .flatMap((n, i) => (n > 0 ? [`${BOON_CARDS[i]?.name}${n > 1 ? ` x${n}` : ""}`] : []))
    .join(", ");
}
