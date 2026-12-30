/**
 * The Lantern King's shield and the five puzzles that break it, one of them per run. Eight plates
 * lie in a ring around him. Solving opens a window in which he can be hurt, by a third of his
 * health at most. A puzzle hurts nobody and a mistake only costs time. The design is in
 * docs/specs/run.md.
 */
import { HeroClass, MAX_PLAYERS, type HallState, type HeroClassValue } from "@couch-crawl/protocol";
import { byAnother, callFiends, isBoss, type Boss } from "./bosses";
import { EnemyState, EnemyType, enter, nextId, type Enemy, type Shot } from "./enemies";
import { favour } from "./quests";
import { Rng, shuffled } from "./rng";
import type { Point } from "./room";
import { RunResult } from "./run";
import { toughness } from "./secrets";
import type { Hero, World } from "./world";

export const Puzzle = { Echo: 1, Together: 2, Callings: 3, Embers: 4, Hammer: 5 } as const;
export const PUZZLES = 5;
export const PLATES = 8;
export const PLATE_RADIUS = 40;
/** All of it fits on the screen of somebody who stands beside him. */
export const PLATE_RING = 150;
export const WINDOW_TICKS = 720;
/** For every time he is tougher he stays open this much longer, or a tough one never ends. */
export const WINDOW_TICKS_A_TOUGH = 360;
/** And this much once he has his card (docs/specs/story.md). */
export const WINDOW_TICKS_FAVOUR = 180;
export const HAMMER_FUSE = 90;
export const HAMMER_RADIUS = 60;
export const EMBER_TICKS = 900;
const ECHO_SHOW = 45;
const ECHO_LEAD = 45;
/** Longer than anybody takes to walk across a plate. */
const ECHO_STAND = 72;
const TOGETHER_TICKS = 90;
/** Whoever steps out of a circle and back loses little: one tick in so many. */
const TOGETHER_DRAIN = 4;
const CALLING_TICKS = 90;
const EMBER_REACH = 34;
const BOWLS = 3;
const CALL_EVERY = 360;
/** Every round begins with a call, so nobody solves the puzzle in peace. */
const FIRST_CALL = 60;
/** Later rounds are not harder than this one, for those who need many. */
const HARDEST_ROUND = 3;
const PUZZLE_SALT = 0x1a27e2;

/** dark: lies there; glowing: this one now; done: no more to do here. */
export const PlateLook = { Dark: 0, Glowing: 1, Done: 2 } as const;

export interface Plate {
  /** 0 to 7 around the ring. */
  spot: number;
  look: number;
  /** The class it asks for, or -1. */
  wants: number;
  /** Ticks somebody has stood on it, where that counts. */
  held: number;
}

export interface Ember extends Point {
  id: number;
  ticks: number;
}

export interface Hall {
  puzzle: number;
  /** From 1; a new one after every window. */
  round: number;
  /** Ticks left without the shield; 0: it is up. */
  window: number;
  /** Thirds of his health left: he does not drop past the end of one in one window. */
  thirds: number;
  plates: Plate[];
  /** Echo: the plates in order. Together: which are used, the first ones first. */
  order: number[];
  done: number;
  need: number;
  /** Ticks since the round, or the showing of the order, began. */
  clock: number;
  calls: number;
  /** By slot: the plate somebody stands on, since when, and whether that has counted. */
  stands: { spot: number; ticks: number; used: boolean }[];
  embers: Ember[];
  /** By slot: how long the ember in hand still burns; 0: none. */
  hands: number[];
}

/** The middle of a plate. No plate lies straight south, where the stairs are. */
export function plateAt(room: World["room"], spot: number): Point {
  const angle = ((spot + 0.5) * Math.PI * 2) / PLATES;
  const { x, y } = room.arena!;
  return { x: x + Math.cos(angle) * PLATE_RING, y: y + Math.sin(angle) * PLATE_RING };
}

/** The same puzzle for everybody in a run, another one in the next. */
export function puzzleOf(world: World): number {
  if (world.puzzle > 0) return world.puzzle;
  const { seed = world.seed, level = 1 } = world.room;
  return new Rng(((seed - level) ^ PUZZLE_SALT) >>> 0).int(1, PUZZLES);
}

