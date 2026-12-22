/**
 * Breakable barrels and crates, what they hide, and floor traps. A trap is unseen until a
 * hero treads on it: then it warns, and a moment later its spikes come up.
 */
import {
  GOLD_MAX,
  GOLD_MIN,
  HERO_MAX_HEALTH,
  PICKUP_RANGE,
  TRAP_DAMAGE,
  TRAP_HALF,
  TRAP_REST_TICKS,
  TRAP_UP_TICKS,
  TRAP_WARN_TICKS,
} from "./constants";
import { damageHero, POTION_HEAL } from "./warrior";
import type { Point } from "./room";
import type { Hero, World } from "./world";

export const DropKind = { Potion: 0, Gold: 1, Item: 2 } as const;
export type DropKindValue = (typeof DropKind)[keyof typeof DropKind];

export interface Drop extends Point {
  kind: DropKindValue;
}

export const TrapPhase = { Armed: 0, Warning: 1, Up: 2, Resting: 3 } as const;
export type TrapPhaseValue = (typeof TrapPhase)[keyof typeof TrapPhase];

export interface TrapState {
  phase: TrapPhaseValue;
  ticks: number;
}

/** Breaks a barrel or crate once; what was inside is left on the floor. */
export function breakContainer(world: World, index: number): void {
  const container = world.room.containers[index];
  if (!container || world.broken[index]) return;
  world.broken[index] = true;
  const roll = world.rng.next();
  const kind =
    roll < 0.3 ? DropKind.Gold : roll < 0.5 ? DropKind.Potion : roll < 0.6 ? DropKind.Item : -1;
  if (kind !== -1) world.drops.push({ x: container.x, y: container.y, kind });
}

/** Heroes pick up what they walk over; a potion waits for somebody who is hurt. */
export function stepLoot(world: World): void {
  const living = world.heroes.filter((h): h is Hero => h !== undefined && h.health > 0);
  world.drops = world.drops.filter((drop) => {
    const taker = living.find(
      (h) =>
        Math.hypot(h.x - drop.x, h.y - drop.y) <= PICKUP_RANGE &&
        (drop.kind !== DropKind.Potion || h.health < HERO_MAX_HEALTH),
    );
    if (!taker) return true;
    if (drop.kind === DropKind.Potion) {
      taker.health = Math.min(taker.health + POTION_HEAL, HERO_MAX_HEALTH);
    } else if (drop.kind === DropKind.Gold) world.gold += world.rng.int(GOLD_MIN, GOLD_MAX);
    else world.items++;
    return false;
  });
}

const on = (hero: Point, trap: Point): boolean =>
  Math.abs(hero.x - trap.x) <= TRAP_HALF && Math.abs(hero.y - trap.y) <= TRAP_HALF;

export function stepTraps(world: World): void {
  const living = world.heroes.filter((h): h is Hero => h !== undefined && h.health > 0);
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
        for (const hero of living) if (on(hero, trap)) damageHero(hero, TRAP_DAMAGE);
      } else if (state.phase === TrapPhase.Up) {
        state.phase = TrapPhase.Resting;
        state.ticks = TRAP_REST_TICKS;
      } else state.phase = TrapPhase.Armed;
    }
  });
}
