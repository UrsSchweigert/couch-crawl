/**
 * The bosses: asleep in their arena until most of the party is inside, then one attack after
 * another in a fixed order. What is special about the last one is in king.ts. The design is in
 * docs/specs/run.md. An arena can have several, who wake together and must all fall
 * (docs/specs/foundry.md); floors 1 to 10 have one each. All four at once take turns: conductor.ts.
 */
import { Hazard } from "./ailments";
import {
  DYING_TICKS,
  EnemyState,
  NO_CLERIC_BOSS,
  SHAKE_TICKS,
  SHOT_FUSE,
  PACK_POWER,
  SHOT_RADIUS,
  addEnemy,
  charge,
  chargeOf,
  chooseTarget,
  clericShare,
  dummyEnemy,
  enter,
  fall,
  inSight,
  move,
  fiendAt,
  nextId,
  partyPower,
  type Enemy,
  type Shot,
} from "./enemies";
import { reward } from "./chests";
import { shareGear } from "./gear";
import { startIntro } from "./intro";
import { toughness } from "./secrets";
import { HAMMER_FUSE, HAMMER_RADIUS, hammerTarget, newHall, stepHall, type Hall } from "./king";
import { Marked, Missile } from "./bolts";
import { favour } from "./quests";
import { shuffled } from "./rng";
import { inArena, type Arena, type Point } from "./room";
import { RunResult, bossOf, floorHealth, isHall } from "./run";
import { inCastingHall } from "./conductor";
import { Ailment, BELL_RADIUS, BELL_TICKS, TICK_RATE, type AilmentValue } from "./constants";
import type { Hero, World } from "./world";

export interface Move {
  /**
   * ring: around itself; circles: on heroes; rush: a charge; hammer: only the King's; bell: over
   * one hero, for the others to come to.
   */
  do: "ring" | "circles" | "rush" | "hammer" | "bell";
  damage: number;
  radius: number;
  /** Circles: on so many heroes; `fill`: always so many, the rest near them. */
  count?: number;
  fill?: boolean;
  /** What is different once the party has done the boss's favour (docs/specs/story.md). */
  kinder?: Partial<Pick<Move, "radius" | "patch" | "then">>;
  /** Leaves a patch that slows. */
  patch?: boolean;
  /** What it leaves on whoever it hits. */
  ailment?: AilmentValue;
  /** Ticks to the next attack, if not as always. */
  then?: number;
}

export interface BossKind {
  name: string;
  health: number;
  radius: number;
  speed: number;
  /** Ticks from one attack to the next, and below a third of its health. */
  every: number;
  angry: number;
  /** Health it gets back a second while awake, whatever the size of the party. */
  heals: number;
  cycle: readonly Move[];
}