export function newHall(world: World): Hall {
  const hall: Hall = {
    puzzle: puzzleOf(world),
    round: 0,
    window: 0,
    thirds: 3,
    plates: [],
    order: [],
    done: 0,
    need: 0,
    clock: 0,
    calls: 0,
    stands: Array.from({ length: MAX_PLAYERS }, () => ({ spot: -1, ticks: 0, used: false })),
    embers: [],
    hands: new Array<number>(MAX_PLAYERS).fill(0),
  };
  return hall;
}

/** The King's puzzle, where he is: not on other floors, nor once he has left the others alone. */
export const hallOf = ({ bosses }: Pick<World, "bosses">): Hall | undefined =>
  bosses.find((boss) => boss.hall)?.hall;

const able = (world: World): Hero[] =>
  world.heroes.filter((h): h is Hero => !!h && h.health > 0 && !h.away);

/** How many share in the puzzle: half of those on their feet, the others fight. */
export const solvers = (heroes: number): number => Math.max(Math.ceil(heroes / 2), 1);

const plate = (spot: number, look: number, wants = -1): Plate => ({ spot, look, wants, held: 0 });

function startRound(world: World, hall: Hall): void {
  hall.round++;
  const hard = Math.min(hall.round, HARDEST_ROUND);
  const p = solvers(able(world).length);
  const spots = shuffled(
    world.rng,
    Array.from({ length: PLATES }, (_, i) => i),
  );
  hall.order = spots;
  hall.done = hall.clock = 0;
  hall.calls = CALL_EVERY - FIRST_CALL;
  hall.embers = [];
  hall.hands.fill(0);
  const { Dark, Glowing } = PlateLook;
  switch (hall.puzzle) {
    case Puzzle.Echo:
      hall.need = 2 + hard;
      hall.order = spots.slice(0, hall.need);
      // Two more to go wrong on.
      hall.plates = spots.slice(0, hall.need + 2).map((s) => plate(s, Dark));
      break;
    case Puzzle.Together:
      hall.need = TOGETHER_TICKS;
      hall.plates = spots.slice(0, p).map((s) => plate(s, Glowing));
      break;
    case Puzzle.Callings:
      hall.need = p + 1;
      hall.plates = spots.slice(0, hall.need).map((s) => plate(s, Glowing));
      break;
    case Puzzle.Embers:
      hall.need = p + hard;
      hall.plates = spots.slice(0, BOWLS).map((s) => plate(s, Glowing));
      break;
    default:
      hall.need = 1 + hard;
      hall.plates = spots.slice(0, hall.need).map((s) => plate(s, Glowing));
  }
}

const on = (world: World, hero: Point, spot: number): boolean => {
  const at = plateAt(world.room, spot);
  return Math.hypot(hero.x - at.x, hero.y - at.y) <= PLATE_RADIUS;
};

/** True while he sits dazed. */
export function stepHall(world: World, king: Enemy, boss: Boss, hall: Hall): boolean {
  if (hall.window > 0) {
    hall.window--;
    if (king.health > king.least && hall.window > 0) return true;
    // Down to the end of a third, or out of time.
    if (king.health <= king.least) hall.thirds--;
    hall.window = 0;
    enter(king, EnemyState.Recover, 30);
    startRound(world, hall);
  }
  if (hall.round === 0) startRound(world, hall);
  king.immune = true;
  hall.clock++;
  if (++hall.calls >= CALL_EVERY) {
    hall.calls = 0;
    callFiends(world, boss, Math.max(1, Math.floor(able(world).length * 1.5)));
  }
  if (!solve(world, boss, hall)) return false;
  hall.window =
    WINDOW_TICKS +
    WINDOW_TICKS_A_TOUGH * (toughness(world.found, king.type) - 1) +
    (favour(world, king.type - 9) ? WINDOW_TICKS_FAVOUR : 0);
  hall.plates = [];
  hall.embers = [];
  hall.hands.fill(0);
  king.immune = false;
  king.least = Math.round((king.maxHealth * (hall.thirds - 1)) / 3);
  // A hammer or lantern on its way is forgotten: now it is the heroes' turn. Not what others throw.
  world.shots = world.shots.filter((s) => s.damage === undefined || byAnother(world, boss, s));
  enter(king, EnemyState.Dazed, 0);
  return true;
}

