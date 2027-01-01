/**
 * Quests the team lead can switch on: things on the floors that are used by standing by them, and
 * what the party has done of them. They are never in the way of the stairs. The design is in
 * docs/specs/quests.md, the words are in apps/game.
 */
import { NO_QUESTS, type QuestState } from "@couch-crawl/protocol";
import { PICKUP_RANGE, STAIR_GATHER, TICK_RATE } from "./constants";
import { leaveGear } from "./gear";
import { Rng, shuffled } from "./rng";
import { distanceMap, inArena, lineOfSight, type Point, type Room } from "./room";
import type { Hero, World } from "./world";

/** By number, as they are sent; `World.quests` has one bit for each. */
export const Quest = { Fifty: 0, Doors: 1, Afternoons: 2, Table: 3, Race: 4, Card: 5 } as const;
export type QuestValue = (typeof Quest)[keyof typeof Quest];

export interface QuestNode {
  /** `task`: a step of the King's Staff (docs/specs/story.md). */
  kind: "cage" | "door" | "key" | "task";
  /** Left out where the run's seed decides. */
  floor?: number;
  /** Ticks with one hero there; for a key only with another one in hand. */
  work: number;
  /** What has to be held or turned as well; `party`: more than half of all have to be there. */
  partner: "none" | "winch" | "lock" | "hold" | "party";
  prisoners: number;
  /** The least rarity of the gear in it for everybody; 0: none. */
  reward: number;
  /** One bit for every node of which one has to be done first; left out: none. */
  needs?: number;
}

const TASK = { kind: "task", prisoners: 0, reward: 0 } as const;
const CAGE = { kind: "cage", work: 180, reward: 0 } as const;
const DOOR = { kind: "door", work: 120, partner: "lock", prisoners: 0 } as const;
const PLACES = 3;
/** On another key so long, and it is swapped for the one in hand: nobody loses theirs in passing. */
const SWAP_TICKS = TICK_RATE;
/** Nobody swaps keys with a fiend so close: keys lie where packs stand, and people fight there. */
const SWAP_PEACE = 320;
/** Keys to the sealed doors that lie in each place. The first two of them fit. */
export const KEYS_PER_PLACE = 4;
export const DOOR_KEYS = PLACES * KEYS_PER_PLACE;

export const QUESTS: readonly { id: string; nodes: readonly QuestNode[] }[] = [
  {
    id: "fifty",
    // On every floor a plain cage and one with a winch.
    nodes: Array.from({ length: 18 }, (_, i): QuestNode => {
      const floor = Math.floor(i / 2) + 1;
      return i % 2 === 0
        ? { ...CAGE, floor, partner: "none", prisoners: 2 }
        : { ...CAGE, floor, partner: "winch", prisoners: floor === 9 ? 8 : 3 };
    }),
  },
  {
    id: "doors",
    nodes: [
      { ...DOOR, floor: 2, reward: 3 },
      { ...DOOR, floor: 5, reward: 3 },
      { ...DOOR, floor: 8, reward: 4 },
      ...Array.from({ length: DOOR_KEYS }, (): QuestNode => {
        return { kind: "key", work: SWAP_TICKS, partner: "none", prisoners: 0, reward: 0 };
      }),
    ],
  },
  {
    // Old Clapper's: the duty roster, the practice bells, the great sock.
    id: "afternoons",
    nodes: [
      { ...TASK, floor: 1, work: 90, partner: "none" },
      { ...TASK, floor: 2, work: 120, partner: "hold" },
      { ...TASK, floor: 3, work: 180, partner: "hold", needs: 0b011 },
    ],
  },
  {
    // Mother Morel's, A Place at the Table: the salt sack, the great onion, the soup.
    id: "table",
    nodes: [
      { ...TASK, floor: 4, work: 120, partner: "none" },
      { ...TASK, floor: 5, work: 180, partner: "hold" },
      { ...TASK, floor: 6, work: 180, partner: "hold", needs: 0b011 },
    ],
  },
  {
    // The Hog's, Second Place: the scoreboard, the old race, the first prize.
    id: "race",
    nodes: [
      { ...TASK, floor: 7, work: 120, partner: "none" },
      { ...TASK, floor: 8, work: 120, partner: "hold" },
      { ...TASK, floor: 9, work: 180, partner: "hold", needs: 0b011 },
    ],
  },
  {
    // The King's, The Thank-You Card: three of his lamps, then the card.
    id: "card",
    nodes: [
      { ...TASK, floor: 1, work: 120, partner: "none" },
      { ...TASK, floor: 4, work: 120, partner: "hold" },
      { ...TASK, floor: 7, work: 120, partner: "none" },
      { ...TASK, floor: 9, work: 180, partner: "party", needs: 0b0111 },
    ],
  },
];
/** The quests of the King's Staff are this one and those after it, in the order of the bosses. */
export const FIRST_STAFF = Quest.Afternoons;
/** One bit for each of them: the team lead has one tick for all. */
export const STAFF = ((1 << QUESTS.length) - 1) & ~((1 << FIRST_STAFF) - 1);
/** By their names; `staff` stands for all of the King's Staff. */
export const questMask = (ids: readonly string[]): number =>
  QUESTS.reduce(
    (mask, { id }, i) => (ids.includes(id) ? mask | (1 << i) : mask),
    ids.includes("staff") ? STAFF : 0,
  );
