import {
  Button,
  HOST_SLOT,
  HeroClass,
  MAX_PLAYERS,
  clampStick,
  type HeroClassValue,
  type InputPacket,
  type QuestState,
} from "@couch-crawl/protocol";
import { assistAim, type Target } from "./aim";
import {
  ALL_HAZARDS,
  counter,
  noAilment,
  stepAilments,
  turned,
  type AilmentValue,
} from "./ailments";
import { noAid, noDodge } from "./clear";
import { Rng } from "./rng";
import { generateFloor } from "./floor";
import { stepDoors } from "./doors";
import { bringGhost, moveGhost, type Ghost } from "./ghost";
import { stepExplore } from "./explore";
import type { Felt } from "./felt";
import { passOnChests, stepChests, takeChests, type Chest } from "./chests";
import { Boon, noBoons, startCamp, stepCamp } from "./boons";
import { barred, type Boss } from "./bosses";
import type { Conductor } from "./conductor";
import { noGear, stepGear } from "./gear";
import { clearShop, leaveShop, stepShop, type Proposal, type Purchase } from "./merchant";
import { newSecretState, secretFound, stepSecret, type SecretState } from "./secrets";
import { countShrines, Shrine, stepShrine, type ShrineValue } from "./shrines";
import { DOOR_KEYS, FIRST_STAFF, KEY_LIES, STAFF, enterQuests, stepQuests } from "./quests";
import { cooldownOf, heroSpeed, maxHealth } from "./strength";
import { hasSecondWind, stepRevive } from "./revive";
import {
  FINAL_FLOOR,
  FOUNDRY_FIRST,
  RunResult,
  beyond,
  bossesBefore,
  isHall,
  leadsToHall,
  loadsOnArrival,
  newStats,
  type HeroStats,
  type RunResultValue,
} from "./run";
import { Difficulty, stepRecovery, type DifficultyValue } from "./recovery";
import { stepLoot, stepTraps, TrapPhase, type Drop, type TrapState, DropKind } from "./loot";
import { collide, lineOfSight, openRoom, type Point, type Room, openSecret } from "./room";

import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  CLEARED_TICKS,
  DEPART_TICKS,
  EXIT_RADIUS,
  DODGE_COOLDOWN,
  DODGE_COST,
  DODGE_INVULNERABLE_TICKS,
  DODGE_STEP,
  DODGE_TICKS,
  HERO_RADIUS,
  HERO_SPEED,
  HOP_LEAP_TICKS,
  HOP_PACE,
  HOP_TICKS,
  LOAD_LEAST_TICKS,
  LOAD_TICKS,
  STAIR_ARRIVAL,
  STAIR_RADIUS,
  STAIR_GATHER,
  STAIR_TICKS,
  TICK_SECONDS,
} from "./constants";
import { stepEnemies, type Enemy, type Shot } from "./enemies";
import { POTIONS_AT_START, act, stepGuard, tickTimers } from "./abilities";
import { stepBolts, stepBurns, stepMarks, stepZones, type Bolt, type Zone } from "./bolts";
import { Action, CLASSES, RESOURCE_MAX, kitOf, type ActionValue } from "./classes";

export interface Hero {
  slot: number;
  heroClass: HeroClassValue;
  x: number;
  y: number;
  /** Unit vector of the last non-zero move direction. */
  facingX: number;
  facingY: number;
  /** Unit vector attacks and skills go towards: the mouse aim, or aim assist. */
  aimX: number;
  aimY: number;
  health: number;
  dodgeTicks: number;
  /** Left of a hop, the dodge of whoever cannot pay for a real one. */
  hopTicks: number;
  dodgeCooldown: number;
  dodgeHeld: boolean;
  invulnTicks: number;
  /** While above 0 enemies do not see the hero, and closed doors do not stop them. */
  stealthTicks: number;
  /** Attack buttons that were down in the last tick: only a new press ends Stealth. */
  strikesHeld: number;
  /** Grit, Mana or Focus: 0 to `RESOURCE_MAX`. */
  resource: number;
  resourceTicks: number;
  prevButtons: number;
  attackCooldown: number;
  /** Skills 1 to 4 and the ultimate. */
  skillCooldown: number[];
  potionCooldown: number;
  /** How many are left: `POTIONS_MOST` at most, and a camp fills them up. */
  potions: number;
  /** A skill pressed early: 1 to 5, or 0. */
  queuedSkill: number;
  queuedTicks: number;
  /** The slot the player pointed at with that press, or -1. */
  queuedTarget: number;
  actionTicks: number;
  action: ActionValue;
  /** How far a downed hero is on the way back up. */
  reviveTicks: number;
  /** The same for getting up alone, which works once a floor (revive.ts). */
  windTicks: number;
  secondWindUsed: boolean;
  stats: HeroStats;
  /** How many of each boon (boons.ts), the three on offer in a camp and which one was taken. */
  boons: number[];
  /** Rarity of weapon, armour and charm (gear.ts); 0: none. */
  gear: number[];
  offer: number[];
  picked: number;
  /** Wants nothing more from the merchant in this camp, and has had her soup on this floor. */
  shopped: boolean;
  soup: boolean;
  /** What a Mend still gives (abilities.ts): for how long, how much in all, and whose it is, or -1. */
  mendTicks: number;
  mendTotal: number;
  mendBy: number;
  /**
   * Left of the own Brace, of a Cleric's Inspire and of the own Guardian; and whether anybody's Guardian
   * covers this hero right now.
   */
  braceTicks: number;
  inspireTicks: number;
  guardianTicks: number;
  guarded: boolean;
  /**
   * A Rogue's: left of Quick Hands and of Everywhere at Once, and how long the next blow deals double
   * after the Soot.
   */
  quickTicks: number;
  danceTicks: number;
  ambushTicks: number;
  /** The shrine whose boon is running, and how long it still does (shrines.ts). */
  shrine: ShrineValue;
  shrineTicks: number;
  /** Percent of `HERO_SPEED`. */
  speed: number;
  /** An attack was pressed while it could not start yet: it comes as soon as it can. */
  attackQueued: boolean;
  /** While above 0 the hero walks at half speed. */
  slowTicks: number;
  /**
   * What an elite or boss has left on the hero (ailments.ts), how much longer it lasts, and then
   * how long no other sticks; how far a friend beside them is with taking it off, and whether one is
   * there right now.
   */
  ailment: AilmentValue;
  ailmentTicks: number;
  ailmentPause: number;
  /** How long no confusion sticks after the last one; kept over floors and falls. */
  confusePause: number;
  helpTicks: number;
  helped: boolean;
  /** Left of the own Taunt, and arrows shot so far: some boons count them. */
  shoutTicks: number;
  arrows: number;
  /** Nobody is at the controls: not counted when the party gathers on stairs. */
  away: boolean;
  /**
   * A bot plays the hero for a player who will be back (standIn.ts); then they are `away` too. What
   * the bot does is not counted for them.
   */
  bot: boolean;
  /**
   * The computer's own hero, whom no person has ever played: the healers and bots of local play
   * (apps/game/src/bots.ts). In a session nobody is one, not even while a bot stands in.
   */
  helper: boolean;
  /** With a bot: the player is still connected, so their boon cards wait for them. */
  expected: boolean;
  /** Has used the stairs they stand at, to say they want to go. */
  ready: boolean;
  /** Their computer is still loading this floor; whoever runs the world says so. */
  loading: boolean;
}

