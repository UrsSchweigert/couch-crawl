/**
 * The fiends, their spore shots and the packs. Numbers and rules are in docs/specs/enemies.md and,
 * for those of the Mossworks and the Icehouse, docs/specs/run.md.
 */
import { HeroClass, MAX_PLAYERS } from "@couch-crawl/protocol";
import { Ailment, Hazard, bellFalls, followBell, inflict, type AilmentValue } from "./ailments";
import {
  bossFight,
  bossPatch,
  intoAnother,
  isBoss,
  placeBosses,
  rushDamage,
  stepBoss,
} from "./bosses";
import { conduct } from "./conductor";
import { shareGear } from "./gear";
import { hammerFell, leaveEmber } from "./king";
import { ENEMY_WALL_RADIUS, HERO_RADIUS, RELAXED_DAMAGE_PERCENT } from "./constants";
import { questElite } from "./quests";
import { Difficulty } from "./recovery";
import {
  collide,
  distanceMap,
  inArena,
  isSolidAt,
  lineOfSight,
  nextStep,
  openWay,
  type PackSpot,
  type Point,
  type Room,
} from "./room";
import { damageHero } from "./abilities";
import { snared } from "./bolts";
import { SNARE_SLOW, TRIP_PAUSE_TICKS } from "./classes";
import {
  CASTING_HALL,
  FINAL_FLOOR,
  floorDamage,
  floorHealth,
  floorRow,
  inFoundry,
  kindsOn,
  placeOf,
} from "./run";
import type { Hero, World } from "./world";

export const EnemyType = {
  Dummy: 0,
  Mudling: 1,
  Puffcap: 2,
  Boulderback: 3,
  /** Mossworks. */
  Bramblet: 4,
  Bogbelly: 5,
  Stumphorn: 6,
  /** Icehouse. */
  Frostling: 7,
  RimeSpitter: 8,
  Snowroller: 9,
  /** The bosses (bosses.ts). */
  Clapper: 10,
  Morel: 11,
  Hog: 12,
  King: 13,
} as const;
export type EnemyTypeValue = (typeof EnemyType)[keyof typeof EnemyType];

export const EnemyState = {
  Walk: 0,
  Spawning: 1,
  Windup: 2,
  Charge: 3,
  Recover: 4,
  Dying: 5,
  /** Bosses only: until the party has come; sitting without a shield; a warning elsewhere. */
  Asleep: 6,
  Dazed: 7,
  Cast: 8,
} as const;
export type EnemyStateValue = (typeof EnemyState)[keyof typeof EnemyState];

export interface Enemy {
  id: number;
  x: number;
  y: number;
  radius: number;
  health: number;
  maxHealth: number;
  /** Leads its pack: `ELITE_HEALTH` times the health, else the same as its kind. */
  elite: boolean;
  /** Which of the floor's elites it is, counting the elite packs from 0: its name (names.ts). */
  nth: number;
  /** Percent of the damage of its kind, by the number of heroes its pack met. */
  power: number;
  type: EnemyTypeValue;
  facingX: number;
  facingY: number;
  state: EnemyStateValue;
  stateTicks: number;
  cooldown: number;
  /** -1: nobody. */
  targetSlot: number;
  /** Slots already hit by the running charge. */
  hitMask: number;
  /** While above 0 the enemy goes for `taunter`, whoever is nearer. */
  tauntTicks: number;
  taunter: number;
  /** The slot of whoever hurt it last, or -1: that hero has beaten it. */
  hitBy: number;
  /** Nothing hurts it, and what does never takes it below `least`. */
  immune: boolean;
  least: number;
  /** Attacks begun: some of them leave something on a hero (`shake`, `laced`). */
  strikes: number;
  /** On fire (`stepBurns`): for how long, what it does each second, and whose arrow it was, or -1. */
  burnTicks: number;
  burnDamage: number;
  burnBy: number;
  /** Marked by a Battlemage: for how long, and the percent more that everybody's blows do to it. */
  markTicks: number;
  markPercent: number;
  /** A Rogue cannot trip it again for so long. */
  tripPause: number;
}

export interface Shot {
  id: number;
  x: number;
  y: number;
  fuse: number;
  targetSlot: number;
  /** Of whoever sent it. */
  power: number;
  /** Left out: as a Puffcap's. */
  damage?: number;
  radius?: number;
  /** Leaves a patch that slows; is the King's hammer. */
  patch?: boolean | undefined;
  hammer?: boolean;
  /** Circles dropped in one go share a number: where they overlap they hurt a hero once. */
  volley?: number;
  /** What it leaves on whoever it hits. */
  ailment?: AilmentValue;
  /** The fiend it is a part of: it goes where that goes, and ends when that is stopped. */
  from?: number;
  /** The Supper bell over `targetSlot` (ailments.ts). */
  bell?: boolean;
}

export type FiendType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** Small, one that throws, and a big one: every place has these three. */
export type BaseType = 1 | 2 | 3;
export type Behaviour = "swipe" | "lob" | "charge";

/** The fiend of the Crypt that this one fights like. */
export const baseOf = (type: FiendType): BaseType => (((type - 1) % 3) + 1) as BaseType;

/**
 * The fiend of a floor's place. The last hall borrows those of the Crypt, and the one with all four
 * bosses those of the Mossworks.
 */
export const fiendAt = (level: number | undefined, base: BaseType): FiendType => {
  if (inFoundry(level)) return fiendsAt(level, base)[0] ?? fiendAt(FINAL_FLOOR - 1, base);
  const place = level === FINAL_FLOOR ? 0 : level === CASTING_HALL ? 1 : placeOf(level);
  return (base + 3 * place) as FiendType;
};