/** The keys come after the doors in the list of nodes. */
export const FIRST_KEY = PLACES;
export const CAGES = QUESTS[Quest.Fifty]!.nodes.length;
export const PRISONERS = 50;
/** `World.keyHolder`: it lies where it was found, or its door is open. Else it is a slot. */
export const KEY_LIES = -1;
export const KEY_USED = -2;

/** So close to it a hero uses a cage, a winch or a lock. */
export const QUEST_RANGE = 48;
/** So close to the card everybody has to be for it. */
export const PARTY_RANGE = STAIR_GATHER;
/** From a cage to its winch, and from one lock to the other: too far for one hero. */
export const PARTNER_AWAY = 120;
/** So long a winch stays up, and a lock turned, for a hero who is alone. */
export const LATCH_TICKS = 10 * TICK_RATE;
const MOST_HANDS = 3;
const GIFT_GOLD = 2;
const DOOR_GOLD = 20;
/** For each hero, with the last step of one of the King's Staff. */
const FAVOUR_GOLD = 20;
/** Gear for the last cage: epic. */
const FIFTY_REWARD = 4;
/** Moon, Leaf, Star, Fish, Bell and Snail. */
export const MARK_COUNT = 6;

const QUEST_SALT = 0x51e57;

export const nodeOf = (at: { quest: number; node: number }): QuestNode =>
  QUESTS[at.quest]!.nodes[at.node]!;

/** It has a second spot, 120 from the first. */
export const isPair = ({ partner }: QuestNode): boolean =>
  partner !== "none" && partner !== "party";
/** How close one has to stand to it. */
export const rangeOf = ({ partner }: QuestNode): number =>
  partner === "party" ? PARTY_RANGE : QUEST_RANGE;
/** Of so many who stand and are steered, how many have to be there: more than half. */
export const partyNeeds = (able: number): number => Math.floor(able / 2) + 1;

export interface QuestSpot extends Point {
  quest: QuestValue;
  node: number;
  /** 0: the cage, the key, the first lock or the step; 1: the winch, the second lock or the hold. */
  part: number;
}

export interface PlaceKeys {
  /** The marks of its four keys; those of the locks are the first two. */
  marks: number[];
  /** On which floor each lies. */
  floors: number[];
}

/** The keys of a place, 0 to 2. `run`: the seed of the run, which is that of a floor less its level. */
export function placeKeys(run: number, place: number): PlaceKeys {
  const rng = new Rng((run ^ QUEST_SALT) + place * 0x9e37);
  const marks = shuffled(
    rng,
    Array.from({ length: MARK_COUNT }, (_, i) => i),
  ).slice(0, KEYS_PER_PLACE);
  const first = place * 3 + 1;
  const floors = marks.map(() => first + rng.int(0, 2));
  // The door is on the middle floor: at least one key there, and at least one is not.
  const here = rng.int(0, KEYS_PER_PLACE - 1);
  floors[here] = first + 1;
  floors[(here + rng.int(1, KEYS_PER_PLACE - 1)) % KEYS_PER_PLACE] = first + 2 * rng.int(0, 1);
  return { marks, floors };
}