// By number and not by `EnemyType`: this file and enemies.ts need each other.
const LITTLE_BELLS: Move = { do: "circles", damage: 14, radius: 40, count: 3 };
/** The next attack begins as it falls, so that nobody has to gather inside a red ring. */
const SUPPER_BELL: Move = { do: "bell", damage: 0, radius: BELL_RADIUS, then: BELL_TICKS };
export const BOSSES: Record<number, BossKind> = {
  10: {
    name: "Old Clapper",
    health: 3000,
    radius: 34,
    speed: 0.6,
    every: 150,
    angry: 120,
    heals: 10,
    cycle: [
      { do: "ring", damage: 21, radius: 140, kinder: { radius: 110 } },
      LITTLE_BELLS,
      SUPPER_BELL,
    ],
  },
  11: {
    name: "Mother Morel",
    health: 4600,
    radius: 34,
    speed: 0.5,
    every: 150,
    angry: 120,
    heals: 15,
    cycle: [
      {
        ...{ do: "circles", damage: 26, radius: 50, count: 5, fill: true, patch: true },
        kinder: { patch: false },
      },
      { do: "rush", damage: 36, radius: 0 },
      { do: "ring", damage: 36, radius: 120 },
    ],
  },
  12: {
    name: "The Hoarfrost Hog",
    health: 6750,
    radius: 36,
    speed: 0.75,
    every: 120,
    angry: 100,
    heals: 20,
    cycle: [
      { do: "rush", damage: 34, radius: 0 },
      { do: "rush", damage: 34, radius: 0 },
      // Then he looks at his ribbon: the rush takes 150 to 200 ticks of it.
      { do: "rush", damage: 34, radius: 0, kinder: { then: 300 } },
      { do: "circles", damage: 19, radius: 40, count: 8 },
      { do: "ring", damage: 32, radius: 160 },
    ],
  },
  13: {
    name: "The Lantern King",
    health: 5200,
    radius: 36,
    // He stays in the middle, so that the plates around him stay in reach.
    speed: 0,
    every: 130,
    angry: 130,
    // Nothing once a single hero is left in the run, who can then still finish him.
    heals: 3,
    cycle: [
      { do: "circles", damage: 7, radius: 40, count: 3 },
      { do: "ring", damage: 8, radius: 100, ailment: Ailment.Snuffed },
    ],
  },
};
const HAMMER: Move = { do: "hammer", damage: 9, radius: 60, then: 150 };

const KING = 13;

/**
 * Percent of its damage, and of that of the fiends it calls, when it is made for one hero alone
 * (`Boss.scaledFor`), by class (in the order of `HeroClass`) and boss. One number for all would let one
 * class win asleep and another never.
 */
export const BOSS_ALONE = [
  [1000, 90, 75, 100],
  [1200, 1000, 750, 1000],
  [140, 210, 170, 600],
  [120, 180, 150, 500],
  [900, 225, 180, 300],
];

/**
 * All four at once. Percent of the health each has alone, and of the damage on its own floor: every
 * one hits harder here, for a party that has come this far.
 */
export const HALL_HEALTH = [110, 110, 110, 125];
export const HALL_DAMAGE = [235, 170, 255, 435];
/** Percent of what they get back, by the number of heroes: a few cannot outdo all of it. */
const HALL_HEALS = [25, 25, 50, 75];

const baseHealth = (world: World, type: number): number =>
  (BOSSES[type]!.health * (inCastingHall(world) ? HALL_HEALTH[type - 10]! : 100)) / 100;
/** How much tougher the secrets still missing make it: nobody where all four fight. */
export const toughnessHere = (world: World, type: number): number =>
  inCastingHall(world) ? 1 : toughness(world.found, type);

export const isBoss = (type: number): boolean => type in BOSSES;
/** What a boss's charge does, if it has one. */
export const rushDamage = (type: number): number =>
  BOSSES[type]!.cycle.find((move) => move.do === "rush")?.damage ?? 0;

export interface Boss {
  id: number;
  /** Attacks made so far, and ticks to the next. */
  step: number;
  wait: number;
  /** How often it has called for help. */
  calls: number;
  /** The number of heroes its health is made for, and the factor of the secrets still missing. */
  scaledFor: number;
  /**
   * `shareOf` as it woke. Whoever leaves in the middle of a fight changes nothing; when more come
   * than it was made for it is looked at again, and can then only fall, but for one made for a hero
   * alone. The damage it stands for never gets less by anybody who comes (`withMore`).
   */
  share: number;
  tough: number;
  lastTarget: number;
  /** The King's puzzle. */
  hall?: Hall;
}

/**
 * How long a circle warns before it hits, by its radius: whoever stands beside the boss, or in
 * the middle of a circle, sees it for half a second and can still walk out.
 */
export const fuseOf = (radius: number): number =>
  radius >= HAMMER_RADIUS ? HAMMER_FUSE : radius > SHOT_RADIUS ? 75 : SHOT_FUSE;

/** The same for any shot, by what it is in the snapshot (`shotKind`). */
export function warningTicks(kind: number, radius: number): number {
  if (kind === Marked.Burrs) return SHAKE_TICKS;
  return kind === Marked.Bell ? BELL_TICKS : fuseOf(radius);
}