/** What `moveHero` reads and writes; a client predicts exactly this. */
export type Movable = Pick<
  Hero,
  "x" | "y" | "facingX" | "facingY" | "dodgeTicks" | "dodgeCooldown" | "dodgeHeld" | "invulnTicks"
> &
  Partial<
    Pick<
      Hero,
      | "health"
      | "resource"
      | "hopTicks"
      | "stealthTicks"
      | "strikesHeld"
      | "speed"
      | "slowTicks"
      | "ailment"
      | "ailmentTicks"
    >
  >;

export interface World {
  seed: number;
  /** Fixed for the world's life. */
  difficulty: DifficultyValue;
  tick: number;
  rng: Rng;
  /** Indexed by slot; `undefined` means the slot is free. */
  heroes: (Hero | undefined)[];
  /** The host of a kick-off, who counts for nothing (ghost.ts). */
  ghost?: Ghost | undefined;
  enemies: Enemy[];
  /** Spore shots on their way down. */
  shots: Shot[];
  /** Light and arrows of the heroes in flight, and circles and nets on the floor. */
  bolts: Bolt[];
  zones: Zone[];
  /** Last id given to an enemy, shot, bolt or zone. */
  nextId: number;
  /** Walls, doors, spawn, exit and pack spots. Opening a door changes its cells. */
  room: Room;
  /** By index of the room's doors. */
  doorsOpen: boolean[];
  /** Shut by hand: does not open again just because a hero stands by. */
  doorsHeld: boolean[];
  /** By index of the room's containers and traps. */
  broken: boolean[];
  traps: TrapState[];
  drops: Drop[];
  /** With a name on each, from a secret or a boss (chests.ts). */
  chests: Chest[];
  /** Shared by the party and kept from floor to floor. */
  gold: number;
  /** Whether packs appear; off in tests and in the lobby. */
  spawnPacks: boolean;
  /** By index of the room's pack spots: its pack has appeared. */
  packsSpawned: boolean[];
  /** Every pack has appeared and is beaten. */
  exitOpen: boolean;
  /** Won or wiped: the run is over and only a restart helps. */
  result: RunResultValue;
  /** Left of the camp in which everybody picks a boon; nothing else moves meanwhile. */
  campTicks: number;
  /** For somebody who plays alone: a camp waits for them however long they take. */
  patient?: boolean | undefined;
  /**
   * Which bosses are introduced (intro.ts), one bit for each; what is left of the introduction
   * being shown, in which nothing else moves; and those that have had their own in this run.
   */
  intros: number;
  introTicks: number;
  introsSeen: number;
  /** What is up for the vote at the merchant's (merchant.ts), and what was bought for this floor. */
  proposals: Proposal[];
  bought: Purchase[];
  /** By level, one bit each: the floors whose map the party has from the floorkeeper (keeper.ts). */
  floorMaps: number;
  /** The merchant's wick is still there: the next who would stay down gets up alone. */
  wick: boolean;
  /** How long the run has taken, and how much of it on each floor, by level (hints.ts). */
  runTicks: number;
  floorTicks: number[];
  /** One bit for every floor whose secret has been found, and how far this floor's is (secrets.ts). */
  found: number;
  secret: SecretState;
  /** How many shrines stand on this floor, and by level one bit for each that has been taken. */
  shrineCount: number;
  shrineUsed: number[];
  /** By level: the most there have been, so that a floor seen again has them all. */
  shrineStood: number[];
  /** For the end of the run: enemies beaten, heroes helped up, bosses beaten. */
  fallen: number;
  revives: number;
  bossesBeaten: number;
  /**
   * The bosses of this floor in the order of its arena, once they are there; the fallen stay in the
   * list.
   */
  bosses: Boss[];
  /** By boss, 0 to 3: how often divine intervention has weakened it (bosses.ts). */
  interventions: number[];
  /** The same for those who fight together in one arena: apart from what each had before. */
  interventionsTogether: number;
  /** Gives the four bosses their turns, once they are awake (conductor.ts). */
  conductor?: Conductor | undefined;
  /** Which puzzle the last boss sets, 1 to 5; 0: as the seed says. */
  puzzle: number;
  /** Which of the ailments are about (`Hazard`): all, but where one is measured without. */
  hazards: number;
  /** Which quests are on (quests.ts), one bit for each; set before the run and then left alone. */
  quests: number;
  /** By quest: one bit for every cage opened, every sealed door and every step done. */
  questDone: QuestState["done"];
  /** Of this floor, by index of `questSpots`: ticks of work, and how long a winch or lock holds. */
  questWork: number[];
  questLatch: number[];
  /** The party's keys to cages. */
  cageKeys: number;
  /** Who has each key to the sealed doors: a slot, `KEY_LIES` or `KEY_USED`. */
  keyHolder: number[];
  /** Prisoners freed since the last camp, and the gold that came of it in this floor's. */
  gifts: number;
  giftGold: number;
  /** One bit for every place whose door the merchant has told about. */
  rubbed: number;
  /** Ticks left of the pause after a hero reached the open exit; 0 otherwise. */
  clearedTicks: number;
  /** On the floor above a hall: left until the whole party goes down to it; 0: nobody has begun. */
  departTicks: number;
  /** In a hall or the Foundry: how much longer it waits at most for those still loading it. */
  loadTicks: number;
  /** Which way that pause leads: 1 down, -1 up. */
  travel: 1 | -1;
  /** The lowest floor reached; the floors above it stay empty from then on. */
  deepest: number;
  /** What was broken on the deepest floor when the party went back up from it. */
  deepBroken: boolean[];
  /** Squares of this floor that any hero has seen (explore.ts), in the order they were found. */
  explored: Set<number>;
  /** The same of the floors the party has left, by level. */
  exploredBefore: Map<number, Set<number>>;
  /**
   * What the heroes' blows and heals have done, for numbers on the screen (felt.ts): only where
   * somebody asks for it by putting a list here, and takes it away again. No part of a save, nor of
   * `hashWorld`.
   */
  felt?: Felt[] | undefined;
}

