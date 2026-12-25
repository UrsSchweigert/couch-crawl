/**
 * How the bots go about the quests: which cage, key or door is next, who stands where, and when it
 * is worth going back up for a door. They know which keys fit, as a party does that has read the
 * locks or tried them; a player has to be told by somebody.
 */
import {
  FIRST_KEY,
  KEYS_PER_PLACE,
  KEY_LIES,
  Quest,
  favourLate,
  isPair,
  stepOpen,
  TICK_RATE,
  nodeOf,
  questSpots,
  type Hero,
  type Point,
  type QuestSpot,
  type World,
} from "@couch-crawl/sim";

/** Something to do for a quest: where the party goes, and who stands where once it is there. */
export interface Chore extends Point {
  id: string;
  posts: (able: readonly Hero[]) => Map<number, Point>;
}

/** So long the party tries before it leaves a thing be. */
export const CHORE_TICKS = 120 * TICK_RATE;

/** So far from a key those stop who are not to take it. */
const KEEP_OFF = 90;

const on = (world: World, quest: number): boolean => (world.quests & (1 << quest)) !== 0;
const done = (world: World, quest: number, node: number): boolean =>
  (world.questDone[quest]! & (1 << node)) !== 0;
const placeOf = (world: World): number => Math.floor(((world.room.level ?? 1) - 1) / 3);
/** The two keys that fit this place's door. */
const pairOf = (world: World): [number, number] => {
  const first = placeOf(world) * KEYS_PER_PLACE;
  return [first, first + 1];
};
const turned = (world: World, spot: QuestSpot): number =>
  world.questLatch[questSpots(world.room).indexOf(spot)] ?? 0;

/** What can be done on this floor right now. */
export function chores(world: World): Chore[] {
  const spots = questSpots(world.room);
  const found: Chore[] = [];
  const add = (spot: QuestSpot, posts: Chore["posts"]): void => {
    found.push({ id: `${spot.quest} ${spot.node}`, x: spot.x, y: spot.y, posts });
  };
  const holders = pairOf(world).map((key) => world.keyHolder[key]!);
  spots.forEach((spot, i) => {
    const { quest, node, part } = spot;
    const { kind } = nodeOf(spot);
    const pair = isPair(nodeOf(spot));
    if (part > 0 || !on(world, quest) || done(world, quest, node)) return;
    const other = spots[i + 1];
    if (kind === "cage" || kind === "task") {
      if (kind === "cage" && world.cageKeys === 0) return;
      if (favourLate(quest, world.bossesBeaten)) return;
      if (!stepOpen(nodeOf(spot), world.questDone[quest]!)) return;
      add(spot, (able) => {
        const posts = new Map<number, Point>();
        able.forEach((hero, rank) => {
          const angle = rank * 2.4;
          const beside = { x: spot.x + Math.cos(angle) * 20, y: spot.y + Math.sin(angle) * 20 };
          // Alone one turns the winch first and then has time to run.
          const winch =
            pair && (able.length > 1 ? rank === 0 : turned(world, other!) < 4 * TICK_RATE);
          posts.set(hero.slot, winch ? other! : beside);
        });
        return posts;
      });
    } else if (kind === "key") {
      const key = node - FIRST_KEY;
      if (world.keyHolder[key] !== KEY_LIES || key % KEYS_PER_PLACE > 1) return;
      add(spot, (able) => {
        const free = able.find((h) => !holders.includes(h.slot)) ?? able[0];
        // The others keep off it: whoever stands on a key swaps theirs for it.
        return new Map(
          able.flatMap((hero): [number, Point][] => {
            if (hero === free) return [[hero.slot, spot]];
            const [dx, dy] = [hero.x - spot.x, hero.y - spot.y];
            const far = Math.hypot(dx, dy);
            if (far >= KEEP_OFF) return [];
            if (far > 45) return [[hero.slot, { x: hero.x, y: hero.y }]];
            // On it or next to it already, from a fight: step aside.
            const k = 60 / Math.max(far, 1);
            const aside = far < 1 ? { x: spot.x, y: spot.y + 60 } : undefined;
            return [[hero.slot, aside ?? { x: spot.x + dx * k, y: spot.y + dy * k }]];
          }),
        );
      });
    } else if (holders.every((slot) => slot >= 0)) {
      add(spot, (able) => {
        const posts = new Map<number, Point>();
        for (const { slot } of able) {
          if (slot === holders[0] && slot === holders[1]) {
            posts.set(slot, turned(world, other!) < 5 * TICK_RATE ? other! : spot);
          } else if (slot === holders[0]) posts.set(slot, spot);
          else if (slot === holders[1]) posts.set(slot, other!);
        }
        return posts;
      });
    }
  });
  return found;
}

/**
 * The last floor of a place, both keys in hand, and the door one floor up still shut. Only after
 * the boss: a floor that was not finished is full of fiends again when the party comes back.
 */
export function backForDoor(world: World): boolean {
  if (!on(world, Quest.Doors) || (world.room.level ?? 0) % 3 !== 0) return false;
  if (!world.exitOpen) return false;
  const open = done(world, Quest.Doors, placeOf(world));
  return !open && pairOf(world).every((key) => world.keyHolder[key]! >= 0);
}