const FIRST_ATTACK = 90;
const RECOVER = 30;
const STOP_AT = 70;
const PATCH_TICKS = 240;
/** Fiends called by a boss alive at the same time, by the number of heroes. */
const mostCalled = (heroes: number): number => Math.min(3 + 2 * heroes, 16);
/** Every hero gets so many pieces, at least this good, by boss. */
/** Divine intervention: so often per boss, and so much of its full strength each time. */
export const MAX_INTERVENTIONS = 2;
export const INTERVENTION_PERCENT = 25;
const BOSS_GEAR = 2;
const LEAST_RARITY = [3, 4, 5];

export const bossFactor = (heroes: number): number => 1 + 0.7 * (Math.max(heroes, 1) - 1);

/**
 * What stands for all the bosses of an arena that has several, where one is named by its
 * `EnemyType` otherwise.
 */
export const ALL_BOSSES = 14;
/** They are told and weakened as one. */
export const together = ({ room }: Pick<World, "room">): boolean =>
  (room.arena?.bosses.length ?? 0) > 1;

/** How often a boss, 1 to 4, has been weakened: several in one arena all as often. */
const weakened = (world: World, boss: number): number =>
  together(world) ? world.interventionsTogether : (world.interventions[boss - 1] ?? 0);

/** Health and damage of a boss, 1 to 4, as a share of its full strength. */
export const strengthOf = (world: World, boss: number): number =>
  1 - (INTERVENTION_PERCENT * weakened(world, boss)) / 100;

export interface InterventionTarget {
  /** 1 to 4, for one alone. */
  boss?: number;
  /** Its `EnemyType`, or `ALL_BOSSES`. */
  type: number;
  /** How often it can still be weakened. */
  left: number;
}

/**
 * The boss of the place the party has got to, asleep, awake or still ahead; undefined once it is
 * beaten or the run is over. Where several fight together all of them, as long as one stands.
 */
export function interventionTarget(world: World): InterventionTarget | undefined {
  if (world.result !== RunResult.None) return undefined;
  if (together(world)) {
    // Struck down in this very tick: nobody is left to weaken.
    const fallen = world.bosses.length > 0 && standing(world).length === 0;
    if (!barred(world) || fallen) return undefined;
    return { type: ALL_BOSSES, left: MAX_INTERVENTIONS - world.interventionsTogether };
  }
  const boss = bossOf(Math.max(world.deepest, 1));
  if (world.bossesBeaten >= boss) return undefined;
  const type = 9 + boss;
  if (world.enemies.some((e) => e.type === type && e.health <= 0)) return undefined;
  return { boss, type, left: MAX_INTERVENTIONS - weakened(world, boss) };
}

/** The bosses here that have not fallen, asleep or awake. */
export const standing = ({ enemies }: Pick<World, "enemies">): Enemy[] =>
  enemies.filter((e) => isBoss(e.type) && e.health > 0);

/**
 * Percent of its damage against those it is made for: its own against one alone, whoever else of the
 * run is down, and otherwise less for want of Clerics in the run.
 */
function shareOf(world: World, type: number, heroes: readonly Hero[]): number {
  const [hero, ...others] = heroes;
  const alone = hero && others.length === 0 && !inCastingHall(world);
  return alone ? BOSS_ALONE[hero.heroClass]![type - 10]! : clericShare(world, NO_CLERIC_BOSS);
}

/** The share once there are `heroes`, of whom that boss was made for fewer. */
function withMore(world: World, boss: Boss, type: number, heroes: readonly Hero[]): number {
  const share = shareOf(world, type, heroes);
  if (boss.scaledFor === 0) return share;
  // Or friends who only look in, one after the other, would take the edge off it for good.
  const faced = boss.share * PACK_POWER[boss.scaledFor - 1]!;
  const least = Math.ceil(faced / PACK_POWER[heroes.length - 1]!);
  return Math.max(boss.scaledFor > 1 ? Math.min(boss.share, share) : share, least);
}