export type HeroInput = Pick<
  InputPacket,
  "stickX" | "stickY" | "buttons" | "aimX" | "aimY" | "target"
>;
/** By slot; the ghost's is `HOST_SLOT`. */
export type Inputs = ReadonlyMap<number, HeroInput>;

/** The default room for tests: no walls, no packs. */
export const ARENA: Room = openRoom(ARENA_WIDTH, ARENA_HEIGHT);

export function createWorld(
  seed: number,
  room: Room = ARENA,
  difficulty: DifficultyValue = Difficulty.Relaxed,
): World {
  return {
    seed,
    difficulty,
    tick: 0,
    rng: new Rng(seed),
    heroes: new Array<Hero | undefined>(MAX_PLAYERS).fill(undefined),
    enemies: [],
    shots: [],
    bolts: [],
    zones: [],
    nextId: 0,
    room: { ...room, solid: room.solid.slice() },
    doorsOpen: room.doors.map(() => false),
    doorsHeld: room.doors.map(() => false),
    broken: room.containers.map(() => false),
    traps: room.traps.map(() => ({ phase: TrapPhase.Armed, ticks: 0 })),
    drops: [],
    chests: [],
    gold: 0,
    spawnPacks: false,
    packsSpawned: room.packs.map(() => false),
    exitOpen: false,
    clearedTicks: 0,
    departTicks: 0,
    loadTicks: 0,
    travel: 1,
    deepest: room.level ?? 1,
    deepBroken: [],
    explored: new Set(),
    exploredBefore: new Map(),
    result: RunResult.None,
    campTicks: 0,
    patient: false,
    intros: 0,
    introTicks: 0,
    introsSeen: 0,
    proposals: [],
    bought: [],
    floorMaps: 0,
    wick: false,
    runTicks: 0,
    floorTicks: [],
    found: 0,
    secret: newSecretState(),
    shrineCount: 0,
    shrineUsed: [],
    shrineStood: [],
    fallen: 0,
    revives: 0,
    // Whoever starts further down has them behind them.
    bossesBeaten: bossesBefore(room.level ?? 1),
    bosses: [],
    interventions: [0, 0, 0, 0],
    interventionsTogether: 0,
    puzzle: 0,
    hazards: ALL_HAZARDS,
    quests: 0,
    questDone: [0, 0, 0, 0, 0, 0],
    questWork: [],
    questLatch: [],
    cageKeys: 0,
    keyHolder: new Array<number>(DOOR_KEYS).fill(KEY_LIES),
    gifts: 0,
    giftGold: 0,
    rubbed: 0,
  };
}

const noCooldowns = (): number[] => [0, 0, 0, 0, 0];

/** Adds a hero in the first free slot, or the requested one. Returns the slot, or -1 when full. */
export function addHero(
  world: World,
  requestedSlot?: number,
  heroClass: HeroClassValue = HeroClass.Warrior,
): number {
  let slot: number;
  if (requestedSlot !== undefined) {
    if (requestedSlot < 0 || requestedSlot >= MAX_PLAYERS) return -1;
    if (world.heroes[requestedSlot] !== undefined) return -1;
    slot = requestedSlot;
  } else {
    slot = world.heroes.findIndex((hero) => hero === undefined);
    if (slot === -1) return -1;
  }
  const { x, y } = spawnPoint(world);
  world.heroes[slot] = {
    slot,
    heroClass,
    x,
    y,
    facingX: 0,
    facingY: 1,
    aimX: 0,
    aimY: 1,
    health: CLASSES[heroClass].maxHealth,
    ...noDodge(),
    dodgeCooldown: 0,
    dodgeHeld: false,
    invulnTicks: 0,
    stealthTicks: 0,
    strikesHeld: 0,
    resource: RESOURCE_MAX,
    resourceTicks: 0,
    prevButtons: 0,
    attackCooldown: 0,
    skillCooldown: noCooldowns(),
    potionCooldown: 0,
    potions: POTIONS_AT_START,
    queuedSkill: 0,
    queuedTicks: 0,
    queuedTarget: -1,
    actionTicks: 0,
    action: Action.None,
    reviveTicks: 0,
    windTicks: 0,
    secondWindUsed: false,
    stats: newStats(),
    boons: noBoons(),
    gear: noGear(),
    offer: [],
    picked: -1,
    shopped: false,
    soup: false,
    mendTicks: 0,
    mendTotal: 0,
    mendBy: -1,
    ...noAid(),
    shrine: Shrine.None,
    shrineTicks: 0,
    speed: CLASSES[heroClass].speed,
    attackQueued: false,
    slowTicks: 0,
    ...noAilment(),
    confusePause: 0,
    shoutTicks: 0,
    arrows: 0,
    away: false,
    bot: false,
    helper: false,
    expected: false,
    ready: false,
    loading: false,
  };
  return slot;
}

