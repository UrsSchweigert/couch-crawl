/**
 * The exact moment of a run as plain data, for a game that can be closed at any time: the whole
 * world between two ticks, and the same world again. Played on with the same inputs it goes as if it
 * had never stopped. `checkpoint.ts` keeps only what a party takes to another floor.
 *
 * The floor itself is not in it but what it is generated from, with a number that tells whether this
 * version of the game still generates the same one. The design is in docs/specs/run.md, "A run saved at any moment".
 */
import { MAX_PLAYERS, isHeroClass } from "@couch-crawl/protocol";
import { Ailment, ALL_HAZARDS } from "./ailments";
import { Missile, type Bolt, type Zone } from "./bolts";
import { BOONS_BEFORE, BOON_COUNT, BOON_STACKS, OFFER_SIZE, withNewBoons } from "./boons";
import { MAX_INTERVENTIONS, isBoss, type Boss } from "./bosses";
import type { Chest } from "./chests";
import { POTIONS_AT_START, POTIONS_MOST } from "./abilities";
import { Action, BURN_TICKS, DANCE_TICKS, MEND_TICKS, QUICK_TICKS, RESOURCE_MAX } from "./classes";
import { openDoor } from "./doors";
import { EnemyState, EnemyType, type Enemy, type Shot } from "./enemies";
import { EXPLORE_CELL, exploreColumns } from "./explore";
import { generateFloor } from "./floor";
import { MOST_RARITY } from "./gear";
import type { Ghost } from "./ghost";
import { PLATES, PUZZLES, PlateLook, type Ember, type Hall, type Plate } from "./king";
import { DropKind, TrapPhase, type Drop, type TrapState } from "./loot";
import { Ware, type Proposal, type Purchase } from "./merchant";
import { DOOR_KEYS, KEY_USED, QUESTS } from "./quests";
import { Difficulty } from "./recovery";
import { Rng } from "./rng";
import { openSecret, type Room } from "./room";
import {
  CASTING_HALL,
  FINAL_FLOOR,
  RunResult,
  beyond,
  isFloor,
  kingBeaten,
  type HeroStats,
} from "./run";
import type { SecretState } from "./secrets";
import { SHRINE_SPOTS, Shrine } from "./shrines";
import { maxHealth } from "./strength";
import type { Hero, Movable, World } from "./world";

/**
 * Goes up with every change after which an older save would be read wrongly without looking so. Older
 * formats that can be said in the words of this one are still read (`inWordsOfNow`):
 *
 * 1. One boss at most, as `boss`.
 * 2. `bosses`, a list.
 * 3. `interventionsTogether`, for several bosses in one arena.
 * 4. `floorMaps`, the maps bought from the floorkeeper.
 * 5. What a Mend still gives, by hero; the ring of a solved secret; the chests with names.
 * 6. Five skills instead of three, the potions a hero carries, and what the new skills leave on heroes
 *    and fiends.
 * 7. Which heroes are the computer's own (`helper`).
 * 8. The Battlemage and the Rogue: what they leave on heroes and fiends, and their boons.
 */
export const WORLD_FORMAT = 8;

/** What `packWorld` makes: nothing but numbers, strings, booleans, null, lists and records. */
export interface PackedWorld {
  format: number;
  /** Of `body`, against data that was cut off or changed by accident. */
  check: number;
  body: {
    floor: {
      seed: number;
      level: number;
      /** The hollow wall of its secret has fallen in. */
      opened: boolean;
      /** What `floorPrint` said of it. */
      print: number;
    };
    rng: number;
    /** The squares seen (`writeSquares`). */
    explored: string;
    /** The same of the floors the party has left. With a level only: it is back there. */
    before: { level: number; print?: number; explored?: string }[];
    /** Everything else of the world by its own names. */
    world: Record<string, unknown>;
  };
}