/** Of its charge: the same for every party size, and for want of Clerics less, but never more. */
const rushPower = (strength: number, share: number): number =>
  Math.round(strength * Math.min(share, 100));

/**
 * Weakens that boss, or all that fight together, by a quarter of the full health and damage. Each
 * keeps the share of health it has, so this cannot beat it, and the thirds of the King's shield stay
 * where they were.
 */
export function intervene(world: World): InterventionTarget | undefined {
  const target = interventionTarget(world);
  if (!target || target.left === 0) return undefined;
  const { boss = 0, type } = target;
  const before = strengthOf(world, boss);
  if (type === ALL_BOSSES) world.interventionsTogether++;
  else world.interventions[boss - 1] = weakened(world, boss) + 1;
  const after = strengthOf(world, boss);
  const share = after / before;
  for (const enemy of standing(world)) {
    const held = enemy.health > enemy.least;
    enemy.maxHealth = Math.round(enemy.maxHealth * share);
    enemy.least = Math.round(enemy.least * share);
    enemy.health = Math.max(1, Math.round(enemy.health * share));
    // Rounding alone must not end a window of the King's.
    if (held) enemy.health = Math.max(enemy.health, enemy.least + 1);
    enemy.power = Math.round(enemy.power * share);
  }
  return { ...target, left: target.left - 1 };
}

/** Whether the way on is still barred by the boss of this floor. */
export const barred = (world: World): boolean =>
  world.room.arena !== undefined && world.bossesBeaten < bossOf(world.room.level ?? 1);

/** Towards the corners of the arena: clear of the plates in its middle, and of the stairs in the south. */
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
/** Part of the way from the middle to such a corner. */
const CORNER_AT = 0.7;

/** Where each sleeps: one alone and the King in the middle, for the plates around him. */
function sleepingPlaces({ x, y, half, bosses }: Arena): Point[] {
  const [out, corners] = [half * CORNER_AT, [...CORNERS]];
  return bosses.map((type) => {
    if (bosses.length === 1 || type === KING) return { x, y };
    const [dx, dy] = corners.shift()!;
    return { x: x + dx * out, y: y + dy * out };
  });
}

/** Puts the bosses of the floor to sleep in their arena, once. */
export function placeBosses(world: World): void {
  const { arena } = world.room;
  if (!arena || world.bosses.length > 0 || !world.spawnPacks || !barred(world)) return;
  const places = sleepingPlaces(arena);
  world.bosses = arena.bosses.map((type, i) => placeBoss(world, type, places[i]!));
}

function placeBoss(world: World, type: number, { x, y }: Point): Boss {
  const kind = BOSSES[type]!;
  const id = nextId(world);
  const strength = strengthOf(world, type - 9);
  const tough = toughnessHere(world, type);
  const health = Math.round(baseHealth(world, type) * strength * tough);
  world.enemies.push({
    ...dummyEnemy(id, x, y, health, kind.radius),
    // Of its charge; what it throws takes the strength when it is thrown.
    power: rushPower(strength, 100),
    type: type as Enemy["type"],
    state: EnemyState.Asleep,
    immune: true,
  });
  return {
    id,
    step: 0,
    wait: FIRST_ATTACK,
    calls: 0,
    scaledFor: 0,
    share: 100,
    tough,
    lastTarget: -1,
    ...(type === KING ? { hall: newHall(world) } : {}),
  };
}

/**
 * More heroes, more health; a secret found, less. It keeps its share either way, so neither beats
 * it, and heroes who leave take nothing off.
 */