/** Makes a hero one of another class, fresh as at the start; a downed one stays down. */
export function setClass(hero: Hero, heroClass: HeroClassValue): void {
  hero.heroClass = heroClass;
  if (hero.health > 0) hero.health = maxHealth(hero);
  hero.speed = heroSpeed(hero);
  hero.stealthTicks = 0;
  hero.resource = RESOURCE_MAX;
  hero.resourceTicks = 0;
  hero.attackCooldown = 0;
  hero.skillCooldown = noCooldowns();
  hero.queuedSkill = 0;
  hero.actionTicks = 0;
  hero.action = Action.None;
  Object.assign(hero, noAid());
}

/** The player's own wish, which is granted only on the surface. */
export function chooseClass(world: World, slot: number, heroClass: HeroClassValue): boolean {
  const hero = world.heroes[slot];
  if (!hero || world.room.level !== 0) return false;
  if (hero.heroClass !== heroClass) setClass(hero, heroClass);
  return true;
}

/** Near the room's spawn or stairs with a small seeded offset so heroes do not stack. */
function spawnPoint(world: World): { x: number; y: number } {
  const { room } = world;
  // Coming from below, the party arrives at the stairs down.
  const stairs = world.travel === -1 ? room.exit : room.up;
  const [x, y, spread] = stairs
    ? [stairs.x, stairs.y + STAIR_ARRIVAL, 15]
    : [room.spawn.x, room.spawn.y, 40];
  return collide(
    room,
    x + world.rng.range(-spread, spread),
    y + world.rng.range(-spread, spread),
    HERO_RADIUS,
  );
}

export function removeHero(world: World, slot: number): boolean {
  if (world.heroes[slot] === undefined) return false;
  // While the hero is still here: with nobody else, their chests are opened for them.
  passOnChests(world, slot);
  world.heroes[slot] = undefined;
  // Whoever gets the slot next has not made what still lies there.
  for (const zone of world.zones) if (zone.owner === slot) zone.owner = -1;
  for (const enemy of world.enemies) if (enemy.burnBy === slot) enemy.burnBy = -1;
  for (const hero of world.heroes) if (hero?.mendBy === slot) hero.mendBy = -1;
  leaveShop(world, slot);
  return true;
}

export function heroCount(world: World): number {
  let count = 0;
  for (const hero of world.heroes) if (hero !== undefined) count++;
  return count;
}

const NEUTRAL: HeroInput = { stickX: 0, stickY: 0, buttons: 0 };

/** Advances the world by exactly one tick. Missing inputs count as a neutral stick. */
export function step(world: World, inputs: Inputs): void {
  // The time runs in the camp too, but some of it is left after that for whoever still needs it.
  if (world.loadTicks > 0) world.loadTicks--;
  if (world.campTicks > 0 || world.introTicks > 0 || awaitsLoading(world)) {
    // Keys held now are not pressed anew when it goes on.
    for (const hero of world.heroes) {
      if (hero) hero.prevButtons = inputs.get(hero.slot)?.buttons ?? hero.prevButtons;
    }
    if (world.introTicks > 0) world.introTicks--;
    else if (world.campTicks > 0) {
      stepCamp(world);
      if (world.campTicks === 0 && loadsOnArrival(world.room.level)) {
        world.loadTicks = Math.max(world.loadTicks, LOAD_LEAST_TICKS);
      }
    }
    if (world.campTicks === 0 && !awaitsLoading(world)) world.loadTicks = 0;
    world.tick++;
    return;
  }
  world.loadTicks = 0;
  if (world.spawnPacks && world.result === RunResult.None) {
    world.runTicks++;
    const level = world.room.level ?? 0;
    world.floorTicks[level] = (world.floorTicks[level] ?? 0) + 1;
  }
  if (world.ghost) moveGhost(world.ghost, inputs.get(HOST_SLOT) ?? NEUTRAL, world.room);
  countShrines(world);
  const deeds = world.heroes.map((hero) => (hero?.bot ? { ...hero.stats } : undefined));
  for (const hero of world.heroes) {
    if (hero === undefined) continue;
    const given = inputs.get(hero.slot);
    const input = given ?? NEUTRAL;
    tickTimers(hero);
    const hidden = hero.stealthTicks > 0;
    const { strikesHeld } = hero;
    moveHero(hero, input, world.room);
    // Nothing heard from the player is not a key let go: it would count as pressed anew later.
    if (!given) hero.strikesHeld = strikesHeld;
    if (hidden && hero.stealthTicks === 0) unveil(hero);
    applyAim(hero, input, world.enemies, world.room);
    confirmStairs(world, hero, input.buttons);
    stepShrine(world, hero, input.buttons);
    act(world, hero, input);
  }
  stepGuard(world);
  stepBolts(world);
  stepMarks(world);
  stepZones(world);
  stepBurns(world);
  stepDoors(world, (hero, to) => {
    // Where a confused hero goes, not where the keys point.
    const given = inputs.get(world.heroes.indexOf(hero));
    const input = given && counter(hero, given);
    return !!input && input.stickX * (to.x - hero.x) + input.stickY * (to.y - hero.y) > 0;
  });
  stepRevive(world);
  stepAilments(world);
  stepQuests(world);
  stepSecret(world);
  stepLoot(world);
  stepChests(world);
  stepTraps(world);
  stepEnemies(world);
  stepRecovery(world);
  stepExplore(world);
  stepShop(world);
  // A bot earns nobody an award.
  world.heroes.forEach((hero, slot) => {
    if (hero && deeds[slot]) hero.stats = deeds[slot];
  });
  stepExit(world);
  world.tick++;
}