/** FNV-1a. */
function hashText(text: string, from = 0x811c9dc5): number {
  let hash = from;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

/** Only its doors ever change, and they are not part of it; it takes longer than all the rest. */
const known = new WeakMap<Room, number>();

/** An arena with one boss as it was written when there was never more, or every old save is refused. */
function printed(arena: Room["arena"]): unknown {
  if (arena?.bosses.length !== 1) return arena;
  const { bosses, ...rest } = arena;
  return { ...rest, boss: bosses[0] };
}

/** The same for a floor whatever has been opened in it, and another one if anything else differs. */
function floorPrint(room: Room): number {
  let print = known.get(room);
  if (print === undefined) {
    const { walls, secret, slag } = room;
    const rest = {
      ...{ ...room, solid: undefined, walls: undefined, slag: undefined },
      arena: printed(room.arena),
    };
    const pale = new Set(secret?.cells);
    const shut = walls
      .map((wall, cell) => (slag?.[cell] ? "~" : wall || pale.has(cell) ? "#" : "."))
      .join("");
    known.set(room, (print = hashText(shut, hashText(JSON.stringify(rest)))));
  }
  return print;
}

/** Another floor of the same run: its seed is the run's and its level, as `resetRoom` has it. */
const floorOf = (room: Room, level: number): Room =>
  generateFloor((room.seed! + level - room.level!) >>> 0, level);

/** By the squares seen of a floor, its print: or every save would generate all floors anew. */
const prints = new WeakMap<Set<number>, number>();

function printOf(room: Room, level: number, seen: Set<number>): number {
  let print = prints.get(seen);
  if (print === undefined) prints.set(seen, (print = floorPrint(floorOf(room, level))));
  return print;
}

/**
 * A copy that JSON keeps as it is. A gap in a list and `undefined` become null there. JSON would
 * also make 0 of -0, and an arrow shot along that flies the other side of the line by a hair.
 */
function plain(value: unknown): unknown {
  if (Object.is(value, -0)) return "-0";
  if (value === undefined) return null;
  if (typeof value !== "object" || value === null) return value;
  if (Array.isArray(value)) return Array.from(value, plain);
  const entries = Object.entries(value).filter(([, each]) => each !== undefined);
  return Object.fromEntries(entries.map(([key, each]) => [key, plain(each)]));
}

/**
 * Squares as text, in the order they were found, which the hash of the world goes by. Most lie beside
 * the one before or up to three rows below it: a letter each. Any other is written out. The numbers
 * only say what is short: a row of a dungeon floor has 97 squares.
 */
const ROW = 97;
const ROWS = 4;
const ASIDE = 11;
const FIRST_LETTER = 35;
const AWAY = "~";
const AWAY_DIGITS = 3;

function writeSquares(squares: Iterable<number>): string {
  let text = "";
  let last = 0;
  for (const square of squares) {
    const from = square - last + ASIDE;
    const row = Math.floor(from / ROW);
    const near = row >= 0 && row < ROWS && from - row * ROW < 2 * ASIDE;
    text += near
      ? String.fromCharCode(FIRST_LETTER + row * 2 * ASIDE + from - row * ROW)
      : AWAY + square.toString(36).padStart(AWAY_DIGITS, "0");
    last = square;
  }
  return text;
}

/** NaN where the text is none of `writeSquares`. */
function* readSquares(text: string): Generator<number> {
  let last = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === AWAY) {
      last = parseInt(text.slice(i + 1, i + 1 + AWAY_DIGITS), 36);
      i += AWAY_DIGITS;
    } else {
      const letter = text.charCodeAt(i) - FIRST_LETTER;
      if (letter < 0 || letter >= ROWS * 2 * ASIDE) last = NaN;
      last += Math.floor(letter / (2 * ASIDE)) * ROW + (letter % (2 * ASIDE)) - ASIDE;
    }
    yield last;
  }
}

/**
 * The world as it is between two ticks. It shares nothing with the world, which can go on at once.
 * Throws for a room that was not generated: it could not be made again.
 */