function scale(world: World, boss: Boss, enemy: Enemy, heroes: readonly Hero[]): void {
  const tough = toughnessHere(world, enemy.type);
  if (heroes.length <= boss.scaledFor && tough === boss.tough) return;
  const strength = strengthOf(world, enemy.type - 9);
  if (heroes.length > boss.scaledFor) {
    boss.share = withMore(world, boss, enemy.type, heroes);
    const rush = rushPower(strength, boss.share);
    enemy.power = boss.scaledFor === 0 ? rush : Math.max(enemy.power, rush);
    boss.scaledFor = heroes.length;
  }
  boss.tough = tough;
  const full = baseHealth(world, enemy.type) * bossFactor(boss.scaledFor);
  const most = Math.round(full * strength * tough);
  const grown = most / enemy.maxHealth;
  const held = enemy.health > enemy.least;
  enemy.health = Math.max(enemy.health > 0 ? 1 : 0, Math.round(enemy.health * grown));
  enemy.least = Math.round(enemy.least * grown);
  // Rounding alone must not end a window of the King's.
  if (held) enemy.health = Math.max(enemy.health, enemy.least + 1);
  enemy.maxHealth = most;
}

/** It slowly gets health back, but no third that is broken off the King. */
function heal(world: World, boss: Boss, enemy: Enemy): void {
  const { heals } = BOSSES[enemy.type]!;
  // The blow that breaks a third off is counted in `stepHall`, after this: it must not be undone.
  if (boss.hall && boss.hall.window > 0 && enemy.health <= enemy.least) return;
  // The only hero left in the run has to break thirds off him, which is hard enough.
  const alone = !!boss.hall && world.heroes.filter(Boolean).length < 2;
  const rate = inCastingHall(world)
    ? Math.floor((heals * (HALL_HEALS[boss.scaledFor] ?? 100)) / 100)
    : alone
      ? 0
      : heals;
  const most = Math.round((enemy.maxHealth * (boss.hall?.thirds ?? 3)) / 3);
  // Whole health only: so much in this tick that it adds up to the rate in a second.
  const upTo = (tick: number): number => Math.floor(((tick % TICK_RATE) * rate) / TICK_RATE);
  const due = upTo(world.tick) - upTo(world.tick - 1);
  const gained = due >= 0 ? due : due + rate;
  if (enemy.health < most) enemy.health = Math.min(enemy.health + gained, most);
}

/** Small fiends of the place, all around. */
export function callFiends(world: World, boss: Boss, count: number): void {
  const { arena, level } = world.room;
  const heroes = Math.max(boss.scaledFor, 1);
  const percent = ((100 + 10 * (heroes - 1)) * floorHealth(level)) / 100;
  const power = partyPower(world, heroes, boss.share);
  const alive = world.enemies.filter((e) => e.health > 0 && !isBoss(e.type)).length;
  for (let i = 0; i < Math.min(count, mostCalled(heroes) - alive); i++) {
    const angle = world.rng.range(0, Math.PI * 2);
    const far = world.rng.range(0.55, 0.85) * arena!.half;
    const [x, y] = [arena!.x + Math.cos(angle) * far, arena!.y + Math.sin(angle) * far];
    addEnemy(world, fiendAt(level, 1), x, y, percent, false, power);
  }
}

/** The boss that is awake and on its feet, the first of several: from its introduction to its fall. */
export function bossAwake({ bosses, enemies }: World): Enemy | undefined {
  for (const { id } of bosses) {
    const enemy = enemies.find((e) => e.id === id);
    if (enemy && enemy.health > 0 && enemy.state !== EnemyState.Asleep) return enemy;
  }
  return undefined;
}
export const bossFight = (world: World): boolean => bossAwake(world) !== undefined;