/** Stealth or Soot has ended: now its wait begins, and a Rogue's chance to strike from nowhere. */
function unveil(hero: Hero): void {
  const { stealth } = kitOf(hero);
  if (!stealth) return;
  const { cooldown, ambush = 0 } = stealth;
  hero.skillCooldown[2] = cooldownOf(hero, cooldown);
  hero.ambushTicks = hero.health > 0 ? ambush : 0;
}

const awaitsLoading = (world: World): boolean =>
  world.loadTicks > 0 && world.heroes.some((hero) => hero?.loading && !hero.away);

/** The door of a hall locks behind the party, and so does the one from the last hall to the Foundry. */
export const wayUp = (room: Room): Point | undefined =>
  isHall(room.level) || room.level === FOUNDRY_FIRST ? undefined : room.up;

/**
 * The last boss is beaten and the party goes on into the Old Foundry, as it stands (docs/specs/foundry.md).
 * The run stays won: `kingBeaten`. False where there is nothing to go on from.
 */
export function goDeeper(world: World): boolean {
  if (world.room.level !== FINAL_FLOOR || world.result !== RunResult.Won) return false;
  Object.assign(world, { result: RunResult.None, travel: 1, clearedTicks: STAIR_TICKS });
  return true;
}

/** Using a staircase says one wants to take it; walking away takes that back. */
function confirmStairs(world: World, hero: Hero, buttons: number): void {
  const { room, exitOpen } = world;
  // One is enough for a hall: a click while the boss still stood must not count later.
  const shut = leadsToHall(room.level) && !exitOpen;
  const at = [wayUp(room), shut ? undefined : room.exit].some(
    (stairs) => stairs && Math.hypot(hero.x - stairs.x, hero.y - stairs.y) <= STAIR_RADIUS,
  );
  if (!at || hero.health === 0) hero.ready = false;
  else if (buttons & ~hero.prevButtons & Button.Use) hero.ready = true;
}

/**
 * Notices the party leaving by the stairs, or all of it going down, and brings the next floor.
 */
function stepExit(world: World): void {
  if (world.result !== RunResult.None) return;
  const { exit } = world.room;
  // The party is on its way, whatever happens in the pause before it arrives.
  if (world.clearedTicks > 0) {
    if (--world.clearedTicks === 0) resetRoom(world);
    return;
  }
  const present = world.heroes.filter((h): h is Hero => h !== undefined);
  // Nobody is left to revive anybody, and nobody gets up alone.
  const lost = (h: Hero): boolean => h.health === 0 && !hasSecondWind(world, h);
  if (world.spawnPacks && present.length > 0 && present.every(lost)) {
    world.result = RunResult.Wiped;
    world.departTicks = 0;
    return;
  }
  const standing = present.filter((h) => h.health > 0 && !h.away);
  const near = (h: Hero, at: Point, reach: number): boolean =>
    Math.hypot(h.x - at.x, h.y - at.y) <= reach;
  const assembled = (at: Point): boolean =>
    standing.length > 0 && standing.every((h) => near(h, at, STAIR_GATHER));
  /** Everybody standing is near, and more than half of them have used the stairs. */
  const gathered = (at: Point): boolean =>
    assembled(at) && standing.filter((h) => h.ready).length * 2 > standing.length;
  const leave = (travel: 1 | -1, ticks: number): void => {
    world.travel = travel;
    world.clearedTicks = ticks;
  };
  const { level } = world.room;
  if (world.departTicks > 0 && exit) {
    if (--world.departTicks === 0 || assembled(exit)) {
      world.departTicks = 0;
      leave(1, STAIR_TICKS);
    }
    return;
  }
  const up = wayUp(world.room);
  if (up && gathered(up)) return leave(-1, STAIR_TICKS);
  if (!exit) return;
  // Whoever finds the way down may take it, unless a boss sleeps before it; before the run starts
  // nobody leaves.
  world.exitOpen = world.spawnPacks && !barred(world);
  if (!world.exitOpen) return;
  // A hand-made map has no floors and no stairs to click: walking onto its exit is enough.
  if (level === undefined) {
    if (standing.some((h) => Math.hypot(h.x - exit.x, h.y - exit.y) <= EXIT_RADIUS)) {
      leave(1, CLEARED_TICKS);
    }
  } else if (leadsToHall(level)) {
    // To a hall the party goes as a whole, for there is no way back: the first to take the
    // stairs begins the countdown, and walking away does not end it.
    if (!standing.some((h) => h.ready && near(h, exit, STAIR_RADIUS))) return;
    if (assembled(exit)) leave(1, STAIR_TICKS);
    else world.departTicks = DEPART_TICKS;
  } else if (gathered(exit)) {
    leave(1, STAIR_TICKS);
  }
}

/**
 * After the pause on the stairs: the next floor down or up, heroes beside the stairs with full
 * health, and packs back to their spots unless the party has been below that floor before.
 */