export function packWorld(world: World): PackedWorld {
  const { rng, room, explored, exploredBefore, ...others } = world;
  // Numbers for a screen, not for the run.
  const rest = { ...others, felt: undefined };
  const { seed, level, secret, walls } = room;
  if (seed === undefined || level === undefined) throw new Error("only a generated floor is saved");
  const opened = !!secret?.cells && !walls[secret.cells[0]!];
  prints.set(explored, floorPrint(room));
  const body: PackedWorld["body"] = {
    floor: { seed, level, opened, print: floorPrint(room) },
    rng: rng.snapshot(),
    explored: writeSquares(explored),
    // Back on a floor the party has left, both are one and the same set.
    before: [...exploredBefore].map(([at, seen]) =>
      seen === explored
        ? { level: at }
        : { level: at, print: printOf(room, at, seen), explored: writeSquares(seen) },
    ),
    world: plain(rest) as Record<string, unknown>,
  };
  return { format: WORLD_FORMAT, check: hashText(JSON.stringify(body)), body };
}

/** Makes a value of the game from one of the data, or throws. */
type Read<T> = (value: unknown) => T;

function refuse(): never {
  throw new Error("not a saved world");
}

const within =
  (least: number, most: number): Read<number> =>
  (value) => {
    const number = value === "-0" ? -0 : value;
    if (typeof number !== "number" || !(number >= least && number <= most)) return refuse();
    return number;
  };
const whole =
  (least: number, most: number): Read<number> =>
  (value) => {
    const number = within(least, most)(value);
    return Number.isInteger(number) ? number : refuse();
  };
/** More than anything in the game gets to. */
const LARGE = 2 ** 40;
/** Ticks, points, bits and numbers of things. */
const count = whole(0, LARGE);
const integer = whole(-LARGE, LARGE);
const amount = within(0, LARGE);
const anywhere = within(-1e6, 1e6);
/** A part of a unit vector, with what rounding adds. */
const part = within(-1.001, 1.001);
const flag: Read<boolean> = (value) => (typeof value === "boolean" ? value : refuse());

const one =
  <T>(...values: readonly T[]): Read<T> =>
  (value) =>
    values.includes(value as T) ? (value as T) : refuse();
const oneOf = <T>(table: Record<string, T>): Read<T> => one(...Object.values(table));

const maybe =
  <T>(read: Read<T>): Read<T | undefined> =>
  (value) =>
    value === undefined || value === null ? undefined : read(value);

/** `exact`: just so many; otherwise at most so many. */
const list =
  <T>(read: Read<T>, length: number, exact = false): Read<T[]> =>
  (value) => {
    if (!Array.isArray(value) || value.length > length) return refuse();
    if (exact && value.length !== length) return refuse();
    // Not `map`, which passes over gaps.
    return Array.from(value, (each) => read(each));
  };
const exactly = <T>(length: number, read: Read<T>): Read<T[]> => list(read, length, true);
/** A list with gaps, as one gets that is only written to by index. */
const gaps =
  <T>(read: Read<T>, length: number): Read<T[]> =>
  (value) => {
    const all = list(maybe(read), length)(value);
    const kept: T[] = new Array<T>(all.length);
    all.forEach((each, i) => {
      if (each !== undefined) kept[i] = each;
    });
    return kept;
  };

/**
 * A record with these fields and no others, in the order it has them: the hash of a boss goes by
 * that. The types see to it that nothing added to the game is forgotten here.
 */
type Fields<T> = { [K in keyof T]-?: Read<T[K]> };
const record =
  <T extends object>(fields: Fields<T>): Read<T> =>
  (value) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return refuse();
    const from = value as Record<string, unknown>;
    const made: Partial<Record<string, unknown>> = {};
    for (const key of Object.keys(from)) {
      if (!Object.hasOwn(fields, key)) return refuse();
      made[key] = fields[key as keyof T](from[key]);
    }
    for (const key of Object.keys(fields)) {
      if (!Object.hasOwn(from, key)) fields[key as keyof T](undefined);
    }
    return made as T;
  };