export function stepBoss(world: World, enemy: Enemy): void {
  const boss = world.bosses.find((b) => b.id === enemy.id);
  const { arena } = world.room;
  if (!boss || !arena) return;
  const kind = BOSSES[enemy.type]!;
  const inside = world.heroes.filter((h): h is Hero => !!h && h.health > 0 && inArena(arena, h));
  if (enemy.state === EnemyState.Asleep) {
    const standing = world.heroes.filter((h) => h && h.health > 0 && !h.away).length;
    if (inside.filter((h) => !h.away).length * 2 <= standing) return;
    // Nobody waits for these, but they come after the others in a moment: a hero whom the computer
    // plays or leads, or whose player is only just there. Nobody with company is alone.
    const coming = world.heroes.filter((h): h is Hero => !!h && h.health > 0 && (h.bot || h.away));
    scale(world, boss, enemy, [...new Set([...inside, ...coming])]);
    enter(enemy, EnemyState.Recover, RECOVER);
    // Several have none of their own.
    if (world.bosses.length === 1) startIntro(world, enemy.type - 9);
    return;
  }
  if (enemy.state === EnemyState.Dying) {
    enemy.stateTicks--;
    return;
  }
  if (enemy.health <= 0) {
    enter(enemy, EnemyState.Dying, DYING_TICKS);
    fall(world, enemy);
    beaten(world, enemy, boss);
    return;
  }
  scale(world, boss, enemy, inside);
  // Nobody shoots it from the doorway in safety.
  enemy.immune = inside.length === 0;
  heal(world, boss, enemy);
  if (enemy.tauntTicks > 0)
    enemy.tauntTicks = inSight(world.heroes[enemy.taunter]) ? enemy.tauntTicks - 1 : 0;
  if (boss.hall && stepHall(world, enemy, boss, boss.hall)) return;

  if (enemy.state === EnemyState.Charge) {
    // A long rest counts from the beginning of its rush; the usual time stands still for as long.
    if (boss.wait > kind.every) boss.wait--;
    charge(world, enemy);
    return;
  }
  if (boss.wait > 0) boss.wait--;
  if (enemy.state !== EnemyState.Walk) {
    if (--enemy.stateTicks > 0) return;
    if (enemy.state === EnemyState.Windup) {
      enemy.hitMask = 0;
      enter(enemy, EnemyState.Charge, chargeOf(enemy.type).ticks);
      return;
    }
    if (enemy.state === EnemyState.Cast) enter(enemy, EnemyState.Recover, RECOVER);
    else enter(enemy, EnemyState.Walk, 0);
    return;
  }
  if (inside.length === 0) return;
  const share = enemy.health / enemy.maxHealth;
  const conducted = inCastingHall(world);
  if (!conducted && !boss.hall && boss.calls < 2 && share < (2 - boss.calls) / 3) {
    boss.calls++;
    callFiends(world, boss, Math.max(3, boss.scaledFor));
  }
  // The last of the four has no other to wait for, and is angry at any health.
  if (boss.wait === 0 && !(conducted && hasCompany(world, enemy))) {
    const next = nextMove(world, enemy, boss, inside);
    boss.wait = next.then ?? (conducted || share < 1 / 3 ? kind.angry : kind.every);
    beginAttack(world, enemy, boss, next, inside);
    return;
  }
  const target = chooseTarget(world, enemy);
  if (!target) return;
  const [dx, dy] = [target.x - enemy.x, target.y - enemy.y];
  const distance = Math.hypot(dx, dy) || 1;
  [enemy.facingX, enemy.facingY] = [dx / distance, dy / distance];
  const pace = Math.min(kind.speed, Math.max(distance - STOP_AT, 0));
  const to = around(world, enemy, pace);
  if (!to) return;
  // It guards its arena and does not follow anybody out; one step towards the middle always goes.
  const nearer =
    Math.hypot(to.x - arena.x, to.y - arena.y) < Math.hypot(enemy.x - arena.x, enemy.y - arena.y);
  if (nearer || inArena({ ...arena, half: arena.half - kind.radius }, to)) {
    move(world, enemy, to.x - enemy.x, to.y - enemy.y);
  }
}

/**
 * Whether another boss has not fallen yet. One without health still counts until its own turn in this
 * tick: only then does the last one get its pause (`oneLess`).
 */