export function resetRoom(world: World): void {
  const { room } = world;
  let cleared = false;
  let found = false;
  if (room.seed !== undefined) {
    const level = beyond(room.level ?? 1, world.travel);
    found = level > world.deepest;
    if (found) {
      for (const hero of world.heroes) if (hero) hero.secondWindUsed = false;
    }
    if (world.travel === -1 && room.level === world.deepest) world.deepBroken = world.broken;
    cleared = level < world.deepest;
    world.deepest = Math.max(world.deepest, level);
    world.exploredBefore.set(room.level ?? 1, world.explored);
    world.explored = world.exploredBefore.get(level) ?? new Set();
    // A floor's seed is that of the run and its level.
    const next = generateFloor((room.seed + level - (room.level ?? 1)) >>> 0, level);
    world.room = next;
    world.doorsOpen = next.doors.map(() => false);
    world.doorsHeld = next.doors.map(() => false);
  }
  const floor = world.room;
  // What was broken above stays broken: no gold twice.
  const returning = floor.level === world.deepest && world.travel === 1;
  world.broken = floor.containers.map((_, i) => cleared || (returning && !!world.deepBroken[i]));
  if (returning) world.deepBroken = [];
  world.traps = floor.traps.map(() => ({ phase: TrapPhase.Armed, ticks: 0 }));
  for (const drop of world.drops) if (drop.kind === DropKind.Gear) stepGear(world, drop, true);
  takeChests(world);
  world.chests = [];
  // An unsolved secret starts afresh; a solved one is shown solved.
  world.secret = newSecretState();
  for (const i of floor.secret?.containers ?? []) world.broken[i] = secretFound(world);
  if (secretFound(world)) world.room = openSecret(world.room);
  world.drops = [];
  world.packsSpawned = floor.packs.map(() => cleared);
  world.bosses = [];
  world.conductor = undefined;
  world.shrineCount = 0;
  world.departTicks = 0;
  world.loadTicks = loadsOnArrival(floor.level) ? LOAD_TICKS : 0;
  world.exitOpen = world.spawnPacks && !barred(world);
  world.enemies = [];
  world.shots = [];
  world.bolts = [];
  world.zones = [];
  clearShop(world);
  enterQuests(world);
  for (const hero of world.heroes) {
    if (!hero) continue;
    // The stairs end Stealth like anything else does: with its wait.
    if (hero.stealthTicks > 0) unveil(hero);
    Object.assign(hero, spawnPoint(world), {
      health: maxHealth(hero),
      ...noDodge(),
      stealthTicks: 0,
      windTicks: 0,
      attackQueued: false,
      slowTicks: 0,
      mendTicks: 0,
      ...noAid(),
      ...noAilment(),
      reviveTicks: 0,
      ready: false,
    });
  }
  bringGhost(world);
  if (found && floor.level! > 1) startCamp(world);
}

/** Percent of `HERO_SPEED` right now. */
export const paceOf = (hero: Pick<Movable, "speed" | "slowTicks">): number =>
  Math.round((hero.speed ?? 100) * (hero.slowTicks ? 0.5 : 1));

/** What ends Stealth: the third skill is Stealth itself. */
const STRIKES = Button.Attack | Button.Skill1 | Button.Skill2 | Button.Skill4 | Button.Skill5;

/** Counts Stealth down, and ends it with a new press of an attack or a fall. */
function stepStealth(hero: Movable, buttons: number, room: Room): void {
  const strikes = buttons & STRIKES;
  const struck = (strikes & ~(hero.strikesHeld ?? 0)) !== 0;
  hero.strikesHeld = strikes;
  if (!hero.stealthTicks) return;
  hero.stealthTicks = struck || hero.health === 0 ? 0 : hero.stealthTicks - 1;
  if (hero.stealthTicks === 0) leaveDoor(room, hero);
}

/** Out of a closed door, to the side the hero's middle is nearer to; south or east on a tie. */
function leaveDoor(room: Room, hero: Point): void {
  const reach = room.tile / 2 + HERO_RADIUS;
  for (const door of room.doors) {
    if (!room.solid[door.cells[0]!]) continue;
    const alongX = door.cells[1]! - door.cells[0]! === 1;
    const [across, along] = alongX
      ? [hero.y - door.y, hero.x - door.x]
      : [hero.x - door.x, hero.y - door.y];
    if (Math.abs(across) >= reach || Math.abs(along) >= (door.cells.length * room.tile) / 2) {
      continue;
    }
    const out = across < 0 ? -reach : reach;
    if (alongX) hero.y = door.y + out;
    else hero.x = door.x + out;
  }
}

/**
 * One tick of a hero's own movement, dodge and Stealth included. The server runs it in `step`, and a
 * client runs the same code to predict its hero.
 */
export function moveHero(
  hero: Movable,
  input: Pick<InputPacket, "stickX" | "stickY"> & { buttons?: number },
  room: Room = ARENA,
): void {
  stepStealth(hero, input.buttons ?? 0, room);
  // A hero who is down stays where they fell.
  const stick = hero.health === 0 ? { x: 0, y: 0 } : clampStick(input.stickX, input.stickY);
  if (turned(hero)) [stick.x, stick.y] = [-stick.x, -stick.y];
  if (hero.health === 0) Object.assign(hero, noDodge());
  const length = Math.hypot(stick.x, stick.y);
  if (hero.dodgeCooldown > 0) hero.dodgeCooldown--;
  // No steering during a dodge or a hop.
  if (hero.dodgeTicks === 0 && !hero.hopTicks && length > 0) {
    hero.facingX = stick.x / length;
    hero.facingY = stick.y / length;
  }
  const held = ((input.buttons ?? 0) & Button.Dodge) !== 0;
  if (held && !hero.dodgeHeld && hero.dodgeCooldown === 0 && hero.health !== 0) {
    hero.dodgeCooldown = DODGE_COOLDOWN;
    const { resource = 0 } = hero;
    if (resource >= DODGE_COST) {
      hero.resource = resource - DODGE_COST;
      hero.dodgeTicks = DODGE_TICKS;
      hero.invulnTicks = Math.max(hero.invulnTicks, DODGE_INVULNERABLE_TICKS);
    } else hero.hopTicks = HOP_TICKS;
  }
  hero.dodgeHeld = held;
  const speed = (HERO_SPEED * paceOf(hero)) / 100;
  let dx = stick.x * speed * TICK_SECONDS;
  let dy = stick.y * speed * TICK_SECONDS;
  if (hero.dodgeTicks > 0) {
    dx = hero.facingX * DODGE_STEP;
    dy = hero.facingY * DODGE_STEP;
    hero.dodgeTicks--;
  } else if (hero.hopTicks) {
    const pace = hero.hopTicks > HOP_TICKS - HOP_LEAP_TICKS ? HOP_PACE * speed * TICK_SECONDS : 0;
    dx = hero.facingX * pace;
    dy = hero.facingY * pace;
    hero.hopTicks--;
  }
  // Unseen, only walls stop a hero, not closed doors.
  const way = hero.stealthTicks ? { ...room, solid: room.walls as boolean[] } : room;
  const at = collide(way, hero.x + dx, hero.y + dy, HERO_RADIUS);
  hero.x = at.x;
  hero.y = at.y;
}