const slot = whole(0, MAX_PLAYERS - 1);
/** Or nobody. */
const anySlot = whole(-1, MAX_PLAYERS - 1);
const ailment = oneOf(Ailment);
const heroClass: Fields<Hero>["heroClass"] = (value) => (isHeroClass(value) ? value : refuse());

const stats = record<HeroStats>({
  kills: count,
  healing: count,
  revives: count,
  damageTaken: count,
  barrels: count,
  explored: count,
});

/** Where bodies are: nobody gets out of the room. */
const inside = (room: Room) => ({ x: within(0, room.width), y: within(0, room.height) });

const walker = (room: Room) => ({
  ...inside(room),
  facingX: part,
  facingY: part,
  dodgeTicks: count,
  dodgeCooldown: count,
  dodgeHeld: flag,
  invulnTicks: count,
});

const heroIn = (room: Room): Read<Hero> =>
  record<Hero>({
    ...walker(room),
    slot,
    heroClass,
    aimX: part,
    aimY: part,
    health: count,
    hopTicks: count,
    stealthTicks: count,
    strikesHeld: count,
    resource: count,
    resourceTicks: count,
    prevButtons: count,
    attackCooldown: count,
    skillCooldown: exactly(5, count),
    potionCooldown: count,
    potions: whole(0, POTIONS_MOST),
    queuedSkill: whole(0, 5),
    queuedTicks: count,
    queuedTarget: integer,
    actionTicks: count,
    action: oneOf(Action),
    // Helpers with a boon are quicker by quarters.
    reviveTicks: amount,
    windTicks: count,
    secondWindUsed: flag,
    stats,
    boons: exactly(BOON_COUNT, whole(0, BOON_STACKS)),
    gear: exactly(3, whole(0, MOST_RARITY)),
    offer: list(whole(0, BOON_COUNT - 1), OFFER_SIZE),
    picked: whole(-1, OFFER_SIZE - 1),
    shopped: flag,
    soup: flag,
    mendTicks: whole(0, MEND_TICKS),
    mendTotal: count,
    mendBy: anySlot,
    braceTicks: count,
    inspireTicks: count,
    guardianTicks: count,
    guarded: flag,
    quickTicks: whole(0, QUICK_TICKS),
    danceTicks: whole(0, DANCE_TICKS),
    ambushTicks: count,
    shrine: oneOf(Shrine),
    shrineTicks: count,
    speed: whole(1, 1000),
    attackQueued: flag,
    slowTicks: count,
    ailment,
    ailmentTicks: count,
    ailmentPause: count,
    confusePause: count,
    helpTicks: count,
    helped: flag,
    shoutTicks: count,
    arrows: count,
    away: flag,
    bot: flag,
    helper: flag,
    expected: flag,
    ready: flag,
    loading: flag,
  });

/** `moveHero` leaves on it what it leaves on every hero. */
const ghostIn = (room: Room): Read<Ghost> =>
  record<Ghost & Pick<Movable, "strikesHeld">>({
    ...walker(room),
    strikesHeld: maybe(count),
    slowTicks: maybe(count),
    ailment: maybe(ailment),
    ailmentTicks: maybe(count),
  });

const enemyIn = (room: Room): Read<Enemy> =>
  record<Enemy>({
    ...inside(room),
    id: count,
    radius: within(1, 100),
    health: count,
    maxHealth: whole(1, LARGE),
    elite: flag,
    nth: count,
    power: count,
    type: oneOf(EnemyType),
    facingX: part,
    facingY: part,
    state: oneOf(EnemyState),
    stateTicks: count,
    cooldown: count,
    targetSlot: anySlot,
    hitMask: count,
    tauntTicks: count,
    taunter: anySlot,
    hitBy: anySlot,
    immune: flag,
    least: count,
    strikes: count,
    burnTicks: whole(0, BURN_TICKS),
    burnDamage: count,
    burnBy: anySlot,
    markTicks: count,
    markPercent: whole(0, 100),
    tripPause: count,
  });