const hasCompany = ({ enemies }: World, enemy: Enemy): boolean =>
  enemies.some((e) => e !== enemy && isBoss(e.type) && e.state !== EnemyState.Dying);

/** Whether a boss would stand in another one there. */
export const intoAnother = (world: World, enemy: Enemy, at: Point): boolean =>
  world.bosses.length > 1 &&
  standing(world).some(
    (e) => e !== enemy && Math.hypot(e.x - at.x, e.y - at.y) < e.radius + enemy.radius,
  );

/** Turns away from the way ahead, the least first. */
const TURNS = [0, 1, -1, 2, -2, 3, -3].map((n) => (n * Math.PI) / 6);

/** One step the way it faces, or around another boss; undefined if there is no way. */
function around(world: World, enemy: Enemy, pace: number): Point | undefined {
  for (const turn of TURNS) {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const { x, y, facingX, facingY } = enemy;
    const to = {
      x: x + (facingX * cos - facingY * sin) * pace,
      y: y + (facingX * sin + facingY * cos) * pace,
    };
    if (!intoAnother(world, enemy, to)) return to;
  }
  return undefined;
}

/** What it does next. */
export function nextMove(world: World, enemy: Enemy, boss: Boss, inside: Hero[]): Move {
  const { cycle } = BOSSES[enemy.type]!;
  let next = boss.hall?.puzzle === 5 ? HAMMER : cycle[boss.step % cycle.length]!;
  if (next.do === "bell" && bellFor(world, boss, inside).length === 0) next = LITTLE_BELLS;
  return next.kinder && favour(world, enemy.type - 9) ? { ...next, ...next.kinder } : next;
}

export function beginAttack(
  world: World,
  enemy: Enemy,
  boss: Boss,
  next: Move,
  inside: Hero[],
): void {
  boss.step++;
  attack(world, enemy, boss, next, inside);
}

/**
 * Whom the Supper bell can go to: never the same hero twice running, and nobody while there is no
 * friend to stand with.
 */
function bellFor(world: World, boss: Boss, inside: Hero[]): Hero[] {
  if (!(world.hazards & Hazard.Bell) || inside.length < 2) return [];
  return inside.filter((h) => inSight(h) && h.slot !== boss.lastTarget);
}

function attack(world: World, enemy: Enemy, boss: Boss, next: Move, inside: Hero[]): void {
  const percent = inCastingHall(world) ? HALL_DAMAGE[enemy.type - 10] : undefined;
  const party = partyPower(world, boss.scaledFor, boss.share, percent);
  const power = Math.round(party * strengthOf(world, enemy.type - 9));
  const { damage, patch, radius } = next;
  const { Snuffed, None } = Ailment;
  const off = next.ailment === Snuffed && !(world.hazards & Hazard.Snuffed);
  const ailment = off ? None : (next.ailment ?? None);
  // Its number among the attacks: one attack is one volley, and no two bosses share a number.
  const volley = boss.step * world.bosses.length + world.bosses.indexOf(boss);
  const drop = (at: Point, targetSlot: number): void => {
    const hammer = next.do === "hammer";
    const { x, y } = at;
    world.shots.push({
      id: nextId(world),
      x,
      y,
      fuse: fuseOf(radius),
      targetSlot,
      power,
      damage,
      radius,
      patch,
      hammer,
      volley,
      ...(ailment === None ? {} : { ailment }),
    });
  };
  const seen = inside.filter(inSight);
  if (next.do === "bell") {
    const [hero] = shuffled(world.rng, bellFor(world, boss, inside));
    if (!hero) return;
    boss.lastTarget = hero.slot;
    const { x, y, slot } = hero;
    world.shots.push({
      ...{ id: nextId(world), x, y, fuse: BELL_TICKS, targetSlot: slot, radius },
      // Its harm goes by the heroes' own health, so only an intervention makes it weaker.
      power: Math.round(100 * strengthOf(world, enemy.type - 9)),
      bell: true,
    });
    // Rung like the little ones; he walks on while it hangs.
    enter(enemy, EnemyState.Cast, SHOT_FUSE);
    return;
  }
  if (next.do === "rush") {
    const taunter = enemy.tauntTicks > 0 ? seen.find((h) => h.slot === enemy.taunter) : undefined;
    const others = seen.filter((h) => h.slot !== boss.lastTarget);
    const target = taunter ?? shuffled(world.rng, others.length > 0 ? others : seen)[0];
    if (!target) return;
    boss.lastTarget = enemy.targetSlot = target.slot;
    const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y) || 1;
    enemy.facingX = (target.x - enemy.x) / distance;
    enemy.facingY = (target.y - enemy.y) / distance;
    enter(enemy, EnemyState.Windup, SHOT_FUSE);
    return;
  }
  enter(enemy, EnemyState.Cast, fuseOf(radius));
  if (next.do === "ring") {
    drop(enemy, -1);
  } else if (next.do === "hammer") {
    const target = hammerTarget(world, enemy, boss.hall!, seen);
    if (target) drop(target, target.slot);
  } else {
    const targets = shuffled(world.rng, seen).slice(0, next.count);
    for (const hero of targets) drop(hero, hero.slot);
    for (let i = targets.length; next.fill && i < next.count! && seen.length > 0; i++) {
      const near = seen[i % seen.length]!;
      const angle = world.rng.range(0, Math.PI * 2);
      drop({ x: near.x + Math.cos(angle) * 110, y: near.y + Math.sin(angle) * 110 }, -1);
    }
  }
}

