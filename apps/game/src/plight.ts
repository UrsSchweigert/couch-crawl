/**
 * What is wrong with a hero, in one word and one sentence: burrs, a dark lamp, poison, confusion,
 * the Supper bell over them, or slowed (docs/specs/ailments.md). No Phaser and no DOM, so it is tested in Node.
 */
import { HeroClass } from "@couch-crawl/protocol";
import {
  AILMENT_TICKS,
  Ailment,
  BELL_STILL_TICKS,
  BELL_TICKS,
  HELP_TICKS,
  Marked,
  TICK_RATE,
  needsFriend,
  treatable,
  underBell,
  type Arena,
} from "@couch-crawl/sim";
import { say } from "./keymap";

export type Plight = "bell" | "burrs" | "snuffed" | "poisoned" | "confused" | "slowed";

/** In the list of players and in the room; never the colour alone. */
export const PLIGHT_WORDS: Record<Plight, string> = {
  bell: "BELL",
  burrs: "BURRS",
  snuffed: "LAMP OUT",
  poisoned: "POISONED",
  confused: "CONFUSED",
  slowed: "SLOWED",
};
/** What R says to the others. */
const CALLS: Partial<Record<Plight, string>> = {
  bell: "The bell is on me! Get under it!",
  burrs: "I have burrs! Stand by me!",
  snuffed: "My lamp is out! Stand by me!",
  poisoned: "I am poisoned! Heal me!",
  confused: "I walk backwards! Stand by me!",
};
/** `healing`: whoever reads it can heal. Nobody else is asked to, since they could not. */
export const callText = (plight: Plight | undefined, healing: boolean): string =>
  (plight && (plight !== "poisoned" || healing) && CALLS[plight]) || "Rescue needed!";

export interface Sufferer {
  slot: number;
  x: number;
  y: number;
  health: number;
  heroClass?: number;
  ailment?: number | undefined;
  helped?: boolean | undefined;
  slowed?: boolean | undefined;
}

/** The bell as it hangs: over whom, and how many of how many stand under it. */
export interface BellSight {
  id: number;
  slot: number;
  x: number;
  y: number;
  fuse: number;
  inside: number;
  needed: number;
}

export function bellSight(
  shots: readonly {
    id: number;
    x: number;
    y: number;
    fuse: number;
    kind?: number;
    slot?: number;
  }[],
  heroes: readonly Sufferer[],
  arena?: Arena,
): BellSight | undefined {
  const bell = shots.find((shot) => shot.kind === Marked.Bell);
  if (!bell || bell.slot === undefined) return undefined;
  const { id, x, y, fuse, slot } = bell;
  const { inside, needed } = underBell({ slot, x, y }, heroes, arena);
  return { id, slot, x, y, fuse, inside: inside.length, needed };
}

export function plightOf(hero: Sufferer, bell?: BellSight): Plight | undefined {
  if (hero.health <= 0) return undefined;
  if (bell?.slot === hero.slot) return "bell";
  return BY_AILMENT[hero.ailment ?? 0] ?? (hero.slowed ? "slowed" : undefined);
}
const BY_AILMENT: Record<number, Plight> = {
  [Ailment.Burrs]: "burrs",
  [Ailment.Snuffed]: "snuffed",
  [Ailment.Poisoned]: "poisoned",
  [Ailment.Confused]: "confused",
};
/** On the card: what it is, and what to do about it. */
const OWN: Partial<Record<Plight, string>> = {
  burrs: "Burrs! Stand by a friend",
  snuffed: "Your lamp is out! Stand by a friend",
  confused: "Confused! You walk backwards",
};

/** What there is against the own poison right now. */
export interface Antidotes {
  /** The potion can be drunk. */
  potion: boolean;
  /** Somebody else in the party is a Cleric on their feet, whom a player or a bot plays. */
  cleric: boolean;
}

/** Only what is true at this moment. */
function againstPoison(own: Sufferer, { potion, cleric }: Antidotes): string {
  if (potion) return say("Poisoned! Drink ({potion})");
  if (own.heroClass === HeroClass.Cleric) return say("Poisoned! Heal yourself ({skill1})");
  return cleric ? "Poisoned! Find a Cleric" : "Poisoned! It wears off";
}