const shot = record<Shot>({
  id: count,
  x: anywhere,
  y: anywhere,
  fuse: count,
  targetSlot: anySlot,
  power: count,
  damage: maybe(count),
  radius: maybe(count),
  patch: maybe(flag),
  hammer: maybe(flag),
  volley: maybe(count),
  ailment: maybe(ailment),
  from: maybe(count),
  bell: maybe(flag),
});

const bolt = record<Bolt>({
  id: count,
  kind: one(Missile.Light, Missile.Arrow, Missile.FireArrow, Missile.Orb),
  x: anywhere,
  y: anywhere,
  dx: part,
  dy: part,
  ticks: count,
  damage: count,
  owner: slot,
  burn: maybe(count),
  burst: maybe(count),
});

const zone = record<Zone>({
  id: count,
  kind: one(Missile.Circle, Missile.Net, Missile.Patch, Missile.Rain, Missile.Pillar),
  x: anywhere,
  y: anywhere,
  ticks: count,
  total: count,
  radius: count,
  might: count,
  owner: anySlot,
  damage: maybe(count),
});

const trap = record<TrapState>({ phase: oneOf(TrapPhase), ticks: count });

const anyDrop = record<Drop>({
  x: anywhere,
  y: anywhere,
  kind: oneOf(DropKind),
  owner: maybe(slot),
  slot: maybe(whole(0, 2)),
  rarity: maybe(whole(1, MOST_RARITY)),
  ticks: maybe(integer),
});
const drop: Read<Drop> = (value) => {
  const read = anyDrop(value);
  const { kind, owner, slot, rarity, ticks } = read;
  const whose = [owner, slot, rarity, ticks].every((each) => each !== undefined);
  return whose || kind !== DropKind.Gear ? read : refuse();
};

const chest = record<Chest>({ x: anywhere, y: anywhere, owner: slot, wait: count, opened: flag });

const proposal = record<Proposal>({ ware: oneOf(Ware), by: slot, target: anySlot, yes: count });
const purchase = record<Purchase>({ ware: oneOf(Ware), target: anySlot, price: count });

const secret = record<SecretState>({
  step: count,
  stands: gaps((value) => {
    const [spot, ticks] = exactly(2, integer)(value);
    return [spot!, ticks!];
  }, MAX_PLAYERS),
  lit: exactly(3, count),
  lean: count,
  ring: flag,
  gather: count,
});

const spot = whole(0, PLATES - 1);
const hall = record<Hall>({
  puzzle: whole(1, PUZZLES),
  round: count,
  window: count,
  thirds: whole(0, 3),
  plates: list(
    record<Plate>({ spot, look: oneOf(PlateLook), wants: integer, held: count }),
    PLATES,
  ),
  order: list(spot, PLATES),
  done: count,
  need: count,
  clock: count,
  calls: count,
  stands: exactly(MAX_PLAYERS, record({ spot: whole(-1, PLATES - 1), ticks: count, used: flag })),
  embers: list(record<Ember>({ id: count, x: anywhere, y: anywhere, ticks: count }), 1e4),
  hands: exactly(MAX_PLAYERS, count),
});

const boss = record<Boss>({
  id: count,
  step: count,
  wait: count,
  calls: count,
  scaledFor: whole(0, MAX_PLAYERS),
  share: count,
  tough: within(1, 100),
  lastTarget: anySlot,
  hall: maybe(hall),
});

/** What of the world is written by its own names. */
type Named = Omit<World, "rng" | "room" | "explored" | "exploredBefore" | "felt">;

/** Many more than there can be of anything on a floor. */
const MANY = 1e4;
const byLevel = (read: Read<number>): Read<number[]> => gaps(read, CASTING_HALL + 1);
const anyFloor: Read<number> = (value) =>
  typeof value === "number" && isFloor(value) ? value : refuse();

