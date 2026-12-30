/**
 * Breakable barrels and crates, what they hide, and floor traps. A trap is unseen until a
 * hero treads on it: then it warns, and a moment later its spikes come up.
 */
import {
  GOLD_MAX,
  GOLD_MIN,
  PICKUP_RANGE,
  TRAPS,
  TRAP_HALF,
  TRAP_REST_TICKS,
  TRAP_UP_TICKS,
  TRAP_WARN_TICKS,
} from "./constants";
import { POTION_HEAL, damageHero, heal } from "./abilities";
import { leaveGear, stepGear } from "./gear";
import { maxHealth } from "./strength";
import type { Point } from "./room";
import { placeOf } from "./run";
import type { Hero, World } from "./world";

export const DropKind = { Potion: 0, Gold: 1, Gear: 2 } as const;
export type DropKindValue = (typeof DropKind)[keyof typeof DropKind];

export interface Drop extends Point {
  kind: DropKindValue;
  /** Gear only: whose it is, what it is, and how long until it flies to them. */
  owner?: number;
  slot?: number;
  rarity?: number;
  ticks?: number;
}

export const TrapPhase = { Armed: 0, Warning: 1, Up: 2, Resting: 3 } as const;
export type TrapPhaseValue = (typeof TrapPhase)[keyof typeof TrapPhase];

export interface TrapState {
  phase: TrapPhaseValue;
  ticks: number;
}

/** Breaks a barrel or crate once; what was inside is left on the floor. */
export function breakContainer(world: World, index: number, breaker?: Hero): void {
  const container = world.room.containers[index];
  if (!container || world.broken[index]) return;
  world.broken[index] = true;
  if (breaker) breaker.stats.barrels++;
  if (container.chalk) return;
  const roll = world.rng.next();
  const { x, y } = container;
  if (roll < 0.3) world.drops.push({ x, y, kind: DropKind.Gold });
  else if (roll < 0.5) world.drops.push({ x, y, kind: DropKind.Potion });
  else if (roll < 0.6 && breaker) leaveGear(world, breaker, container);
}

/** Heroes pick up what they walk over; a potion waits for somebody who is hurt. */
export function stepLoot(world: World): void {
  const living = world.heroes.filter((h): h is Hero => h !== undefined && h.health > 0);
  world.drops = world.drops.filter((drop) => {
    if (drop.kind === DropKind.Gear) return !stepGear(world, drop);
    const taker = living.find(
      (h) =>
        Math.hypot(h.x - drop.x, h.y - drop.y) <= PICKUP_RANGE &&
        (drop.kind !== DropKind.Potion || h.health < maxHealth(h)),
    );
    if (!taker) return true;
    if (drop.kind === DropKind.Potion) heal(world, taker, POTION_HEAL);
    else world.gold += world.rng.int(GOLD_MIN, GOLD_MAX);
    return false;
  });
}

const on = (hero: Point, trap: Point): boolean =>
  Math.abs(hero.x - trap.x) <= TRAP_HALF && Math.abs(hero.y - trap.y) <= TRAP_HALF;

export function stepTraps(world: World): void {
  // Stealth is light on its feet.
  const living = world.heroes.filter(
    (h): h is Hero => h !== undefined && h.health > 0 && h.stealthTicks === 0,
  );
  const { damage, slow } = TRAPS[placeOf(world.room.level)]!;
  world.room.traps.forEach((trap, i) => {
    const state = world.traps[i]!;
    if (state.phase === TrapPhase.Armed) {
      if (!living.some((h) => on(h, trap))) return;
      state.phase = TrapPhase.Warning;
      state.ticks = TRAP_WARN_TICKS;
    } else if (--state.ticks <= 0) {
      if (state.phase === TrapPhase.Warning) {
        state.phase = TrapPhase.Up;
        state.ticks = TRAP_UP_TICKS;
        for (const hero of living) {
          // A dodge out of it escapes the mud and the cold as well.
          if (!on(hero, trap) || hero.invulnTicks > 0) continue;
          damageHero(hero, damage);
          hero.slowTicks = Math.max(hero.slowTicks, slow);
        }
      } else if (state.phase === TrapPhase.Up) {
        state.phase = TrapPhase.Resting;
        state.ticks = TRAP_REST_TICKS;
      } else state.phase = TrapPhase.Armed;
    }
  });
}