/**
 * Who comes to the Foundry: the known ones in another coat, several of a kind and not one of each.
 * They keep their types, and with them everything they do.
 */
const FOUNDRY_ROSTER: Record<BaseType, readonly (readonly [type: FiendType, from: number])[]> = {
  1: [
    [4, 11],
    [7, 11],
  ],
  2: [
    [5, 11],
    [8, 12],
  ],
  3: [[9, 12]],
};
/** All the fiends of a floor that fight like this one. */
export const fiendsAt = (level: number | undefined, base: BaseType): readonly FiendType[] =>
  inFoundry(level)
    ? FOUNDRY_ROSTER[base].flatMap(([type, from]) => (level! >= from ? [type] : []))
    : [fiendAt(level, base)];

export interface EnemyKind {
  behaviour: Behaviour;
  radius: number;
  health: number;
  speed: number;
  /** An attack starts within this distance of the target. */
  attackRange: number;
  /** Walking stops here. */
  stopAt: number;
  windup: number;
  recover: number;
  cooldown: number;
  /** On normal difficulty; relaxed takes `RELAXED_DAMAGE_PERCENT` of it. */
  damage: number;
  /** What it throws leaves a patch that slows. */
  patch?: boolean;
  /** It throws a second one this far ahead of where the target is heading. */
  lead?: number;
  /** Left out: `CHARGE_TICKS`. */
  chargeTicks?: number;
}

const CRYPT: Record<BaseType, EnemyKind> = {
  1: {
    behaviour: "swipe",
    radius: 12,
    health: 36,
    speed: 1.125,
    attackRange: 34,
    stopAt: 28,
    windup: 36,
    recover: 60,
    cooldown: 96,
    damage: 9,
  },
  2: {
    behaviour: "lob",
    radius: 12,
    health: 48,
    speed: 0.75,
    attackRange: 260,
    stopAt: 220,
    windup: 30,
    recover: 30,
    cooldown: 180,
    damage: 10,
  },
  3: {
    behaviour: "charge",
    radius: 20,
    health: 144,
    speed: 0.5625,
    attackRange: 200,
    stopAt: 120,
    windup: 54,
    recover: 90,
    cooldown: 300,
    damage: 16,
  },
};

export const ENEMY_KINDS: Record<FiendType, EnemyKind> = {
  ...CRYPT,
  4: { ...CRYPT[1], health: 30, speed: 1.35 },
  5: { ...CRYPT[2], health: 56, damage: 8, patch: true },
  6: { ...CRYPT[3], health: 156 },
  7: { ...CRYPT[1], health: 44, damage: 11 },
  8: { ...CRYPT[2], damage: 8, lead: 70 },
  9: { ...CRYPT[3], health: 168, damage: 14, chargeTicks: 53 },
};

/** Per pack size: how many times the health of its followers an elite has. */
export const ELITE_HEALTH = [3, 3, 4, 5, 6, 7, 9, 11, 12, 13];
export const SPAWN_TICKS = 60;
export const DYING_TICKS = 18;
export const INTERRUPT_TICKS = 30;
export const SHOT_FUSE = 60;
export const SHOT_RADIUS = 40;
export const CHARGE_TICKS = 40;
export const CHARGE_STEP = 6;
export const CHARGE_HIT_DISTANCE = 32;
/** An elite that wears burrs shakes them off with every third attack. */
export const SHAKE_EVERY = 3;
export const SHAKE_RADIUS = 90;
export const SHAKE_TICKS = 75;
/** In the Foundry a fallen elite bursts: a ring around where it lies, after so long (`burst`). */
export const BURST_RADIUS = 90;
export const BURST_TICKS = 90;
export const BURST_DAMAGE = 12;
/** And one that wakes brings the nearest ordinary pack along, if it is no further on foot than this. */
export const BRINGS_WITHIN = 1200;
/** The first floors with burrs and with dead lamps: floor 1 has neither, so it stays learnable. */
export const BURRS_FROM = 2;
export const SNUFFED_FROM = 5;
/** Of the throws of a Bogbelly, and of a Rime Spitter, one in so many (`laced`). */
export const POISON_EVERY = 3;
export const CONFUSE_EVERY = 4;
export const MAX_ENEMIES = 100;
export const MAX_SHOTS = 8;
/** The name of an elite is shown to whoever is this close. */
export const PACK_TRIGGER_RANGE = 360;
/**
 * Per floor 1 to 12: a pack wakes when it and a living hero see each other within this. 460 is as
 * far as a lamp shines.
 */
export const PACK_SIGHT = [460, 460, 460, 460, 460, 460, 460, 460, 460, 460, 460, 460];
/** Where its fiends will stand, around its spot, as far as that matters for who sees them. */
const PACK_SPREAD = 50;
const PACK_CHECK_TICKS = 6;
/** How far an enemy looks for a way around walls. */
const CHASE_REACH = 1200;
export const MAX_ATTACKERS = 3;
const PUFF_RETREAT_AT = 110;
const PUFF_RETREAT_SPEED = 0.5625;
const RETARGET_TICKS = 30;
const RETARGET_MARGIN = 40;
/** Further than a pack sees, so that those who come behind count as well. */
const SCALING_RANGE = 580;
const SEPARATION_CELL = 48;
const SEPARATION_MAX = 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Per pack size 1 to 10: [Mudlings, Puffcaps] and [Mudlings, Boulderbacks], or their like. */
export const SWARM_PACK = [
  [4, 1],
  [6, 1],
  [8, 2],
  [10, 2],
  [12, 2],
  [14, 3],
  [16, 3],
  [18, 3],
  [20, 4],
  [22, 4],
] as const;
export const HEAVY_PACK = [
  [2, 1],
  [3, 1],
  [4, 1],
  [5, 2],
  [6, 2],
  [7, 2],
  [8, 3],
  [9, 3],
  [10, 3],
  [11, 4],
] as const;
/** Who comes instead of one that throws or a big one where a floor has no such kind yet. */
const SMALL_FOR_THROWER = 2;
const SMALL_FOR_BIG = 4;
const FOR_BIG = { small: 2, throwers: 1 };

