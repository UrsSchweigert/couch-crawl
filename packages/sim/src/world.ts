import { MAX_PLAYERS, clampStick, type InputPacket } from "@couch-crawl/protocol";
import { assistAim, type Target } from "./aim";
import { Rng } from "./rng";

/** Simulation updates per second. Rendering interpolates between ticks. */
export const TICK_RATE = 60;
export const TICK_SECONDS = 1 / TICK_RATE;

/** Arena size in world units. Placeholder until dungeon rooms exist. */
export const ARENA_WIDTH = 960;
export const ARENA_HEIGHT = 540;

export const HERO_RADIUS = 12;
/** World units per second at full stick deflection. */
export const HERO_SPEED = 180;
export const HERO_MAX_HEALTH = 100;

export interface Hero {
  slot: number;
  x: number;
  y: number;
  /** Unit vector of the last non-zero move direction. */
  facingX: number;
  facingY: number;
  /** Unit vector attacks and skills go towards: the mouse aim, or aim assist. */
  aimX: number;
  aimY: number;
  health: number;
}

export interface World {
  seed: number;
  tick: number;
  rng: Rng;
  /** Indexed by slot; `undefined` means the slot is free. */
  heroes: (Hero | undefined)[];
  /** What aim assist can lock onto. Filled once enemies exist (M1-09). */
  enemies: Target[];
}

export type HeroInput = Pick<InputPacket, "stickX" | "stickY" | "buttons" | "aimX" | "aimY">;
export type Inputs = ReadonlyMap<number, HeroInput>;

export function createWorld(seed: number): World {
  return {
    seed,
    tick: 0,
    rng: new Rng(seed),
    heroes: new Array<Hero | undefined>(MAX_PLAYERS).fill(undefined),
    enemies: [],
  };
}

/** Adds a hero in the first free slot, or the requested one. Returns the slot, or -1 when full. */
export function addHero(world: World, requestedSlot?: number): number {
  let slot: number;
  if (requestedSlot !== undefined) {
    if (requestedSlot < 0 || requestedSlot >= MAX_PLAYERS) return -1;
    if (world.heroes[requestedSlot] !== undefined) return -1;
    slot = requestedSlot;
  } else {
    slot = world.heroes.findIndex((hero) => hero === undefined);
    if (slot === -1) return -1;
  }
  // Spawn near the centre with a small seeded offset so heroes do not stack.
  const x = ARENA_WIDTH / 2 + world.rng.range(-40, 40);
  const y = ARENA_HEIGHT / 2 + world.rng.range(-40, 40);
  world.heroes[slot] = {
    slot,
    x,
    y,
    facingX: 0,
    facingY: 1,
    aimX: 0,
    aimY: 1,
    health: HERO_MAX_HEALTH,
  };
  return slot;
}

export function removeHero(world: World, slot: number): boolean {
  if (world.heroes[slot] === undefined) return false;
  world.heroes[slot] = undefined;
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
  for (const hero of world.heroes) {
    if (hero === undefined) continue;
    const input = inputs.get(hero.slot) ?? NEUTRAL;
    moveHero(hero, input);
    applyAim(hero, input, world.enemies);
  }
  world.tick++;
}

/**
 * One tick of a hero's own movement. The server runs it in `step`, and a client runs the
 * same code to predict its hero.
 */
export function moveHero(
  hero: Pick<Hero, "x" | "y" | "facingX" | "facingY">,
  input: Pick<InputPacket, "stickX" | "stickY">,
): void {
  const stick = clampStick(input.stickX, input.stickY);
  const length = Math.hypot(stick.x, stick.y);
  if (length > 0) {
    hero.facingX = stick.x / length;
    hero.facingY = stick.y / length;
  }
  const distance = HERO_SPEED * TICK_SECONDS;
  hero.x = clamp(hero.x + stick.x * distance, HERO_RADIUS, ARENA_WIDTH - HERO_RADIUS);
  hero.y = clamp(hero.y + stick.y * distance, HERO_RADIUS, ARENA_HEIGHT - HERO_RADIUS);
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
  }
  for (const enemy of world.enemies) {
    mix(enemy.id);
    mix(Math.round(enemy.x * 1000));
    mix(Math.round(enemy.y * 1000));
  }
  return hash >>> 0;
}

function applyAim(hero: Hero, input: HeroInput, targets: readonly Target[]): void {
  const x = input.aimX ?? 0;
  const y = input.aimY ?? 0;
  const length = Math.hypot(x, y);
  const aim =
    length > 0 && Number.isFinite(length)
      ? { x: x / length, y: y / length }
      : assistAim(hero, targets);
  hero.aimX = aim.x;
  hero.aimY = aim.y;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