/** One tick of the puzzle; true when it is solved. */
function solve(world: World, boss: Boss, hall: Hall): boolean {
  switch (hall.puzzle) {
    case Puzzle.Echo:
      return echo(world, hall);
    case Puzzle.Together:
      return together(world, hall);
    case Puzzle.Callings:
      return callings(world, hall);
    case Puzzle.Embers:
      return embers(world, boss, hall);
    default:
      return hall.done >= hall.need;
  }
}

function echo(world: World, hall: Hall): boolean {
  const { order, plates, stands } = hall;
  for (const hero of world.heroes) {
    const stand = hero && stands[hero.slot]!;
    if (!stand) continue;
    // A bot that follows somebody across the plates means nothing by it.
    const under =
      hero.health > 0 && !hero.bot ? plates.find((p) => on(world, hero, p.spot)) : undefined;
    if (under?.spot !== stand.spot) {
      Object.assign(stand, { spot: under?.spot ?? -1, ticks: 0, used: false });
    }
    stand.ticks++;
  }
  const { Dark, Glowing, Done } = PlateLook;
  const shown = ECHO_LEAD + order.length * ECHO_SHOW;
  const showing = hall.clock < shown;
  const lit = Math.floor((hall.clock - ECHO_LEAD) / ECHO_SHOW);
  for (const p of plates) {
    const at = order.indexOf(p.spot);
    // Dark for a moment in between, so that one can tell them apart.
    const flash = showing && at === lit && (hall.clock - ECHO_LEAD) % ECHO_SHOW < ECHO_SHOW - 8;
    p.look = showing ? (flash ? Glowing : Dark) : at >= 0 && at < hall.done ? Done : Dark;
  }
  if (showing) return false;
  for (const stand of stands) {
    if (stand.spot < 0 || stand.ticks < ECHO_STAND || stand.used) continue;
    const at = order.indexOf(stand.spot);
    if (at === hall.done) {
      stand.used = true;
      if (++hall.done === hall.need) return true;
    } else if (
      stand.ticks === ECHO_STAND &&
      // Whoever stood there during the showing means nothing by it.
      hall.clock - ECHO_STAND >= shown &&
      (at < 0 || at > hall.done)
    ) {
      stand.used = true;
      hall.done = Math.max(hall.done - 1, 0);
      hall.clock = 0;
      return false;
    }
  }
  return false;
}

function together(world: World, hall: Hall): boolean {
  const heroes = able(world);
  const wanted = solvers(heroes.length);
  // As many as there are people for: it follows at once when somebody goes down.
  if (hall.plates.length !== wanted) {
    hall.plates = hall.order.slice(0, wanted).map((s) => plate(s, PlateLook.Glowing));
  }
  for (const p of hall.plates) {
    p.look = heroes.some((h) => on(world, h, p.spot)) ? PlateLook.Done : PlateLook.Glowing;
  }
  const all = hall.plates.every((p) => p.look === PlateLook.Done);
  if (all) hall.done++;
  else if (hall.clock % TOGETHER_DRAIN === 0) hall.done = Math.max(hall.done - 1, 0);
  return hall.done >= hall.need;
}

function callings(world: World, hall: Hall): boolean {
  const heroes = able(world);
  const present = Object.values(HeroClass).filter((c) => heroes.some((h) => h.heroClass === c));
  if (present.length === 0) return false;
  for (const p of hall.plates) {
    if (p.look === PlateLook.Done) continue;
    if (!present.includes(p.wants as HeroClassValue)) {
      p.wants = present[world.rng.int(0, present.length - 1)]!;
      p.held = 0;
    }
    const held = heroes.some((h) => h.heroClass === p.wants && on(world, h, p.spot));
    p.held = held ? p.held + 1 : 0;
    if (p.held >= CALLING_TICKS) {
      p.look = PlateLook.Done;
      hall.done++;
    }
  }
  return hall.done >= hall.need;
}