const runSeed = (room: Room): number => ((room.seed ?? 0) - (room.level ?? 0)) >>> 0;
/** The place of a dungeon floor. */
const placeAt = (room: Room): number => Math.floor(((room.level ?? 1) - 1) / 3);

/** The mark of a key, or of a lock by its part. */
export function markOf(room: Room, { node, part }: Pick<QuestSpot, "node" | "part">): number {
  const key = node < FIRST_KEY ? node * KEYS_PER_PLACE + part : node - FIRST_KEY;
  return keyMark(room, key);
}
export const keyMark = (room: Room, key: number): number =>
  placeKeys(runSeed(room), Math.floor(key / KEYS_PER_PLACE)).marks[key % KEYS_PER_PLACE]!;

/** A floor's spots never change, and they are asked for in every tick. */
const known = new WeakMap<Room, readonly QuestSpot[]>();

/**
 * Where the things of all quests are on this floor, whether they are switched on or not. Each has
 * a chamber of its own; those two together stand one after the other in the list.
 */
export function questSpots(room: Room): readonly QuestSpot[] {
  let spots = known.get(room);
  if (!spots) known.set(room, (spots = layOut(room)));
  return spots;
}

/** What can be walked to from the stairs without waking the boss. */
function beforeBoss(room: Room): (at: Point) => boolean {
  const { arena, columns, tile, spawn, solid } = room;
  if (!arena) return () => true;
  const centre = (i: number): number => (i + 0.5) * tile;
  const shut = solid.map(
    (wall, i) =>
      wall || inArena(arena, { x: centre(i % columns), y: centre(Math.floor(i / columns)) }),
  );
  const steps = distanceMap({ ...room, solid: shut }, spawn);
  return ({ x, y }) => steps[Math.floor(y / tile) * columns + Math.floor(x / tile)]! >= 0;
}

function layOut(room: Room): QuestSpot[] {
  const { seed, level = 0, packs, exit, traps, containers } = room;
  // Below the last boss there are none: all of them belong to the three places above.
  if (seed === undefined || level < 1 || level > PLACES * 3 || packs.length === 0) return [];
  const free = shuffled(
    new Rng(seed ^ QUEST_SALT),
    packs
      .filter((p) => p.x !== exit?.x || p.y !== exit.y)
      // The secret has a chamber to itself.
      .filter((p) => p.x !== room.secret?.chamber.x || p.y !== room.secret.chamber.y)
      .map(({ x, y }) => ({ x, y })),
  );
  const beside = (p: Point): Point => ({ x: p.x + PARTNER_AWAY, y: p.y });
  // Nobody should have to stand on a trap, or look for a lock behind a barrel or a wall.
  const clear = (p: Point): boolean =>
    [...traps, ...containers].every((o) => Math.hypot(o.x - p.x, o.y - p.y) > QUEST_RANGE);
  const plain: Room = { ...room, solid: room.walls as boolean[] };
  // A favour behind the arena would always come too late.
  const early = beforeBoss(plain);
  const spots: QuestSpot[] = [];
  const put = (quest: QuestValue, node: number): void => {
    const pair = isPair(nodeOf({ quest, node }));
    const good = free.findIndex(
      (p) =>
        (quest < FIRST_STAFF || early(p)) &&
        clear(p) &&
        (!pair || (clear(beside(p)) && lineOfSight(plain, p, beside(p)))),
    );
    const [at] = free.splice(Math.max(good, 0), 1);
    if (!at) return;
    spots.push({ quest, node, part: 0, ...at });
    if (pair) spots.push({ quest, node, part: 1, ...beside(at) });
  };
  const deal = (staff: boolean): void =>
    QUESTS.forEach(({ nodes }, quest) =>
      nodes.forEach(({ floor }, node) => {
        if (floor === level && quest >= FIRST_STAFF === staff) put(quest as QuestValue, node);
      }),
    );
  deal(false);
  const place = placeAt(room);
  placeKeys(runSeed(room), place).floors.forEach((floor, i) => {
    if (floor === level) put(Quest.Doors, FIRST_KEY + place * KEYS_PER_PLACE + i);
  });
  // Last, so that cages, doors and keys are where they were before there were these.
  deal(true);
  return spots;
}