const worldIn = (room: Room): Read<Named> =>
  record<Named>({
    seed: integer,
    difficulty: oneOf(Difficulty),
    tick: count,
    heroes: exactly(MAX_PLAYERS, maybe(heroIn(room))),
    ghost: maybe(ghostIn(room)),
    enemies: list(enemyIn(room), MANY),
    shots: list(shot, MANY),
    bolts: list(bolt, MANY),
    zones: list(zone, MANY),
    nextId: count,
    doorsOpen: exactly(room.doors.length, flag),
    doorsHeld: exactly(room.doors.length, flag),
    broken: exactly(room.containers.length, flag),
    traps: exactly(room.traps.length, trap),
    drops: list(drop, MANY),
    chests: list(chest, MANY),
    gold: count,
    spawnPacks: flag,
    packsSpawned: exactly(room.packs.length, flag),
    exitOpen: flag,
    result: oneOf(RunResult),
    campTicks: count,
    // Not in what was saved before there was such a thing.
    patient: maybe(flag),
    intros: count,
    introTicks: count,
    introsSeen: count,
    proposals: list(proposal, MANY),
    bought: list(purchase, MANY),
    floorMaps: whole(0, 2 ** FINAL_FLOOR - 1),
    wick: flag,
    runTicks: count,
    floorTicks: byLevel(count),
    found: count,
    secret,
    shrineCount: whole(0, SHRINE_SPOTS),
    shrineUsed: byLevel(count),
    shrineStood: byLevel(whole(0, SHRINE_SPOTS)),
    fallen: count,
    revives: count,
    bossesBeaten: count,
    bosses: list(boss, room.arena?.bosses.length ?? 0),
    interventions: exactly(4, whole(0, MAX_INTERVENTIONS)),
    interventionsTogether: whole(0, MAX_INTERVENTIONS),
    conductor: maybe(
      record({ wait: count, turn: whole(0, Math.max((room.arena?.bosses.length ?? 0) - 1, 0)) }),
    ),
    puzzle: whole(0, PUZZLES),
    hazards: whole(0, ALL_HAZARDS),
    quests: whole(0, (1 << QUESTS.length) - 1),
    questDone: exactly(QUESTS.length, count) as Read<World["questDone"]>,
    questWork: gaps(count, MANY),
    questLatch: gaps(count, MANY),
    cageKeys: count,
    keyHolder: exactly(DOOR_KEYS, whole(KEY_USED, MAX_PLAYERS - 1)),
    gifts: count,
    giftGold: count,
    rubbed: count,
    clearedTicks: count,
    departTicks: count,
    loadTicks: count,
    travel: one(1, -1),
    deepest: (value) => (anyFloor(value) >= room.level! ? anyFloor(value) : refuse()),
    deepBroken: list(flag, MANY),
  });

const squaresOf =
  (room: Room): Read<Set<number>> =>
  (value) => {
    if (typeof value !== "string") return refuse();
    const square = whole(0, exploreColumns(room) * Math.ceil(room.height / EXPLORE_CELL) - 1);
    const seen = new Set<number>();
    for (const each of readSquares(value)) {
      if (seen.has(square(each))) return refuse();
      seen.add(each);
    }
    return seen;
  };

const earlierFloor = record({
  level: anyFloor,
  print: maybe(count),
  explored: maybe((value) => (typeof value === "string" ? value : refuse())),
});

/**
 * What was seen of the floors the party has left. One that is generated otherwise by now is as if
 * nobody had been there: that costs its map, not the run.
 */
function readEarlier(value: unknown, room: Room, here: Set<number>): World["exploredBefore"] {
  const before: World["exploredBefore"] = new Map();
  for (const { level, print, explored } of list(earlierFloor, CASTING_HALL + 1)(value)) {
    if (print === undefined) {
      if (level !== room.level) return refuse();
      before.set(level, here);
      continue;
    }
    const floor = floorOf(room, level);
    if (floorPrint(floor) !== print) continue;
    const seen = squaresOf(floor)(explored);
    prints.set(seen, print);
    before.set(level, seen);
  }
  return before;
}

/**
 * Nobody has more than there can be, which a change of the numbers may have lowered since: healing
 * would take from them, and count it as less than nothing.
 */