/** A pack for `heroes`: how many small ones, throwers and big ones, with `kinds` kinds about. */
export function packOf(
  kind: PackSpot["kind"],
  heroes: number,
  kinds: number,
): [small: number, throwers: number, big: number] {
  const [small, others] = (kind === "swarm" ? SWARM_PACK : HEAVY_PACK)[heroes - 1]!;
  if (kind === "swarm") {
    return kinds > 1 ? [small, others, 0] : [small + others * SMALL_FOR_THROWER, 0, 0];
  }
  if (kinds > 2) return [small, 0, others];
  if (kinds > 1) return [small + others * FOR_BIG.small, others * FOR_BIG.throwers, 0];
  return [small + others * SMALL_FOR_BIG, 0, 0];
}

/** Per pack size: percent of an enemy's damage. A party has healers; one or two heroes do not. */
export const PACK_POWER = [36, 110, 172, 185, 234, 250, 253, 275, 284, 288];
/** And per party size what is left of that when nobody in the run is a Cleric (`clericShare`). */
export const NO_CLERIC_POWER = [100, 45, 30, 33, 36, 38, 40, 40, 40, 40];
/** The same for a boss and whom it calls: nobody gets away from a boss to drink and rest. */
export const NO_CLERIC_BOSS = [100, 20, 15, 20, 24, 25, 27, 30, 32, 35];
/**
 * Percent more, from packs and from bosses, for one person whose other heroes are all the computer's
 * (`Hero.helper`), with twice as many Clerics as wanted or more: two such healers keep each other up,
 * and the one would never lose. Two or more people may all be Clerics if they like.
 */
export const MORE_CLERICS = [110, 110];
/**
 * The same below the King with exactly two such healers, which is what was measured, by the class of
 * that person (in the order of `HeroClass`): in the Foundry and in the Casting Hall. One number for
 * all would let one class walk through and another never.
 */
export const MORE_CLERICS_BELOW = [
  [145, 125, 145, 140, 110],
  [325, 225, 265, 240, 205],
];
/** Per floor 1 to 12: percent of its pack's damage that the elite itself does. */
export const ELITE_POWER = [100, 130, 200, 350, 300, 350, 350, 290, 350, 100, 310, 310];

/** And that everybody else in its pack does: they fight harder with it at their head. */
export const ELITE_PACK_POWER = [100, 100, 125, 170, 155, 170, 170, 150, 170, 100, 155, 155];
/** On top of both, per pack size: large parties have more healers, and somebody left to help. */
export const ELITE_PARTY_POWER = [60, 60, 94, 104, 102, 100, 108, 114, 118, 124];

/** 1 would be a straight line, and one Cleric for six then an easier run than two. */
const CLERIC_CURVE = 0.3;

/**
 * Percent of the damage that is left for want of Clerics, by those in the run, down or away or
 * not: all of it with one for every three heroes, the number of `table` with none, and for one person
 * with helpers of the computer more than all of it with more of them (`MORE_CLERICS`, and below the
 * King `MORE_CLERICS_BELOW`). The first Cleric counts for much more than the next (`CLERIC_CURVE`):
 * healing one hero saves a fight. Whole percent, so a rounding error of the power cannot show.
 */
export function clericShare(world: World, table = NO_CLERIC_POWER): number {
  const run = world.heroes.filter((h): h is Hero => h !== undefined);
  const clerics = run.filter((h) => h.heroClass === HeroClass.Cleric).length;
  const wanted = Math.max(Math.round(run.length / 3), 1);
  if (clerics > wanted) {
    const [person, ...people] = run.filter((h) => !h.helper);
    if (!person || people.length > 0) return 100;
    const { level } = world.room;
    // Measured with two healers; a Cleric with one of them is no stronger than above.
    const pair =
      run.length === 3 && run.every((h) => h === person || h.heroClass === HeroClass.Cleric);
    const below = !pair ? undefined : inFoundry(level) ? 0 : level === CASTING_HALL ? 1 : undefined;
    const more =
      below === undefined
        ? MORE_CLERICS[table === NO_CLERIC_BOSS ? 1 : 0]!
        : MORE_CLERICS_BELOW[below]![person.heroClass]!;
    return Math.round(100 + more * Math.min((clerics - wanted) / wanted, 1));
  }
  const least = table[Math.max(run.length, 1) - 1]!;
  return Math.round(least + (100 - least) * Math.min(clerics / wanted, 1) ** CLERIC_CURVE);
}

/** Percent of an enemy's damage against `heroes` of this run on its floor, before difficulty. */
export function partyPower(
  world: World,
  heroes: number,
  share = clericShare(world),
  percent = floorDamage(world.room.level),
): number {
  return Math.round((PACK_POWER[heroes - 1]! * share * percent) / 10000);
}