/** Poison is for a Cleric alone: nobody else is told of what they can do nothing about. */
const canHelp = (own: Sufferer, ailment: number): boolean =>
  needsFriend({ ailment }) || (own.heroClass === HeroClass.Cleric && treatable({ ailment }));

export interface PlightCard {
  plight: Plight;
  text: string;
  /** 0 to 1: time left, or how far the help is. None: no bar. */
  share?: number;
}

/** So near somebody one is told how to help them. */
export const TELL_RANGE = 150;
/** The bell is told to those who can still get there. */
const BELL_RANGE = 600;

/**
 * The card over the own skills: the bell first, since it is the most urgent, then the own ailment,
 * then a friend's, then the slow. `ticksLeft` is of the own ailment, `helpOf` how far (0 to 1) the
 * help for a hero is.
 */
export function plightCard(
  own: Sufferer | undefined,
  heroes: readonly Sufferer[],
  bell: BellSight | undefined,
  ticksLeft: number,
  helpOf: (slot: number) => number,
  nameOf: (slot: number) => string,
  antidotes: Antidotes,
): PlightCard | undefined {
  if (!own || own.health <= 0) return undefined;
  if (bell) {
    const share = Math.min(bell.fuse / BELL_TICKS, 1);
    const count = `${Math.min(bell.inside, bell.needed)} of ${bell.needed}`;
    if (bell.slot === own.slot) {
      // It has followed them so far; now it stands still.
      const stays = bell.fuse <= BELL_STILL_TICKS;
      const what = stays ? "Stay in the ring!" : "Bell on you! Call everybody in:";
      return { plight: "bell", share, text: `${what} ${count}` };
    }
    if (Math.hypot(bell.x - own.x, bell.y - own.y) <= BELL_RANGE) {
      const text = `Get under the bell with ${nameOf(bell.slot)}: ${count}`;
      return { plight: "bell", share, text };
    }
  }
  const mine = plightOf(own);
  const text = mine === "poisoned" ? againstPoison(own, antidotes) : mine && OWN[mine];
  if (mine && text) {
    const share = Math.min(Math.max(ticksLeft / AILMENT_TICKS[own.ailment!]!, 0), 1);
    return { plight: mine, share, text };
  }
  const away = (h: Sufferer): number => Math.hypot(h.x - own.x, h.y - own.y);
  const [friend] = heroes
    .filter((h) => h.slot !== own.slot && h.health > 0 && away(h) <= TELL_RANGE)
    .filter((h) => canHelp(own, h.ailment ?? 0))
    .sort((a, b) => away(a) - away(b));
  if (friend) {
    const name = nameOf(friend.slot);
    if (friend.ailment === Ailment.Poisoned) {
      return { plight: "poisoned", text: `Heal ${name} of the poison` };
    }
    const text = `Stand by ${name} to help`;
    return { plight: plightOf(friend)!, share: helpOf(friend.slot), text };
  }
  if (mine === "slowed") return { plight: "slowed", text: "Slowed! It wears off" };
  return undefined;
}

const HELP_MS = (HELP_TICKS / TICK_RATE) * 1000;

/** How far the help for each hero is: the server only says that somebody is there. */
export class HelpProgress {
  private readonly ms = new Map<number, number>();

  /** Once per drawn frame. */
  update(heroes: readonly Sufferer[], elapsed: number): void {
    const seen = new Set<number>();
    for (const { slot, ailment, helped } of heroes) {
      if (!ailment) continue;
      seen.add(slot);
      const next = (this.ms.get(slot) ?? 0) + (helped ? elapsed : -elapsed);
      this.ms.set(slot, Math.min(Math.max(next, 0), HELP_MS));
    }
    for (const slot of this.ms.keys()) if (!seen.has(slot)) this.ms.delete(slot);
  }

  of(slot: number): number {
    return (this.ms.get(slot) ?? 0) / HELP_MS;
  }
}