function cap({ heroes, enemies }: Named): void {
  for (const hero of heroes) {
    if (!hero) continue;
    hero.health = Math.min(hero.health, maxHealth(hero));
    hero.resource = Math.min(hero.resource, RESOURCE_MAX);
  }
  // Fiends and bosses bring their own most: they stay as strong as they were made.
  for (const enemy of enemies) enemy.health = Math.min(enemy.health, enemy.maxHealth);
}

/**
 * Whether these are the bosses of the arena, all or none yet: only the King has his puzzle, and he
 * can only be without it once he has fallen before the others.
 */
function bossesFit({ bosses, enemies }: Named, { arena }: Room): boolean {
  const types = arena?.bosses ?? [];
  const own = (e: Enemy): boolean => bosses.some(({ id }, i) => id === e.id && types[i] === e.type);
  const stands = ({ id }: Boss): boolean =>
    enemies.some((e) => e.id === id && isBoss(e.type) && e.state !== EnemyState.Dying);
  return (
    (bosses.length === 0 || bosses.length === types.length) &&
    bosses.every((b, i) => (types[i] === EnemyType.King ? !!b.hall || !stands(b) : !b.hall)) &&
    enemies.every((e) => !isBoss(e.type) || own(e))
  );
}

/** What fits together only as a whole; each part was looked at on its own before. */
function fits(named: Named, room: Room): boolean {
  const { heroes, travel, clearedTicks } = named;
  const next = beyond(room.level!, travel);
  // Below the last boss only those go who have beaten him.
  const leads = isFloor(next) && (next <= FINAL_FLOOR || kingBeaten(named));
  return (
    heroes.every((hero, i) => !hero || hero.slot === i) &&
    bossesFit(named, room) &&
    (!named.conductor || (room.level === CASTING_HALL && named.bosses.length > 0)) &&
    (clearedTicks === 0 || leads)
  );
}

/** A world of any format that is still read, by the names of this one. */
function inWordsOfNow(format: unknown, world: Record<string, unknown>): Record<string, unknown> {
  if (format === WORLD_FORMAT) return world;
  return beforeNewClasses(format === 7 ? world : inWordsOf7(format, world));
}

const inWordsOf7 = (format: unknown, world: Record<string, unknown>): Record<string, unknown> =>
  beforeHelpers(format === 6 ? world : inWordsOf6(format, world));

/** Format 8 knows the Battlemage and the Rogue: what they leave on heroes and fiends, and their boons. */
const beforeNewClasses = (world: Record<string, unknown>): Record<string, unknown> => ({
  ...world,
  heroes: eachWith(world["heroes"], { quickTicks: 0, danceTicks: 0, ambushTicks: 0 }).map((hero) =>
    typeof hero === "object" && hero !== null
      ? { ...hero, boons: withNewBoons(exactly(BOONS_BEFORE, count)((hero as Hero).boons)) }
      : hero,
  ),
  enemies: eachWith(world["enemies"], { markTicks: 0, markPercent: 0, tripPause: 0 }),
});

const inWordsOf6 = (format: unknown, world: Record<string, unknown>): Record<string, unknown> =>
  beforeUltimates(format === 5 ? world : beforeMend(inWordsOf4(format, world)));

/** Only local play is ever saved like this, and there every bot is the computer's own. */
const beforeHelpers = (world: Record<string, unknown>): Record<string, unknown> => ({
  ...world,
  heroes: eachWith(world["heroes"], { helper: false }).map((hero) =>
    typeof hero === "object" && hero !== null && (hero as Partial<Hero>).bot === true
      ? { ...hero, helper: true }
      : hero,
  ),
});

/** Every record of a list with more fields, none of which it may have yet; a gap stays one. */
const eachWith = (all: unknown, added: object): unknown[] =>
  (Array.isArray(all) ? (all as unknown[]) : refuse()).map((each) => {
    if (typeof each !== "object" || each === null) return each;
    return Object.keys(added).some((name) => Object.hasOwn(each, name))
      ? refuse()
      : { ...each, ...added };
  });