/** A target without behaviour, for tests of what heroes do. */
export function dummyEnemy(id: number, x: number, y: number, health = 36, radius = 12): Enemy {
  return {
    id,
    x,
    y,
    radius,
    health,
    maxHealth: health,
    elite: false,
    nth: 0,
    power: 100,
    type: EnemyType.Dummy,
    facingX: 0,
    facingY: 1,
    state: EnemyState.Walk,
    stateTicks: 0,
    cooldown: 0,
    targetSlot: -1,
    hitMask: 0,
    tauntTicks: 0,
    taunter: -1,
    hitBy: -1,
    immune: false,
    least: 0,
    strikes: 0,
    burnTicks: 0,
    burnDamage: 0,
    burnBy: -1,
    markTicks: 0,
    markPercent: 0,
    tripPause: 0,
  };
}

export function nextId(world: World): number {
  world.nextId = (world.nextId % 0xffff) + 1;
  return world.nextId;
}

/** Adds an enemy in its spawning state, or nothing when the world is full. */
export function addEnemy(
  world: World,
  type: FiendType,
  x: number,
  y: number,
  healthPercent = 100,
  elite = false,
  power = 100,
  /** The pack is made for so many; this only matters for an elite. */
  heroes = 1,
): Enemy | undefined {
  if (world.enemies.length >= MAX_ENEMIES) return undefined;
  const kind = ENEMY_KINDS[type];
  // Rounded first, so an elite has exactly the multiple of its followers.
  const health =
    Math.round((kind.health * healthPercent) / 100) * (elite ? ELITE_HEALTH[heroes - 1]! : 1);
  const at = collide(world.room, x, y, Math.min(kind.radius, ENEMY_WALL_RADIUS));
  const enemy: Enemy = {
    ...dummyEnemy(nextId(world), at.x, at.y, health, kind.radius),
    type,
    elite,
    power,
    state: EnemyState.Spawning,
    stateTicks: SPAWN_TICKS,
  };
  world.enemies.push(enemy);
  return enemy;
}

/** What an elite of this kind has on it for the heroes, by the floor. */
export function carries(type: number, elite: boolean, level = 0): AilmentValue {
  if (!elite || type === EnemyType.Dummy || isBoss(type)) return Ailment.None;
  const base = baseOf(type as FiendType);
  if (base === 1 && level >= BURRS_FROM) return Ailment.Burrs;
  return base === 2 && level >= SNUFFED_FROM ? Ailment.Snuffed : Ailment.None;
}

function carried(world: World, enemy: Enemy): AilmentValue {
  const ailment = carries(enemy.type, enemy.elite, world.room.level);
  const hazard = ailment === Ailment.Burrs ? Hazard.Burrs : Hazard.Snuffed;
  return world.hazards & hazard ? ailment : Ailment.None;
}

/**
 * What a throw leaves on whoever it hits: what an elite carries, else poison from the second of a
 * Bogbelly and then every third, and confusion from the third of a Rime Spitter and then every
 * fourth. Nobody is confused while a boss is fought.
 */
function laced(world: World, enemy: Enemy): AilmentValue {
  const ailment = carried(world, enemy);
  if (ailment !== Ailment.None) return ailment;
  if (enemy.type !== EnemyType.Bogbelly && enemy.type !== EnemyType.RimeSpitter) return ailment;
  const nth = enemy.strikes++;
  if (enemy.type === EnemyType.Bogbelly) {
    return world.hazards & Hazard.Poison && nth % POISON_EVERY === 1 ? Ailment.Poisoned : ailment;
  }
  const due = nth % CONFUSE_EVERY === 2 && !bossFight(world);
  return world.hazards & Hazard.Confuse && due ? Ailment.Confused : ailment;
}

/** Cancels a windup, a shake or a charge. */
export function interrupt(enemy: Enemy): void {
  if (isBoss(enemy.type)) return;
  const { Windup, Charge, Cast } = EnemyState;
  if (![Windup, Charge, Cast].some((state) => state === enemy.state)) return;
  enter(enemy, EnemyState.Recover, INTERRUPT_TICKS);
}

/** Stumbles, whatever it was about to do, and does nothing for so long. Not a boss, nor one that just got up. */
export function trip(enemy: Enemy, ticks: number): void {
  if (isBoss(enemy.type) || enemy.tripPause > 0) return;
  enter(enemy, EnemyState.Recover, ticks);
  enemy.tripPause = ticks + TRIP_PAUSE_TICKS;
}

/** From now on it goes for this hero; an attack already under way is finished first. */
export function taunt(enemy: Enemy, slot: number, ticks: number): void {
  enemy.taunter = slot;
  enemy.tauntTicks = ticks;
}

/** Shots, enemies in array order, separation, removal and new packs: one tick. */
export function stepEnemies(world: World): void {
  placeBosses(world);
  stepShots(world);
  const attackers = new Array<number>(MAX_PLAYERS).fill(0);
  for (const enemy of world.enemies) {
    if (enemy.state === EnemyState.Windup || enemy.state === EnemyState.Charge) {
      if (enemy.targetSlot >= 0) attackers[enemy.targetSlot]!++;
    }
  }
  // Ways around walls, one per target tile and tick.
  const ways = new Map<number, Int32Array>();
  // Those on their way around a wall, who all head for the same few cells.
  const routing = new Set<Enemy>();
  for (const enemy of world.enemies) stepEnemy(world, enemy, attackers, ways, routing);
  conduct(world);
  separate(world, routing);
  world.enemies = world.enemies.filter(
    (e) => !(e.state === EnemyState.Dying && e.stateTicks === 0),
  );
  stepPacks(world);
}

function hurt(world: World, hero: Hero, damage: number, power: number): void {
  const percent = world.difficulty === Difficulty.Relaxed ? RELAXED_DAMAGE_PERCENT : 100;
  damageHero(hero, Math.round((damage * percent * power) / 10000));
}