const bits = (mask: number): number => {
  let count = 0;
  for (let left = mask; left > 0; left &= left - 1) count++;
  return count;
};

const runs = (world: World, quest: number): boolean => (world.quests & (1 << quest)) !== 0;
const isDone = (world: World, quest: number, node: number): boolean =>
  (world.questDone[quest]! & (1 << node)) !== 0;

/** The bits of what a step needs, one of which is enough, are there or none is asked for. */
export const stepOpen = ({ needs = 0 }: QuestNode, done: number): boolean =>
  needs === 0 || (needs & done) !== 0;
/** A favour is for a boss, and too late once that one has fallen. */
export const favourLate = (quest: number, bossesBeaten: number): boolean =>
  quest >= FIRST_STAFF && bossesBeaten > quest - FIRST_STAFF;
/** The last step brings the favour, whatever was left out before it. */
export const favourDone = (quest: number, done: number): boolean =>
  (done & (1 << (QUESTS[quest]!.nodes.length - 1))) !== 0;
/** Whether the party has done this boss, 1 for the first, the favour that makes it kinder. */
export function favour(world: World, boss: number): boolean {
  const quest = FIRST_STAFF + boss - 1;
  return quest < QUESTS.length && runs(world, quest) && favourDone(quest, world.questDone[quest]!);
}

/** How many prisoners these cages held, one bit for each. */
export const freed = (cages: number): number =>
  QUESTS[Quest.Fifty]!.nodes.reduce(
    (sum, { prisoners }, i) => (cages & (1 << i) ? sum + prisoners : sum),
    0,
  );

/** There are more closed cages than keys, and the party is still on the floors that have any. */
const keysWanted = (world: World): boolean =>
  runs(world, Quest.Fifty) &&
  onFloors(world) &&
  world.cageKeys + bits(world.questDone[Quest.Fifty]!) < CAGES;

/** An elite has fallen: it had a key, while any is still needed. */
export function questElite(world: World): void {
  if (keysWanted(world)) world.cageKeys++;
}

/** Another floor: half-done work is lost, everything else stays. */
export function enterQuests(world: World): void {
  world.questWork = [];
  world.questLatch = [];
  world.giftGold = 0;
}

/** Those freed since the last camp have left something by the fire. */
export function payGifts(world: World): void {
  const heroes = world.heroes.filter((h) => h !== undefined).length;
  world.giftGold = world.gifts * GIFT_GOLD * heroes;
  world.gold += world.giftGold;
  world.gifts = 0;
}

/** A gear piece for everybody, wherever they are: it flies to them after a while. */
function presents(world: World, at: Point, least: number): void {
  for (const hero of world.heroes) if (hero) leaveGear(world, hero, at, least);
}