/** Up to format 5 a boss knew for how long it still counted as fighting a party. */
const withoutCompany = (bosses: unknown): unknown[] =>
  (Array.isArray(bosses) ? (bosses as unknown[]) : refuse()).map((each) => {
    if (typeof each !== "object" || each === null || !Object.hasOwn(each, "company")) {
      return refuse();
    }
    const { company, ...boss } = each as { company: unknown };
    count(company);
    return boss;
  });

/** Format 6 knows two more skills, which are ready, and counts potions: as many as at the start. */
function beforeUltimates(world: Record<string, unknown>): Record<string, unknown> {
  const heroes = eachWith(world["heroes"], {
    ...{ hopTicks: 0, potions: POTIONS_AT_START },
    ...{ braceTicks: 0, inspireTicks: 0, guardianTicks: 0, guarded: false },
  }).map((hero) => {
    if (typeof hero !== "object" || hero === null) return hero;
    const { skillCooldown } = hero as { skillCooldown?: unknown };
    return { ...hero, skillCooldown: [...exactly(3, count)(skillCooldown), 0, 0] };
  });
  const enemies = eachWith(world["enemies"], { burnTicks: 0, burnDamage: 0, burnBy: -1 });
  return { ...world, heroes, enemies, bosses: withoutCompany(world["bosses"]) };
}

/** Format 5 has more to say of a hero and of the secret. */
function beforeMend(world: Record<string, unknown>): Record<string, unknown> {
  const { secret } = world as { secret?: object };
  if (!secret || Object.hasOwn(secret, "ring") || Object.hasOwn(world, "chests")) return refuse();
  return {
    ...world,
    chests: [],
    secret: { ...secret, ring: false, gather: 0 },
    heroes: eachWith(world["heroes"], { mendTicks: 0, mendTotal: 0, mendBy: -1 }),
  };
}

function inWordsOf4(format: unknown, world: Record<string, unknown>): Record<string, unknown> {
  if (format === 4) return world;
  if (Object.hasOwn(world, "floorMaps")) return refuse();
  if (format === 3) return { ...world, floorMaps: 0 };
  if (Object.hasOwn(world, "interventionsTogether")) return refuse();
  const now = { ...world, floorMaps: 0, interventionsTogether: 0 };
  if (format === 2) return now;
  if (format !== 1 || Object.hasOwn(world, "bosses")) return refuse();
  const { boss, ...rest } = now as Record<string, unknown>;
  return { ...rest, bosses: boss === undefined || boss === null ? [] : [boss] };
}

function read(value: unknown): World {
  const { format, check, body } = value as PackedWorld;
  if (hashText(JSON.stringify(body)) !== check) return refuse();
  const { floor, rng, explored, before } = body;
  const world = inWordsOfNow(format, body.world);
  const uint32 = whole(0, 0xffffffff);
  let room = generateFloor(uint32(floor.seed), anyFloor(floor.level));
  if (floorPrint(room) !== floor.print) return refuse();
  if (flag(floor.opened)) {
    if (!room.secret?.cells) return refuse();
    room = openSecret(room);
  }
  const named = worldIn(room)(world);
  if (!fits(named, room)) return refuse();
  named.doorsOpen.forEach((open, i) => {
    if (open) openDoor(room, named.doorsOpen, i);
  });
  cap(named);
  const seen = squaresOf(room)(explored);
  const exploredBefore = readEarlier(before, room, seen);
  // Broken things are known by their number on the floor, which is another one as well.
  if (named.deepest !== room.level && !exploredBefore.has(named.deepest)) named.deepBroken = [];
  return { ...named, rng: new Rng(uint32(rng)), room, explored: seen, exploredBefore };
}

/**
 * What `packWorld` has made, also after JSON; undefined for anything that is damaged or does not fit
 * this version of the game. The data stays as it is and can be read again.
 */
export function unpackWorld(value: unknown): World | undefined {
  try {
    return read(value);
  } catch {
    // Whatever is wrong with it: a save that cannot be read must not keep the game from starting.
    return undefined;
  }
}