function stepShots(world: World): void {
  /** Whom each volley has hurt; all of its circles come down in the same tick. */
  const struck = new Map<number, Set<number>>();
  world.shots = world.shots.filter((shot) => {
    if (shot.from !== undefined && !staysWith(world, shot)) return false;
    if (shot.bell && !followBell(world, shot)) return false;
    if (--shot.fuse > 0) return true;
    if (shot.bell) {
      bellFalls(world, shot);
      return false;
    }
    const { radius = SHOT_RADIUS, damage = ENEMY_KINDS[2].damage } = shot;
    const { volley } = shot;
    const already = (volley !== undefined && struck.get(volley)) || new Set<number>();
    if (volley !== undefined) struck.set(volley, already);
    for (const hero of world.heroes) {
      // Whoever it was meant for has slipped away unseen.
      if (hero?.slot === shot.targetSlot && hero.stealthTicks > 0) continue;
      if (!hero || already.has(hero.slot)) continue;
      if (hero.health > 0 && Math.hypot(hero.x - shot.x, hero.y - shot.y) <= radius) {
        already.add(hero.slot);
        hurt(world, hero, damage, shot.power);
        // One thrown before a boss woke hurts and no more.
        const late = shot.ailment === Ailment.Confused && bossFight(world);
        inflict(hero, late ? Ailment.None : (shot.ailment ?? Ailment.None));
      }
    }
    if (shot.patch) bossPatch(world, shot, radius);
    if (shot.hammer) hammerFell(world, shot);
    return false;
  });
}

/** A shake goes with the fiend and is over if that is stopped. */
function staysWith(world: World, shot: Shot): boolean {
  const fiend = world.enemies.find((e) => e.id === shot.from);
  if (!fiend || fiend.health <= 0 || fiend.state !== EnemyState.Cast) return false;
  [shot.x, shot.y] = [fiend.x, fiend.y];
  return true;
}

export function enter(enemy: Enemy, state: EnemyStateValue, ticks: number): void {
  enemy.state = state;
  enemy.stateTicks = ticks;
}

/** On their feet and not in Stealth: the heroes an enemy knows of. */
export const inSight = (hero: Hero | undefined): hero is Hero =>
  hero !== undefined && hero.health > 0 && hero.stealthTicks === 0;

function living(world: World, slot: number): Hero | undefined {
  const hero = world.heroes[slot];
  return inSight(hero) ? hero : undefined;
}

/** The hero an attack was meant for has gone into Stealth: it is broken off. */
const lostSight = (world: World, enemy: Enemy): boolean =>
  (world.heroes[enemy.targetSlot]?.stealthTicks ?? 0) > 0;

export function chooseTarget(world: World, enemy: Enemy): Hero | undefined {
  if (enemy.tauntTicks > 0) {
    enemy.targetSlot = enemy.taunter;
    return living(world, enemy.taunter);
  }
  const current = living(world, enemy.targetSlot);
  if (current && (world.tick + enemy.id) % RETARGET_TICKS !== 0) return current;
  let nearest: Hero | undefined;
  let best = Infinity;
  for (const hero of world.heroes) {
    if (!inSight(hero)) continue;
    const distance = Math.hypot(hero.x - enemy.x, hero.y - enemy.y);
    if (distance < best) [nearest, best] = [hero, distance];
  }
  const keep =
    current && Math.hypot(current.x - enemy.x, current.y - enemy.y) - best <= RETARGET_MARGIN;
  const target = keep ? current : nearest;
  enemy.targetSlot = target ? target.slot : -1;
  return target;
}

/** An enemy has been beaten. */
export function fall(world: World, enemy: Enemy): void {
  if (!isBoss(enemy.type)) leaveEmber(world, enemy);
  world.fallen++;
  const victor = world.heroes[enemy.hitBy];
  if (victor) victor.stats.kills++;
}

type Ways = Map<number, Int32Array>;

function stepEnemy(
  world: World,
  enemy: Enemy,
  attackers: number[],
  ways: Ways,
  routing: Set<Enemy>,
): void {
  if (enemy.type === EnemyType.Dummy) return;
  if (isBoss(enemy.type)) {
    stepBoss(world, enemy);
    return;
  }
  if (enemy.health <= 0 && enemy.state !== EnemyState.Dying) {
    enter(enemy, EnemyState.Dying, DYING_TICKS);
    fall(world, enemy);
    if (enemy.elite) {
      shareGear(world, enemy);
      questElite(world);
      if (inFoundry(world.room.level)) burst(world, enemy);
    }
    return;
  }
  if (enemy.cooldown > 0) enemy.cooldown--;
  // A taunt is over with the taunter, not only with its time.
  if (enemy.tauntTicks > 0 && !living(world, enemy.taunter)) enemy.tauntTicks = 0;
  else if (enemy.tauntTicks > 0) enemy.tauntTicks--;
  if (enemy.state === EnemyState.Charge) {
    charge(world, enemy);
    return;
  }
  if (enemy.state !== EnemyState.Walk) {
    if (enemy.stateTicks > 0) enemy.stateTicks--;
    if (enemy.stateTicks > 0 || enemy.state === EnemyState.Dying) return;
    if (enemy.state === EnemyState.Windup) {
      resolveWindup(world, enemy);
      return;
    }
    if (enemy.state === EnemyState.Cast) {
      enter(enemy, EnemyState.Recover, ENEMY_KINDS[enemy.type as FiendType].recover);
      return;
    }
    // Recovered or spawned: it acts again on this very tick.
    enter(enemy, EnemyState.Walk, 0);
  }
  walk(world, enemy, attackers, ways, routing);
}

