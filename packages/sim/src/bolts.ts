/**
 * What heroes send out: light and arrows in flight, and what lies on the floor for a while, the
 * healing circle, the snare's net and a boss's patch.
 */
import { CIRCLE_EVERY, CIRCLE_HEAL } from "./classes";
import { CONTAINER_RADIUS } from "./constants";
import { damageTarget, heal } from "./abilities";
import { breakContainer } from "./loot";
import { isSolidAt, type Point } from "./room";
import type { World } from "./world";

/** What a projectile of the snapshot is; 0 is a Puffcap's spore. */
export const Missile = { Spore: 0, Light: 1, Arrow: 2, Circle: 3, Net: 4, Patch: 5 } as const;
export type MissileValue = (typeof Missile)[keyof typeof Missile];
/** Shots of the fiends that leave something on a hero, told apart from spores in the snapshot. */
export const Marked = { Burrs: 6, Smoke: 7, Bell: 8, Poison: 9, Swirl: 10 } as const;

export interface Bolt {
  id: number;
  kind: typeof Missile.Light | typeof Missile.Arrow;
  x: number;
  y: number;
  /** Unit vector. */
  dx: number;
  dy: number;
  /** Ticks left to fly. */
  ticks: number;
  damage: number;
  /** The slot of the hero who sent it. */
  owner: number;
}

export interface Zone {
  id: number;
  kind: typeof Missile.Circle | typeof Missile.Net | typeof Missile.Patch;
  x: number;
  y: number;
  /** Left, and at the start. */
  ticks: number;
  total: number;
  radius: number;
  /** Percent of its healing. */
  might: number;
  /** The slot of the hero who made it; -1: a boss, or a hero who has left. */
  owner: number;
}

export const BOLT_SPEED = 12;
/** How near a bolt has to pass a body's edge: kind to those who aim by hand. */
const BOLT_RADIUS = 7;
/** No wall is thinner than two of these. */
const STEP = 6;
export const MAX_BOLTS = 60;
/** How long a patch slows after one has left it. */
const SLOW_TICKS = 20;

/** Whether an enemy is caught in a net. */
export function snared(world: World, at: Point): boolean {
  return world.zones.some(
    (z) => z.kind === Missile.Net && Math.hypot(z.x - at.x, z.y - at.y) <= z.radius,
  );
}

export function stepBolts(world: World): void {
  world.bolts = world.bolts.filter((bolt) => {
    for (let moved = 0; moved < BOLT_SPEED; moved += STEP) {
      bolt.x += bolt.dx * STEP;
      bolt.y += bolt.dy * STEP;
      if (strike(world, bolt)) return false;
    }
    return --bolt.ticks > 0;
  });
}

/** True when the bolt has ended here. */
function strike(world: World, bolt: Bolt): boolean {
  const { room } = world;
  if (bolt.x < 0 || bolt.y < 0 || bolt.x > room.width || bolt.y > room.height) return true;
  if (isSolidAt(room, bolt.x, bolt.y)) return true;
  // Barrels break and do not stop it.
  room.containers.forEach((c, i) => {
    if (world.broken[i]) return;
    if (Math.hypot(c.x - bolt.x, c.y - bolt.y) <= CONTAINER_RADIUS + BOLT_RADIUS) {
      breakContainer(world, i, world.heroes[bolt.owner]);
    }
  });
  const target = world.enemies.find(
    // Past a shield, so that he in the middle is no cover for the fiends behind him.
    (e) =>
      e.health > 0 && !e.immune && Math.hypot(e.x - bolt.x, e.y - bolt.y) <= e.radius + BOLT_RADIUS,
  );
  if (!target) return false;
  damageTarget(world, target, bolt.damage, bolt.owner);
  return true;
}

export function stepZones(world: World): void {
  world.zones = world.zones.filter((zone) => {
    if (zone.kind === Missile.Circle && zone.ticks % CIRCLE_EVERY === 0) {
      // Whole points only: what is left over is carried on to the next time.
      const upTo = (pulse: number): number => Math.floor((pulse * CIRCLE_HEAL * zone.might) / 100);
      const pulse = Math.round((zone.total - zone.ticks) / CIRCLE_EVERY);
      const amount = upTo(pulse + 1) - upTo(pulse);
      for (const hero of world.heroes) {
        if (!hero || hero.health <= 0) continue;
        if (Math.hypot(hero.x - zone.x, hero.y - zone.y) > zone.radius) continue;
        heal(world, hero, amount, world.heroes[zone.owner] ?? null);
      }
    }
    if (zone.kind === Missile.Patch) {
      for (const hero of world.heroes) {
        if (hero && Math.hypot(hero.x - zone.x, hero.y - zone.y) <= zone.radius) {
          hero.slowTicks = Math.max(hero.slowTicks, SLOW_TICKS);
        }
      }
    }
    return --zone.ticks > 0;
  });
}
