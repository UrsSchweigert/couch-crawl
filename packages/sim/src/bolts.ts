/**
 * What heroes send out: light and arrows in flight, and what lies on the floor for a while, the
 * healing circle, the snare's net and a boss's patch.
 */
import {
  BURN_EVERY,
  BURN_TICKS,
  CIRCLE_EVERY,
  CIRCLE_HEAL,
  ORB_BURST_PERCENT,
  RAIN_DAMAGE,
  RAIN_EVERY,
} from "./classes";
import { CONTAINER_RADIUS } from "./constants";
import { damageTarget, heal } from "./abilities";
import { breakContainer } from "./loot";
import { blocksSight, lineOfSight, type Point } from "./room";
import type { World } from "./world";

/** What a projectile of the snapshot is; 0 is a Puffcap's spore. */
export const Missile = {
  ...{ Spore: 0, Light: 1, Arrow: 2, Circle: 3, Net: 4, Patch: 5 },
  /** 6 to 10 are `Marked`. */
  ...{ FireArrow: 11, Rain: 12 },
  /** Pillar: moonlight that strikes once, Moonrise too, which is only wider. 15 is the last that fits. */
  ...{ Orb: 13, Pillar: 14 },
} as const;
export type MissileValue = (typeof Missile)[keyof typeof Missile];
/** Shots of the fiends that leave something on a hero, told apart from spores in the snapshot. */
export const Marked = { Burrs: 6, Smoke: 7, Bell: 8, Poison: 9, Swirl: 10 } as const;

export interface Bolt {
  id: number;
  kind:
    (typeof Missile.Light | typeof Missile.Arrow) | (typeof Missile.FireArrow | typeof Missile.Orb);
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
  /** Sets whom it hits on fire, with so much damage a second. */
  burn?: number | undefined;
  /** Bursts where it hits somebody: how far around them it hurts the others too, if less. */
  burst?: number | undefined;
}

export interface Zone {
  id: number;
  kind:
    | (typeof Missile.Circle | typeof Missile.Net | typeof Missile.Patch)
    | (typeof Missile.Rain | typeof Missile.Pillar);
  x: number;
  y: number;
  /** Left, and at the start. */
  ticks: number;
  total: number;
  radius: number;
  /** Percent of its healing or damage. */
  might: number;
  /** The slot of the hero who made it; -1: a boss, or a hero who has left. */
  owner: number;
  /** Strikes once, when its time is up, with so much damage before `might`. */
  damage?: number | undefined;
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
  if (blocksSight(room, bolt.x, bolt.y)) return true;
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
  if (bolt.burst) {
    const rest = Math.round((bolt.damage * ORB_BURST_PERCENT) / 100);
    for (const e of world.enemies) {
      if (e === target || e.health <= 0 || !lineOfSight(room, target, e)) continue;
      if (Math.hypot(e.x - target.x, e.y - target.y) > bolt.burst) continue;
      damageTarget(world, e, rest, bolt.owner);
    }
  }
  // It does not add up: a new fire takes the place of what is left of the last.
  if (bolt.burn) {
    Object.assign(target, { burnTicks: BURN_TICKS, burnDamage: bolt.burn, burnBy: bolt.owner });
  }
  return true;
}

/** Fiends on fire: the arrow itself has done the damage of the first second. */
export function stepBurns(world: World): void {
  for (const enemy of world.enemies) {
    if (enemy.burnTicks === 0) continue;
    if (enemy.health <= 0) enemy.burnTicks = 0;
    else if (--enemy.burnTicks > 0 && enemy.burnTicks % BURN_EVERY === 0) {
      damageTarget(world, enemy, enemy.burnDamage, enemy.burnBy);
    }
  }
}

/** What skills have left on the fiends for a while. */
export function stepMarks(world: World): void {
  for (const enemy of world.enemies) {
    if (enemy.tripPause > 0) enemy.tripPause--;
    if (enemy.markTicks > 0 && --enemy.markTicks === 0) enemy.markPercent = 0;
  }
}

/** What each pulse of a zone does, in whole points: what is left over is carried on to the next. */
function pulseOf({ total, ticks, might }: Zone, every: number, each: number): number {
  const upTo = (pulse: number): number => Math.floor((pulse * each * might) / 100);
  const pulse = Math.round((total - ticks) / every);
  return upTo(pulse + 1) - upTo(pulse);
}

export function stepZones(world: World): void {
  world.zones = world.zones.filter((zone) => {
    if (zone.kind === Missile.Circle && zone.ticks % CIRCLE_EVERY === 0) {
      const amount = pulseOf(zone, CIRCLE_EVERY, CIRCLE_HEAL);
      for (const hero of world.heroes) {
        if (!hero || hero.health <= 0) continue;
        if (Math.hypot(hero.x - zone.x, hero.y - zone.y) > zone.radius) continue;
        heal(world, hero, amount, world.heroes[zone.owner] ?? null);
      }
    }
    if (zone.kind === Missile.Rain && zone.ticks % RAIN_EVERY === 0) {
      const amount = pulseOf(zone, RAIN_EVERY, RAIN_DAMAGE);
      for (const enemy of world.enemies) {
        if (enemy.health <= 0 || Math.hypot(enemy.x - zone.x, enemy.y - zone.y) > zone.radius) {
          continue;
        }
        damageTarget(world, enemy, amount, zone.owner);
      }
    }
    if (zone.kind === Missile.Patch) {
      for (const hero of world.heroes) {
        if (hero && Math.hypot(hero.x - zone.x, hero.y - zone.y) <= zone.radius) {
          hero.slowTicks = Math.max(hero.slowTicks, SLOW_TICKS);
        }
      }
    }
    if (--zone.ticks > 0) return true;
    if (zone.damage) {
      const amount = Math.round((zone.damage * zone.might) / 100);
      for (const enemy of world.enemies) {
        if (enemy.health <= 0 || Math.hypot(enemy.x - zone.x, enemy.y - zone.y) > zone.radius) {
          continue;
        }
        damageTarget(world, enemy, amount, zone.owner);
      }
    }
    return false;
  });
}