/** Whether the enemy's body, not just its eyes, gets straight to the target (`open`: past what). */
function fits(room: Room, enemy: Enemy, target: Point, open = openWay): boolean {
  const length = Math.hypot(target.x - enemy.x, target.y - enemy.y) || 1;
  const half = Math.min(enemy.radius, ENEMY_WALL_RADIUS) - 1;
  const [sx, sy] = [
    (-(target.y - enemy.y) / length) * half,
    ((target.x - enemy.x) / length) * half,
  ];
  return [-1, 0, 1].every((side) =>
    open(
      room,
      { x: enemy.x + side * sx, y: enemy.y + side * sy },
      { x: target.x + side * sx, y: target.y + side * sy },
    ),
  );
}

/**
 * Near enough to stand and throw, with nothing but slag in between. As wide as its body: past the
 * edge of a corner no bolt would come back, and both would stand there for ever.
 */
const throwsAcross = (room: Room, enemy: Enemy, target: Point, kind: EnemyKind): boolean =>
  !!room.slag &&
  kind.behaviour === "lob" &&
  Math.hypot(target.x - enemy.x, target.y - enemy.y) <= kind.stopAt &&
  fits(room, enemy, target, lineOfSight);

/** Where to head for a target behind a wall: the next tile on the way there. */
function around(world: World, enemy: Enemy, target: Hero, ways: Ways): Point {
  let way = ways.get(target.slot);
  if (!way) {
    way = distanceMap(world.room, target, CHASE_REACH / world.room.tile);
    ways.set(target.slot, way);
  }
  // No way at all, a closed door for one: it waits.
  return nextStep(world.room, way, enemy) ?? enemy;
}

function walk(
  world: World,
  enemy: Enemy,
  attackers: number[],
  ways: Ways,
  routing: Set<Enemy>,
): void {
  const target = chooseTarget(world, enemy);
  if (!target) return;
  const kind = ENEMY_KINDS[enemy.type as FiendType];
  const caught = snared(world, enemy);
  const fastest = kind.speed * (caught ? SNARE_SLOW : 1);
  const sees = fits(world.room, enemy, target) || throwsAcross(world.room, enemy, target, kind);
  const goal = sees ? target : around(world, enemy, target, ways);
  const gx = goal.x - enemy.x;
  const gy = goal.y - enemy.y;
  const length = Math.hypot(gx, gy);
  if (length > 0) [enemy.facingX, enemy.facingY] = [gx / length, gy / length];
  if (!sees) {
    routing.add(enemy);
    const pace = Math.min(fastest, length);
    move(world, enemy, enemy.facingX * pace, enemy.facingY * pace);
    return;
  }
  const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y);

  const lobs = kind.behaviour === "lob";
  const throws = kind.lead ? 2 : 1;
  const free =
    // Nobody charges out of a net.
    !(caught && kind.behaviour === "charge") &&
    attackers[target.slot]! < MAX_ATTACKERS &&
    (!lobs ||
      (world.shots.length + throws <= MAX_SHOTS &&
        !world.shots.some((s) => s.targetSlot === target.slot)));
  if (enemy.cooldown === 0 && distance <= kind.attackRange && free) {
    attackers[target.slot]!++;
    enemy.cooldown = kind.cooldown;
    if (carried(world, enemy) === Ailment.Burrs && ++enemy.strikes % SHAKE_EVERY === 0) {
      shake(world, enemy);
      return;
    }
    enter(enemy, EnemyState.Windup, kind.windup);
    if (lobs) lob(world, enemy, target, kind);
    return;
  }
  let speed = 0;
  if (distance > kind.stopAt) speed = Math.min(fastest, distance - kind.stopAt);
  else if (lobs && distance < PUFF_RETREAT_AT) speed = -PUFF_RETREAT_SPEED;
  move(world, enemy, enemy.facingX * speed, enemy.facingY * speed);
}

/** Burrs fly off it all around: no harm in itself, but they stick. */
function shake(world: World, enemy: Enemy): void {
  enter(enemy, EnemyState.Cast, SHAKE_TICKS);
  world.shots.push({
    id: nextId(world),
    x: enemy.x,
    y: enemy.y,
    fuse: SHAKE_TICKS,
    targetSlot: -1,
    power: enemy.power,
    damage: 0,
    radius: SHAKE_RADIUS,
    ailment: Ailment.Burrs,
    from: enemy.id,
  });
}

/** What was hot in it goes up once it has fallen. It hangs on nobody, so nothing stops it. */
function burst(world: World, enemy: Enemy): void {
  world.shots.push({
    id: nextId(world),
    x: enemy.x,
    y: enemy.y,
    fuse: BURST_TICKS,
    targetSlot: -1,
    power: enemy.power,
    damage: BURST_DAMAGE,
    radius: BURST_RADIUS,
  });
}

function lob(world: World, enemy: Enemy, target: Hero, kind: EnemyKind): void {
  const { damage, patch, lead = 0 } = kind;
  const ailment = laced(world, enemy);
  const spots: Point[] = [target];
  // Whoever walks on walks into the second one, unless a wall is there.
  const ahead = { x: target.x + target.facingX * lead, y: target.y + target.facingY * lead };
  if (lead > 0 && !isSolidAt(world.room, ahead.x, ahead.y)) spots.push(ahead);
  for (const { x, y } of spots) {
    world.shots.push({
      id: nextId(world),
      x,
      y,
      fuse: SHOT_FUSE,
      targetSlot: target.slot,
      power: enemy.power,
      damage,
      patch,
      ...(ailment === Ailment.None ? {} : { ailment }),
    });
  }
}