function embers(world: World, boss: Boss, hall: Hall): boolean {
  const { hands } = hall;
  hall.embers = hall.embers.filter((e) => --e.ticks > 0);
  for (let slot = 0; slot < hands.length; slot++) {
    const hero = world.heroes[slot];
    if (!hero) hands[slot] = 0;
    if (!hero || hands[slot] === 0) continue;
    hands[slot]!--;
    if (hero.health <= 0) {
      if (hands[slot]! > 0) {
        hall.embers.push({ id: nextId(world), x: hero.x, y: hero.y, ticks: hands[slot]! });
      }
      hands[slot] = 0;
    } else if (hall.plates.some((p) => on(world, hero, p.spot))) {
      hands[slot] = 0;
      if (++hall.done >= hall.need) return true;
    }
  }
  for (const hero of world.heroes) {
    if (!hero || hero.health <= 0 || hands[hero.slot]! > 0) continue;
    const found = hall.embers.find((e) => Math.hypot(e.x - hero.x, e.y - hero.y) <= EMBER_REACH);
    if (!found) continue;
    hall.embers.splice(hall.embers.indexOf(found), 1);
    hands[hero.slot] = found.ticks;
  }
  const more = hall.embers.length > 0 || hands.some((ticks) => ticks > 0);
  // One just beaten has still to drop its ember.
  const fiends = world.enemies.some((e) => !isBoss(e.type) && e.state !== EnemyState.Dying);
  if (!more && !fiends) {
    callFiends(world, boss, Math.max(2, solvers(able(world).length)));
  }
  return false;
}

/** What players see of it; undefined where there is no such hall or he still sleeps. */
export function hallState(world: World): HallState | undefined {
  const hall = hallOf(world);
  // Once it is decided there is nothing to tell any more.
  if (!hall || hall.round === 0 || world.result !== RunResult.None) return undefined;
  // Told in tenths, or it would be news with every tick.
  const slow = hall.puzzle === Puzzle.Together;
  return {
    puzzle: hall.puzzle,
    round: hall.round,
    until: hall.window > 0 ? world.tick + hall.window : 0,
    done: slow ? Math.floor((hall.done * 10) / hall.need) : hall.done,
    need: slow ? 10 : hall.need,
    plates: hall.plates.map((p) => [p.spot, p.look, p.wants]),
    embers: hall.embers.map((e) => [e.id, Math.round(e.x), Math.round(e.y)]),
    hands: hall.hands.flatMap((ticks, slot) => (ticks > 0 ? [slot] : [])),
  };
}

/** For the pages: his puzzle is over, though the fight is not. */
const NO_PUZZLE: HallState = {
  ...{ puzzle: 0, round: 0, until: 0, done: 0, need: 0 },
  ...{ plates: [], embers: [], hands: [] },
};

/**
 * What the server tells of it. A page keeps what it was told last, so it has to hear when he has
 * fallen before the others.
 */
export function hallNews(world: World): HallState | undefined {
  const state = hallState(world);
  if (state || world.result !== RunResult.None || world.bosses.length < 2) return state;
  const his = world.room.arena?.bosses.includes(EnemyType.King);
  return his && !hallOf(world) ? NO_PUZZLE : undefined;
}

/** Where a fiend has fallen lies an ember, if embers are wanted. */
export function leaveEmber(world: World, at: Point): void {
  const hall = hallOf(world);
  if (!hall || hall.puzzle !== Puzzle.Embers || hall.window > 0) return;
  hall.embers.push({ id: nextId(world), x: at.x, y: at.y, ticks: EMBER_TICKS });
}

/** Who has taunted him, else somebody on a glowing plate, else the nearest. */
export function hammerTarget(
  world: World,
  king: Enemy,
  hall: Hall,
  seen: readonly Hero[],
): Hero | undefined {
  const taunter = king.tauntTicks > 0 ? seen.find((h) => h.slot === king.taunter) : undefined;
  if (taunter) return taunter;
  const glowing = hall.plates.filter((p) => p.look === PlateLook.Glowing);
  const lure = seen.find((h) => glowing.some((p) => on(world, h, p.spot)));
  if (lure) return lure;
  const far = (h: Hero): number => Math.hypot(h.x - king.x, h.y - king.y);
  return [...seen].sort((a, b) => far(a) - far(b))[0];
}

/** The hammer has come down: a glowing plate under its middle breaks. */
export function hammerFell(world: World, shot: Shot): void {
  const hall = hallOf(world);
  if (!hall) return;
  for (const p of hall.plates) {
    if (p.look !== PlateLook.Glowing || !on(world, shot, p.spot)) continue;
    p.look = PlateLook.Done;
    hall.done++;
  }
}