/** Once per tick, after the heroes have moved. */
export function stepQuests(world: World): void {
  if (!world.quests) return;
  // Downed heroes and those nobody steers do nothing.
  const able = world.heroes.filter((h): h is Hero => !!h && h.health > 0 && !h.away);
  const spots = questSpots(world.room);
  if (runs(world, Quest.Doors)) stepKeys(world, able, spots);
  const alone = able.length === 1;
  const by = (spot: Point): Hero[] =>
    able.filter(
      (h) =>
        Math.hypot(h.x - spot.x, h.y - spot.y) <= QUEST_RANGE && lineOfSight(world.room, h, spot),
    );
  /** Whether a winch or lock is turned: while somebody sees to it, and alone a while longer. */
  const turned = (i: number, held: boolean): boolean => {
    const left = world.questLatch[i] ?? 0;
    const now = held ? LATCH_TICKS : alone ? Math.max(left - 1, 0) : 0;
    world.questLatch[i] = now;
    return now > 0;
  };
  spots.forEach((spot, i) => {
    const { quest, node, part } = spot;
    const { kind, work, partner, prisoners, reward } = nodeOf(spot);
    if (part > 0 || kind === "key" || !runs(world, quest) || isDone(world, quest, node)) return;
    if (favourLate(quest, world.bossesBeaten)) {
      world.questWork[i] = 0;
      if (isPair(nodeOf(spot))) world.questLatch[i + 1] = 0;
      return;
    }
    let hands: number;
    if (partner === "party") {
      const near = able.filter((h) => Math.hypot(h.x - spot.x, h.y - spot.y) <= PARTY_RANGE);
      const open = stepOpen(nodeOf(spot), world.questDone[quest]!);
      hands = open && near.length > 0 && near.length >= partyNeeds(able.length) ? 1 : 0;
    } else if (kind === "cage" || kind === "task") {
      const up = partner === "none" || turned(i + 1, by(spots[i + 1]!).length > 0);
      const open =
        kind === "cage" ? world.cageKeys > 0 : stepOpen(nodeOf(spot), world.questDone[quest]!);
      hands = up && open ? Math.min(by(spot).length, MOST_HANDS) : 0;
    } else {
      const fits = [0, 1].map((lock) => {
        const holder = world.keyHolder[node * KEYS_PER_PLACE + lock];
        return turned(
          i + lock,
          by(spots[i + lock]!).some((h) => h.slot === holder),
        );
      });
      hands = fits.every(Boolean) ? 1 : 0;
    }
    const filled = Math.max((world.questWork[i] ?? 0) + (hands || -1), 0);
    world.questWork[i] = filled;
    if (filled < work) return;
    world.questWork[i] = 0;
    world.questDone[quest]! |= 1 << node;
    if (kind === "cage") {
      world.cageKeys--;
      world.gifts += prisoners;
      if (freed(world.questDone[quest]!) === PRISONERS) presents(world, spot, FIFTY_REWARD);
      return;
    }
    if (kind === "task") {
      if (favourDone(quest, world.questDone[quest]!)) {
        world.gold += FAVOUR_GOLD * world.heroes.filter((h) => h !== undefined).length;
      }
      return;
    }
    for (let key = 0; key < KEYS_PER_PLACE; key++) {
      world.keyHolder[node * KEYS_PER_PLACE + key] = KEY_USED;
    }
    world.gold += DOOR_GOLD * world.heroes.filter((h) => h !== undefined).length;
    presents(world, spot, reward);
  });
}

/** Who has which of the keys to the sealed doors: one each, but any number for a hero alone. */
function stepKeys(world: World, able: readonly Hero[], spots: readonly QuestSpot[]): void {
  const { keyHolder, heroes } = world;
  const alone = able.length === 1;
  const held = (slot: number): number[] => keyHolder.flatMap((s, key) => (s === slot ? [key] : []));
  const empty = (list: readonly (Hero | undefined)[]): Hero | undefined =>
    list.find((h) => h && !h.away && held(h.slot).length === 0);

  keyHolder.forEach((slot, key) => {
    if (slot < 0 || (heroes[slot] && !heroes[slot].away)) return;
    keyHolder[key] = (empty(heroes) ?? (alone ? able[0] : undefined))?.slot ?? KEY_LIES;
  });

  // No longer alone: the others take over what one had gathered, those that fit first.
  if (able.length > 1) {
    const door = placeAt(world.room);
    const fits = (key: number): boolean =>
      Math.floor(key / KEYS_PER_PLACE) === door && key % KEYS_PER_PLACE < 2;
    for (const hero of able) {
      const [, ...more] = held(hero.slot).sort((a, b) => Number(fits(b)) - Number(fits(a)));
      for (const key of more) {
        const useless = able.find((h) => h !== hero && !held(h.slot).some(fits));
        const next = empty(able) ?? (fits(key) ? useless : undefined);
        if (next) for (const old of held(next.slot)) keyHolder[old] = KEY_LIES;
        keyHolder[key] = next?.slot ?? KEY_LIES;
      }
    }
  }

  for (const [i, { quest, node, x, y }] of spots.entries()) {
    const key = node - FIRST_KEY;
    if (quest !== Quest.Doors || key < 0) continue;
    const near = able.filter((h) => Math.hypot(h.x - x, h.y - y) <= PICKUP_RANGE);
    const lies = keyHolder[key] === KEY_LIES;
    const fight = world.enemies.some(
      (e) => e.health > 0 && Math.hypot(e.x - x, e.y - y) <= SWAP_PEACE,
    );
    const filled = lies && near.length > 0 && !fight ? (world.questWork[i] ?? 0) + 1 : 0;
    const taker = empty(near) ?? (alone || filled >= SWAP_TICKS ? near[0] : undefined);
    world.questWork[i] = taker ? 0 : filled;
    if (!lies || !taker) continue;
    // The one they had is back where it lay.
    if (!alone) for (const old of held(taker.slot)) keyHolder[old] = KEY_LIES;
    keyHolder[key] = taker.slot;
  }
}

