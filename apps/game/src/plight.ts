/**
 * What is wrong with a hero, in one word and one sentence: burrs, a dark lamp, the Supper bell over
 * them, or slowed (docs/specs/ailments.md). No Phaser and no DOM, so it is tested in Node.
 */
import {
  AILMENT_TICKS,
  Ailment,
  BELL_STILL_TICKS,
  BELL_TICKS,
  HELP_TICKS,
  Marked,
  TICK_RATE,
  underBell,
  type Arena,
} from "@couch-crawl/sim";

export type Plight = "bell" | "burrs" | "snuffed" | "slowed";

/** In the list of players and in the room; never the colour alone. */
export const PLIGHT_WORDS: Record<Plight, string> = {
  bell: "BELL",
  burrs: "BURRS",
  snuffed: "LAMP OUT",
  slowed: "SLOWED",
};
/** What R says to the others. */
const CALLS: Partial<Record<Plight, string>> = {
  bell: "The bell is on me! Get under it!",
  burrs: "I have burrs! Stand by me!",
  snuffed: "My lamp is out! Stand by me!",
};
export const callText = (plight: Plight | undefined): string =>
  (plight && CALLS[plight]) ?? "Rescue needed!";

export interface Sufferer {
  slot: number;
  x: number;
  y: number;
  health: number;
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
  if (hero.ailment === Ailment.Burrs) return "burrs";
  if (hero.ailment === Ailment.Snuffed) return "snuffed";
  return hero.slowed ? "slowed" : undefined;
}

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
  if (mine === "burrs" || mine === "snuffed") {
    const share = Math.min(Math.max(ticksLeft / AILMENT_TICKS[own.ailment!]!, 0), 1);
    const what = mine === "burrs" ? "Burrs!" : "Your lamp is out!";
    return { plight: mine, share, text: `${what} Stand by a friend` };
  }
  const away = (h: Sufferer): number => Math.hypot(h.x - own.x, h.y - own.y);
  const [friend] = heroes
    .filter((h) => h.slot !== own.slot && h.health > 0 && h.ailment && away(h) <= TELL_RANGE)
    .sort((a, b) => away(a) - away(b));
  if (friend) {
    const text = `Stand by ${nameOf(friend.slot)} to help`;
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