function resolveWindup(world: World, enemy: Enemy): void {
  const kind = ENEMY_KINDS[enemy.type as FiendType];
  if (kind.behaviour === "charge" && !lostSight(world, enemy)) {
    enemy.hitMask = 0;
    enter(enemy, EnemyState.Charge, chargeOf(enemy.type).ticks);
    return;
  }
  if (kind.behaviour === "swipe") {
    const hero = living(world, enemy.targetSlot);
    if (hero) {
      const dx = hero.x - enemy.x;
      const dy = hero.y - enemy.y;
      const distance = Math.hypot(dx, dy);
      const ahead = distance > 0 ? (dx * enemy.facingX + dy * enemy.facingY) / distance : 1;
      if (distance <= 24 || (distance <= 44 && ahead >= 0.5)) {
        hurt(world, hero, kind.damage, enemy.power);
      }
    }
  }
  enter(enemy, EnemyState.Recover, kind.recover);
}

/** The lane of a charge: how far to each side it hits, how fast and how long it runs. */
export const chargeOf = (type: number): { side: number; ticks: number; damage: number } =>
  isBoss(type)
    ? { side: 46, ticks: 50, damage: rushDamage(type) }
    : {
        side: CHARGE_HIT_DISTANCE,
        ticks: ENEMY_KINDS[type as FiendType].chargeTicks ?? CHARGE_TICKS,
        damage: ENEMY_KINDS[type as FiendType].damage,
      };

export function charge(world: World, enemy: Enemy): void {
  const { side, damage } = chargeOf(enemy.type);
  if (lostSight(world, enemy)) {
    enter(enemy, EnemyState.Recover, ENEMY_KINDS[3].recover);
    return;
  }
  const x = enemy.x + enemy.facingX * CHARGE_STEP;
  const y = enemy.y + enemy.facingY * CHARGE_STEP;
  // No boss runs into another.
  const free = !isBoss(enemy.type) || !intoAnother(world, enemy, { x, y });
  if (free) move(world, enemy, enemy.facingX * CHARGE_STEP, enemy.facingY * CHARGE_STEP);
  for (const hero of world.heroes) {
    if (!hero || hero.health <= 0 || enemy.hitMask & (1 << hero.slot)) continue;
    if (Math.hypot(hero.x - enemy.x, hero.y - enemy.y) > side) continue;
    enemy.hitMask |= 1 << hero.slot;
    hurt(world, hero, damage, enemy.power);
  }
  const stopped = enemy.x !== x || enemy.y !== y;
  // A boss stops at the edge of its arena.
  const { arena } = world.room;
  const leaves =
    isBoss(enemy.type) &&
    arena &&
    !inArena({ ...arena, half: arena.half - enemy.radius - CHARGE_STEP }, enemy);
  if (--enemy.stateTicks <= 0 || stopped || leaves)
    enter(enemy, EnemyState.Recover, ENEMY_KINDS[3].recover);
}

export function move(world: World, enemy: Enemy, dx: number, dy: number): void {
  const at = collide(
    world.room,
    enemy.x + dx,
    enemy.y + dy,
    Math.min(enemy.radius, ENEMY_WALL_RADIUS),
  );
  enemy.x = at.x;
  enemy.y = at.y;
}

/**
 * Living enemies push each other apart and out of heroes, a little per tick. Of two that are both on
 * their way around a wall the one that came first is not pushed and goes ahead: they would hold each
 * other up for good where both want through the same cell.
 */
function separate(world: World, routing: Set<Enemy>): void {
  const live = world.enemies.filter(
    (e) => e.health > 0 && e.state !== EnemyState.Dying && e.type !== EnemyType.Dummy,
  );
  const cell = (v: number): number => Math.floor(v / SEPARATION_CELL);
  const grid = new Map<number, number[]>();
  live.forEach((e, i) => {
    const key = cell(e.x) * 1000 + cell(e.y);
    const list = grid.get(key);
    if (list) list.push(i);
    else grid.set(key, [i]);
  });
  const movedX = new Array<number>(live.length).fill(0);
  const movedY = new Array<number>(live.length).fill(0);
  const push = (i: number, x: number, y: number): void => {
    movedX[i]! += x;
    movedY[i]! += y;
  };

  live.forEach((a, i) => {
    for (let gx = cell(a.x) - 1; gx <= cell(a.x) + 1; gx++) {
      for (let gy = cell(a.y) - 1; gy <= cell(a.y) + 1; gy++) {
        for (const j of grid.get(gx * 1000 + gy) ?? []) {
          if (j <= i) continue;
          const b = live[j]!;
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let distance = Math.hypot(dx, dy);
          const overlap = a.radius + b.radius - distance;
          if (overlap <= 0) continue;
          if (distance === 0) {
            // Each pair its own direction, or a pile would only spread along one line.
            const angle = (a.id + b.id) * GOLDEN_ANGLE;
            [dx, dy, distance] = [Math.cos(angle), Math.sin(angle), 1];
          }
          const tied = routing.has(a) && routing.has(b);
          const [mine, its] = tied ? [0, overlap] : [overlap / 2, overlap / 2];
          push(i, (-dx / distance) * mine, (-dy / distance) * mine);
          push(j, (dx / distance) * its, (dy / distance) * its);
        }
      }
    }
    for (const hero of world.heroes) {
      if (!inSight(hero)) continue;
      const dx = a.x - hero.x;
      const dy = a.y - hero.y;
      const distance = Math.hypot(dx, dy);
      const overlap = a.radius + HERO_RADIUS - distance;
      if (overlap <= 0 || distance === 0) continue;
      push(i, (dx / distance) * overlap, (dy / distance) * overlap);
    }
  });

  live.forEach((e, i) => {
    if (e.state === EnemyState.Charge || isBoss(e.type)) return;
    const length = Math.hypot(movedX[i]!, movedY[i]!);
    const scale = length > SEPARATION_MAX ? SEPARATION_MAX / length : 1;
    move(world, e, movedX[i]! * scale, movedY[i]! * scale);
  });
}