/** The merchant's spare key: only while a cage has none, and where there are cages. */
export const canBuyKey = (world: World): boolean => keysWanted(world);

/** Her rubbing of this place's door: once, while the door is shut. */
export const canBuyRubbing = (world: World): boolean => {
  const place = placeAt(world.room);
  return (
    runs(world, Quest.Doors) &&
    onFloors(world) &&
    !isDone(world, Quest.Doors, place) &&
    (world.rubbed & (1 << place)) === 0
  );
};
export const buyRubbing = (world: World): void => void (world.rubbed |= 1 << placeAt(world.room));
const onFloors = ({ room }: World): boolean => (room.level ?? 0) >= 1 && placeAt(room) < PLACES;

/** For the end of the run: what was done of each quest, and how much there was. */
export function questResults(world: World): [quest: number, done: number, total: number][] {
  const results: [number, number, number][] = [];
  const [cages, doors] = world.questDone;
  if (runs(world, Quest.Fifty)) results.push([Quest.Fifty, freed(cages), PRISONERS]);
  if (runs(world, Quest.Doors)) results.push([Quest.Doors, bits(doors), PLACES]);
  for (let quest = FIRST_STAFF; quest < QUESTS.length; quest++) {
    if (!runs(world, quest)) continue;
    results.push([quest, favourDone(quest, world.questDone[quest]) ? 1 : 0, 1]);
  }
  return results;
}

/** The elites of a floor that still have a key with them, by index of its packs. */
export const elitesWithKeys = (
  world: World,
  { packs }: Room,
  spawned: readonly boolean[],
): number[] =>
  keysWanted(world) ? packs.flatMap((p, i) => (p.elite && !spawned[i] ? [i] : [])) : [];

/** What the players are shown of all this; the server sends it. */
export function questState(world: World): QuestState {
  if (!world.quests) return NO_QUESTS;
  const spots = questSpots(world.room);
  const tenths = (part: number, whole: number): number => Math.ceil((10 * part) / whole);
  return {
    active: world.quests,
    done: [...world.questDone],
    work: spots.flatMap((spot, i): QuestState["work"] => {
      const left = world.questWork[i] ?? 0;
      return left > 0 ? [[spot.quest, spot.node, tenths(left, nodeOf(spot).work)]] : [];
    }),
    turned: spots.flatMap(({ quest, node, part }, i): QuestState["turned"] => {
      const left = isDone(world, quest, node) ? 0 : (world.questLatch[i] ?? 0);
      return left > 0 ? [[quest, node, part, tenths(left, LATCH_TICKS)]] : [];
    }),
    cageKeys: world.cageKeys,
    keyHolder: runs(world, Quest.Doors) ? [...world.keyHolder] : [],
    elitesAhead: elitesWithKeys(world, world.room, world.packsSpawned),
    gift: world.giftGold,
    rubbed: world.rubbed,
  };
}