/**
 * Stable 32-bit hash of the gameplay-relevant state (FNV-1a over rounded values).
 * Two worlds with the same hash after the same inputs prove determinism.
 */
export function hashWorld(world: World): number {
  let hash = 0x811c9dc5;
  const mix = (value: number): void => {
    hash ^= value | 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  };
  mix(world.tick);
  mix(world.difficulty === Difficulty.Relaxed ? 1 : 0);
  mix(world.rng.snapshot());
  for (const hero of world.heroes) {
    if (hero === undefined) {
      mix(-1);
      continue;
    }
    mix(hero.slot);
    mix(Math.round(hero.x * 1000));
    mix(Math.round(hero.y * 1000));
    mix(Math.round(hero.facingX * 1000));
    mix(Math.round(hero.facingY * 1000));
    mix(Math.round(hero.aimX * 1000));
    mix(Math.round(hero.aimY * 1000));
    mix(hero.health);
    mix(hero.dodgeTicks);
    mix(hero.hopTicks);
    mix(hero.slowTicks);
    mix(hero.ailment);
    mix(hero.ailmentTicks);
    mix(hero.ailmentPause);
    mix(hero.confusePause);
    mix(hero.helpTicks);
    mix(hero.helped ? 1 : 0);
    mix(hero.dodgeCooldown);
    mix(hero.dodgeHeld ? 1 : 0);
    mix(hero.invulnTicks);
    mix(hero.heroClass);
    mix(hero.stealthTicks);
    mix(hero.strikesHeld);
    mix(hero.resource);
    mix(hero.resourceTicks);
    mix(hero.prevButtons);
    mix(hero.attackCooldown);
    for (const cooldown of hero.skillCooldown) mix(cooldown);
    mix(hero.potionCooldown);
    mix(hero.potions);
    mix(hero.queuedSkill);
    mix(hero.queuedTicks);
    mix(hero.queuedTarget);
    mix(hero.actionTicks);
    mix(hero.action);
    mix(hero.reviveTicks);
    mix(hero.windTicks);
    mix(hero.secondWindUsed ? 1 : 0);
    for (const value of Object.values(hero.stats)) mix(value);
    // The boons of the new classes only where there is one, or the hashes of older runs would change.
    hero.boons.forEach((value, boon) => {
      if (boon <= Boon.KeenArrows) mix(value);
      else if (value) mix(boon * 4 + value);
    });
    for (const list of [hero.gear, hero.offer]) for (const value of list) mix(value);
    mix(hero.picked);
    mix((hero.shopped ? 1 : 0) | (hero.soup ? 2 : 0));
    mix(hero.mendTicks);
    mix(hero.mendTotal);
    mix(hero.mendBy);
    mix(hero.braceTicks);
    mix(hero.inspireTicks);
    mix(hero.guardianTicks);
    mix(hero.guarded ? 1 : 0);
    // Only where there is something, so that the hashes of older runs stay what they were.
    [hero.quickTicks, hero.danceTicks, hero.ambushTicks].forEach((value, i) => {
      if (value) mix(value * 4 + i);
    });
    mix(hero.shrine);
    mix(hero.shrineTicks);
    mix(hero.shoutTicks);
    mix(hero.attackQueued ? 1 : 0);
    mix(hero.arrows);
    mix((hero.away ? 1 : 0) | (hero.bot ? 2 : 0) | (hero.expected ? 4 : 0) | (hero.helper ? 8 : 0));
    mix(hero.ready ? 1 : 0);
    mix(hero.loading ? 1 : 0);
  }
  for (const enemy of world.enemies) {
    mix(enemy.id);
    mix(Math.round(enemy.x * 1000));
    mix(Math.round(enemy.y * 1000));
    mix(enemy.health);
    mix(enemy.maxHealth);
    mix(enemy.elite ? 1 + enemy.nth : 0);
    mix(enemy.power);
    mix(enemy.type);
    mix(Math.round(enemy.facingX * 1000));
    mix(Math.round(enemy.facingY * 1000));
    mix(enemy.state);
    mix(enemy.stateTicks);
    mix(enemy.cooldown);
    mix(enemy.targetSlot);
    mix(enemy.hitMask);
    mix(enemy.tauntTicks);
    mix(enemy.taunter);
    mix(enemy.hitBy);
    mix(enemy.immune ? 1 : 0);
    mix(enemy.least);
    mix(enemy.strikes);
    mix(enemy.burnTicks);
    mix(enemy.burnDamage);
    mix(enemy.burnBy);
    [enemy.markTicks, enemy.markPercent, enemy.tripPause].forEach((value, i) => {
      if (value) mix(value * 4 + i);
    });
  }
  for (const shot of world.shots) {
    mix(shot.id);
    mix(Math.round(shot.x * 1000));
    mix(Math.round(shot.y * 1000));
    mix(shot.fuse);
    mix(shot.targetSlot);
    mix(shot.power);
    mix(shot.damage ?? -1);
    mix(shot.radius ?? -1);
    mix((shot.patch ? 1 : 0) | (shot.hammer ? 2 : 0) | (shot.bell ? 4 : 0));
    mix(shot.ailment ?? 0);
    mix(shot.from ?? -1);
    mix(shot.volley ?? -1);
  }
  for (const bolt of world.bolts) {
    mix(bolt.id);
    mix(bolt.kind);
    mix(Math.round(bolt.x * 1000));
    mix(Math.round(bolt.y * 1000));
    mix(Math.round(bolt.dx * 1000));
    mix(Math.round(bolt.dy * 1000));
    mix(bolt.ticks);
    mix(bolt.damage);
    mix(bolt.owner);
    mix(bolt.burn ?? 0);
    if (bolt.burst) mix(bolt.burst);
  }
  for (const zone of world.zones) {
    mix(zone.id);
    mix(zone.kind);
    mix(Math.round(zone.x * 1000));
    mix(Math.round(zone.y * 1000));
    mix(zone.ticks);
    mix(zone.owner);
    mix(zone.radius);
    mix(zone.might);
    if (zone.damage) mix(zone.damage);
  }
  mix(world.nextId);
  mix(world.spawnPacks ? 1 : 0);
  for (const spawned of world.packsSpawned) mix(spawned ? 1 : 0);
  mix(world.exitOpen ? 1 : 0);
  mix(world.clearedTicks);
  mix(world.departTicks);
  mix(world.loadTicks);
  mix(world.travel);
  mix(world.deepest);
  for (const broken of world.deepBroken) mix(broken ? 1 : 0);
  mix(world.room.level ?? -1);
  mix(world.result);
  mix(world.campTicks);
  mix(world.introTicks);
  mix(world.introsSeen);
  mix(world.wick ? 1 : 0);
  mix(world.proposals.length);
  for (const { ware, by, target, yes } of world.proposals) {
    for (const value of [ware, by, target, yes]) mix(value);
  }
  for (const { ware, target, price } of world.bought) {
    for (const value of [ware, target, price]) mix(value);
  }
  if (world.floorMaps) mix(world.floorMaps);
  mix(world.runTicks);
  for (const ticks of world.floorTicks) mix(ticks ?? 0);
  mix(world.fallen);
  mix(world.revives);
  mix(world.bossesBeaten);
  mix(world.found);
  mix(world.shrineCount);
  for (const used of world.shrineUsed) mix(used ?? 0);
  for (const stood of world.shrineStood) mix(stood ?? 0);
  mix(world.secret.step);
  mix(world.secret.lean);
  mix((world.secret.ring ? 1 : 0) | (world.secret.gather << 1));
  for (const left of world.secret.lit) mix(left);
  for (const stand of world.secret.stands) for (const value of stand ?? [-1, 0]) mix(value);
  mix(world.puzzle);
  mix(world.hazards);
  if (world.interventions.some(Boolean)) for (const count of world.interventions) mix(count);
  if (world.interventionsTogether) mix(world.interventionsTogether);
  if (world.conductor) for (const n of [world.conductor.wait, world.conductor.turn]) mix(n);
  if (world.quests) {
    const { quests, cageKeys, gifts, giftGold, rubbed } = world;
    for (const value of [quests, cageKeys, gifts, giftGold, rubbed]) mix(value);
    // Without the King's Staff the same as before there was one.
    const done = world.questDone.slice(0, quests & STAFF ? undefined : FIRST_STAFF);
    for (const list of [done, world.questWork, world.questLatch, world.keyHolder]) {
      mix(list.length);
      for (const value of list) mix(value);
    }
  }
  // Bosses are rare and their state small: as text, so that nothing is forgotten.
  for (const boss of world.bosses) {
    for (const char of JSON.stringify(boss)) mix(char.charCodeAt(0));
  }
  mix(world.room.seed ?? 0);
  for (const open of world.doorsOpen) mix(open ? 1 : 0);
  for (const held of world.doorsHeld) mix(held ? 1 : 0);
  for (const broken of world.broken) mix(broken ? 1 : 0);
  for (const trap of world.traps) {
    mix(trap.phase);
    mix(trap.ticks);
  }
  for (const drop of world.drops) {
    mix(drop.x);
    mix(drop.y);
    mix(drop.kind);
    for (const value of [drop.owner, drop.slot, drop.rarity, drop.ticks]) mix(value ?? -1);
  }
  for (const { x, y, owner, wait, opened } of world.chests) {
    for (const value of [x, y, owner, wait, opened ? 1 : 0]) mix(value);
  }
  mix(world.gold);
  if (world.ghost) {
    mix(Math.round(world.ghost.x * 1000));
    mix(Math.round(world.ghost.y * 1000));
  }
  for (const cell of world.explored) mix(cell);
  return hash >>> 0;
}

function applyAim(
  hero: Hero,
  input: HeroInput,
  targets: readonly (Target & Point)[],
  room: Room,
): void {
  const x = input.aimX ?? 0;
  const y = input.aimY ?? 0;
  const length = Math.hypot(x, y);
  const aim =
    length > 0 && Number.isFinite(length)
      ? { x: x / length, y: y / length }
      : assistAim(
          hero,
          targets.filter((t) => lineOfSight(room, hero, t)),
          kitOf(hero).ranged ? kitOf(hero).attack.range : undefined,
        );
  hero.aimX = aim.x;
  hero.aimY = aim.y;
}