/** A pack appears once, when the first living hero comes near its spot. */
function stepPacks(world: World): void {
  if (!world.spawnPacks || world.clearedTicks > 0 || world.tick % PACK_CHECK_TICKS !== 0) return;
  // Nobody in Stealth wakes a pack.
  const heroes = world.heroes.filter(inSight);
  world.room.packs.forEach((spot, i) => {
    if (world.packsSpawned[i]) return;
    if (!heroes.some((hero) => packSees(world.room, spot, hero))) return;
    world.packsSpawned[i] = true;
    // Their order never changes, so a pack met again has the same leader.
    const nth = world.room.packs.slice(0, i).filter((p) => p.elite).length;
    const n = packSize(spot, heroes);
    spawnPack(world, spot, i, n, nth);
    if (!spot.elite || !inFoundry(world.room.level)) return;
    const next = broughtAlong(world, spot);
    if (next === undefined) return;
    world.packsSpawned[next] = true;
    // For those who woke the first one: nobody is near this one yet.
    spawnPack(world, world.room.packs[next]!, next, n, 0);
  });
}

/**
 * The nearest pack without an elite that still waits, by its way on foot: one behind a shut door stays
 * where it is. Those at the stairs stand guard and bring nobody: there are two of them already.
 */
function broughtAlong({ room, packsSpawned }: World, spot: PackSpot): number | undefined {
  if (spot.x === room.exit?.x && spot.y === room.exit.y) return undefined;
  const steps = distanceMap(room, spot, BRINGS_WITHIN / room.tile);
  let best: number | undefined;
  let least = Infinity;
  room.packs.forEach(({ x, y, elite }, i) => {
    if (elite || packsSpawned[i]) return;
    const far = steps[Math.floor(y / room.tile) * room.columns + Math.floor(x / room.tile)]!;
    if (far >= 0 && far < least) [best, least] = [i, far];
  });
  return best;
}

/** Whether one of a pack's fiends and this hero can see each other: no wall or shut door between. */
export function packSees(room: Room, spot: Point, hero: Point): boolean {
  if (Math.hypot(hero.x - spot.x, hero.y - spot.y) > PACK_SIGHT[floorRow(room.level)]!)
    return false;
  if (lineOfSight(room, spot, hero)) return true;
  return [
    [PACK_SPREAD, 0],
    [-PACK_SPREAD, 0],
    [0, PACK_SPREAD],
    [0, -PACK_SPREAD],
  ].some(([dx, dy]) => {
    const at = { x: spot.x + dx!, y: spot.y + dy! };
    // Not from behind a wall that the pack itself is not behind.
    return (
      !isSolidAt(room, at.x, at.y) && lineOfSight(room, spot, at) && lineOfSight(room, at, hero)
    );
  });
}

/** How many heroes a pack is made for: the living ones near it (D13). */
function packSize(spot: PackSpot, heroes: readonly Hero[]): number {
  const near = heroes.filter((h) => Math.hypot(h.x - spot.x, h.y - spot.y) <= SCALING_RANGE);
  return Math.min(Math.max(near.length, 1), MAX_PLAYERS);
}

/** Its size and toughness go by `n` heroes; `at`: its place in the list, by which its kinds differ. */
function spawnPack(world: World, spot: PackSpot, at: number, n: number, nth: number): void {
  const { level } = world.room;
  const kinds = kindsOn(level);
  const counts = packOf(spot.kind, n, kinds);
  const percent = ((100 + 10 * (n - 1)) * floorHealth(level)) / 100;
  const row = floorRow(level);
  const plain = partyPower(world, n);
  // The first floor is for learning, for large parties too.
  const party = row === 0 ? Math.min(ELITE_PARTY_POWER[n - 1]!, 100) : ELITE_PARTY_POWER[n - 1]!;
  const led = (percent: number): number => Math.round((plain * percent * party) / 10000);
  const power = spot.elite ? led(ELITE_PACK_POWER[row]!) : plain;
  const place = (base: BaseType, i: number, elite = false): Enemy | undefined => {
    const types = fiendsAt(level, base);
    const x = spot.x + world.rng.range(-60, 60);
    const y = spot.y + world.rng.range(-60, 60);
    // Inside a wall: at the spot itself, and separation spreads them out.
    const wall = isSolidAt(world.room, x, y);
    return addEnemy(
      world,
      types[(at + i) % types.length]!,
      wall ? spot.x : x,
      wall ? spot.y : y,
      percent,
      elite,
      elite ? led(ELITE_POWER[row]!) : power,
      n,
    );
  };
  // The elite stands in for one of its kind, and comes first in case the world is full.
  const elite = spot.elite && (Math.min(spot.elite, kinds) as BaseType);
  const leader = elite && place(elite, 0, true);
  if (leader) leader.nth = nth;
  for (const base of [1, 2, 3] as const) {
    for (let i = elite === base ? 1 : 0; i < counts[base - 1]!; i++) place(base, i);
  }
}