/** Whether this circle is of another boss than this one, and not of a fiend. */
export const byAnother = ({ bosses }: World, boss: Boss, { volley }: Shot): boolean =>
  volley !== undefined && bosses[volley % bosses.length] !== boss;

/** One of several has fallen: what it threw goes with it, and the others fight on. */
function oneLess(world: World, enemy: Enemy, boss: Boss): void {
  const rings = BOSSES[enemy.type]!.cycle.some((move) => move.do === "bell");
  world.shots = world.shots.filter((shot) =>
    shot.bell ? !rings : shot.volley === undefined || byAnother(world, boss, shot),
  );
  // Nobody needs the King's puzzle any more.
  delete boss.hall;
  const [last, ...more] = standing(world);
  if (!inCastingHall(world) || !last || more.length > 0) return;
  // From here on by its own clock, but not into what it has thrown already.
  const own = world.bosses.find(({ id }) => id === last.id)!;
  own.wait = Math.max(FIRST_ATTACK, ...world.shots.map((shot) => shot.fuse));
}

function beaten(world: World, enemy: Enemy, boss: Boss): void {
  const { level = 1 } = world.room;
  if (hasCompany(world, enemy)) {
    oneLess(world, enemy, boss);
    return;
  }
  // In a hall nothing counts once the run is over: an arrow in the air wins nothing for the fallen.
  const counts = !isHall(level) || world.result === RunResult.None;
  if (counts) world.bossesBeaten = Math.max(world.bossesBeaten, bossOf(level));
  // Whoever it called goes with it, and nothing it threw lands any more.
  for (const other of world.enemies) {
    if (other !== enemy && inArena(world.room.arena!, other)) other.health = 0;
  }
  world.shots = [];
  world.zones = world.zones.filter((z) => z.kind !== Missile.Patch);
  if (isHall(level)) {
    if (world.result === RunResult.None) world.result = RunResult.Won;
    return;
  }
  for (let i = 0; i < BOSS_GEAR; i++) shareGear(world, enemy, LEAST_RARITY[bossOf(level) - 1]);
  reward(world, enemy);
}

export const bossPatch = (world: World, at: Point, radius: number): void => {
  world.zones.push({
    id: nextId(world),
    kind: Missile.Patch,
    x: at.x,
    y: at.y,
    ticks: PATCH_TICKS,
    total: PATCH_TICKS,
    radius,
    might: 0,
    owner: -1,
  });
};
