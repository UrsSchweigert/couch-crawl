/** What the list of players above the game says. No Phaser, so it is tested in Node. */
import {
  HOST_SLOT,
  type HeroClassValue,
  type RosterEntry,
  type Signal,
} from "@couch-crawl/protocol";
import { LOOKS } from "./hudState";
import { PLIGHT_WORDS, type Plight } from "./plight";

export interface PartyMember {
  slot: number;
  heroClass: HeroClassValue;
  health: number;
  most: number;
  plight?: Plight | undefined;
}

export interface PartyLine {
  slot: number;
  name: string;
  /** Empty for somebody whose hero is not in the game. */
  role: string;
  /** What is wrong with them, in the place of the role: "BURRS". */
  plight: string;
  /** What they are calling, or empty. "help" goes before "here". */
  call: "" | "Rescue needed" | "To me!";
  own: boolean;
  /** The host of the kick-off: no hero, so nothing of one is shown. */
  host: boolean;
  /** Disconnected, and no bot plays the hero. */
  away: boolean;
  /** A bot plays the hero for them. */
  bot: boolean;
  down: boolean;
  /** In the voice chat, right now. */
  speaking: boolean;
  /** 0 to 1. */
  share: number;
  /** On the bar. */
  text: string;
}

/** Everybody with a hero, and those the roster still knows, in the order they joined. */
export function partyLines(
  heroes: readonly PartyMember[],
  roster: readonly RosterEntry[],
  ownSlot: number | undefined,
  nameOf: (slot: number) => string,
  speaking: ReadonlySet<number> = new Set(),
  calls: (slot: number, signal: Signal) => boolean = () => false,
): PartyLine[] {
  const slots = new Set([...heroes.map((h) => h.slot), ...roster.map((p) => p.slot)]);
  return [...slots]
    .sort((a, b) => a - b)
    .map((slot) => {
      const hero = heroes.find((h) => h.slot === slot);
      const entry = roster.find((p) => p.slot === slot);
      const bot = entry?.bot ?? false;
      const away = !bot && (entry?.away ?? false);
      const down = hero?.health === 0;
      return {
        slot,
        name: nameOf(slot),
        role: slot === HOST_SLOT ? "Host" : hero ? LOOKS[hero.heroClass].name : "",
        plight: hero?.plight && hero.health > 0 ? PLIGHT_WORDS[hero.plight] : "",
        call: calls(slot, "help") ? "Rescue needed" : calls(slot, "here") ? "To me!" : "",
        host: slot === HOST_SLOT,
        own: slot === ownSlot,
        away,
        bot,
        down,
        speaking: speaking.has(slot),
        share: hero ? Math.min(hero.health / Math.max(hero.most, 1), 1) : 0,
        text: [
          bot ? "bot" : away ? "away" : "",
          down ? "DOWN" : hero && !away ? `${hero.health} / ${hero.most}` : "",
        ]
          .filter(Boolean)
          .join(", "),
      };
    });
}
