/**
 * Whose blow landed where. Nobody tells the client, so it is worked out from what it sees: who
 * has just struck, whose health went down, and where an arrow or bolt was when it vanished.
 * No DOM or Phaser imports.
 */
import type { HeroClassValue } from "@couch-crawl/protocol";
import {
  Action,
  BEAM_SIDE,
  BOSSES,
  CLASSES,
  ENEMY_KINDS,
  EnemyState,
  EnemyType,
  type FiendType,
  Missile,
} from "@couch-crawl/sim";
import type { EffectEnemy, EffectHero, EffectKind, EffectMissile } from "./effectsEvents";

/** How long after a strike a loss of health is still its doing: online the two arrive apart. */
const WINDOW_MS = 350;
/** Further than a bolt flies between two snapshots. */
const AHEAD = 40;
const STEP = 5;
/** `BOLT_RADIUS` of the simulation, and a little for what is drawn between two ticks. */
const BOLT_REACH = 10;
/** A shot at something this near may never have been seen flying. */
const POINT_BLANK = 70;
const SLACK = 14;

type Attack = (typeof CLASSES)[HeroClassValue]["attack"];
const ATTACKS = new Map<number, Attack>(
  Object.values(CLASSES).flatMap((kit) =>
    [kit.attack, ...kit.skills].map((attack) => [attack.action, attack] as const),
  ),
);
/** What a strike looks like on whom it hits. */
const MELEE: Record<number, EffectKind> = {
  [Action.Swing]: "cut",
  [Action.BigSweep]: "crush",
  [Action.BackOff]: "shove",
  [Action.Flash]: "burn",
  [Action.Tide]: "moonlit",
  [Action.Beam]: "moonlit",
  [Action.TwinCut]: "stab",
  [Action.Lunge]: "stab",
  [Action.Trip]: "tripped",
};
const RANGED: Record<number, EffectKind> = {
  [Action.Bolt]: "zap",
  [Action.Shot]: "pierce",
  [Action.Volley]: "pierce",
  [Action.FireArrow]: "ignite",
  [Action.Orb]: "orbBursts",
};
/** What a shot looks like in flight; every other one is a plain arrow. */
const SENDS: Record<number, number> = {
  [Action.Bolt]: Missile.Light,
  [Action.FireArrow]: Missile.FireArrow,
  [Action.Orb]: Missile.Orb,
};
/** What a missile looks like where it hits. */
const LANDS: Record<number, EffectKind> = {
  [Missile.Light]: "zap",
  [Missile.FireArrow]: "ignite",
  [Missile.Orb]: "orbBursts",
};

/** What anybody's blow looks like, bare hands to arrow. */
const BLOWS = new Set([...Object.values(MELEE), ...Object.values(RANGED)]);

/** Where a boss is being hit, of all that has just happened. */
export const blowsOnBoss = <T extends { kind: EffectKind; boss?: number }>(
  effects: readonly T[],
): (T & { boss: number })[] =>
  effects.filter((e): e is T & { boss: number } => e.boss !== undefined && BLOWS.has(e.kind));

interface Strike {
  slot: number;
  action: number;
  x: number;
  y: number;
  aimX: number;
  aimY: number;
  at: number;
  /** Ids of the enemies it has already been seen to hit. */
  hit: Set<number>;
}

export interface Impact {
  kind: EffectKind;
  slot: number;
  /** Where, and which way the blow went. */
  x: number;
  y: number;
  angle: number;
  enemy?: EffectEnemy;
}

export const radiusOf = (enemy: EffectEnemy): number =>
  enemy.boss
    ? (BOSSES[enemy.boss]?.radius ?? 34)
    : (ENEMY_KINDS[enemy.type as FiendType]?.radius ?? 12);

/** Blows and bolts do something to it: not to a sleeping boss, nor to the King's shield. */
export const open = (enemy: EffectEnemy): boolean =>
  enemy.state !== EnemyState.Dying &&
  enemy.state !== EnemyState.Asleep &&
  (enemy.boss !== EnemyType.King || enemy.state === EnemyState.Dazed);

/** The side of the enemy that the blow comes from. */
export function edge(enemy: EffectEnemy, angle: number): { x: number; y: number } {
  const back = radiusOf(enemy) * 0.6;
  return { x: enemy.x - Math.cos(angle) * back, y: enemy.y - Math.sin(angle) * back };
}

export class HitFinder {
  private strikes: Strike[] = [];
  /** By missile id: the slot of whoever sent it, or -1. */
  private readonly owners = new Map<number, number>();
  /** By enemy id: when a missile was last seen to end in it. */
  private readonly struck = new Map<number, number>();

  clear(): void {
    this.strikes = [];
    this.owners.clear();
    this.struck.clear();
  }

  /** A hero has started an action. Bosses in its reach are hit there and then: see `blame`. */
  strike(hero: EffectHero, enemies: readonly EffectEnemy[], now: number): Impact[] {
    if (!ATTACKS.has(hero.action)) return [];
    const { slot, action, x, y, aimX, aimY } = hero;
    const strike: Strike = { slot, action, x, y, aimX, aimY, at: now, hit: new Set() };
    this.strikes.push(strike);
    const kind = MELEE[action];
    if (!kind) return [];
    // One blow is too small a share of a boss's health to show in a snapshot.
    return enemies
      .filter((e) => e.boss && open(e) && reaches(strike, e))
      .map((e) => this.land(strike, kind, e));
  }

  /** The latest hero to have started this action, for a net or circle that has just appeared. */
  caster(action: number, now: number): Strike | undefined {
    return this.strikes.filter((s) => s.action === action && now - s.at <= WINDOW_MS * 2).at(-1);
  }

  /** The enemy has lost health: to whom? Undefined if a missile did it or nobody is found. */
  blame(
    enemy: EffectEnemy,
    old: EffectEnemy,
    ownSlot: number | undefined,
    now: number,
  ): Impact | undefined {
    const recent = this.strikes.filter((s) => now - s.at <= WINDOW_MS && !s.hit.has(enemy.id));
    // The own blow first: that is the one the player waits for.
    recent.sort((a, b) => Number(b.slot === ownSlot) - Number(a.slot === ownSlot));
    for (const strike of recent) {
      const kind = MELEE[strike.action];
      // Where it stood before: a shove has already moved it.
      if (kind && (reaches(strike, old) || reaches(strike, enemy))) {
        return this.land(strike, kind, enemy);
      }
    }
    if (now - (this.struck.get(enemy.id) ?? -Infinity) <= WINDOW_MS) return undefined;
    for (const strike of recent) {
      const kind = RANGED[strike.action];
      if (kind && pointBlank(strike, old)) return this.land(strike, kind, enemy);
    }
    return undefined;
  }

  private land(strike: Strike, kind: EffectKind, enemy: EffectEnemy): Impact {
    strike.hit.add(enemy.id);
    const angle = Math.atan2(enemy.y - strike.y, enemy.x - strike.x);
    return { kind, slot: strike.slot, angle, enemy, ...edge(enemy, angle) };
  }

  ownerOf(missile: EffectMissile): number {
    return this.owners.get(missile.id) ?? -1;
  }

  /** What lies on the floor belongs to whoever laid it, too. */
  own({ id }: EffectMissile, slot: number): void {
    this.owners.set(id, slot);
  }

  forget({ id }: EffectMissile): void {
    this.owners.delete(id);
  }

  /** A missile has appeared: it belongs to the nearest hero who has just shot one like it. */
  claim(missile: EffectMissile, now: number): void {
    if (this.owners.has(missile.id)) return;
    let nearest = Infinity;
    for (const s of this.strikes) {
      if (!RANGED[s.action] || (SENDS[s.action] ?? Missile.Arrow) !== missile.kind) continue;
      if (now - s.at > WINDOW_MS * 2) continue;
      const distance = Math.hypot(s.x - missile.x, s.y - missile.y);
      if (distance >= nearest) continue;
      nearest = distance;
      this.owners.set(missile.id, s.slot);
    }
  }

  /** A missile has gone: into an enemy, a wall, or out of breath. */
  ended(
    missile: EffectMissile,
    enemies: readonly EffectEnemy[],
    solid: ((x: number, y: number) => boolean) | undefined,
    now: number,
  ): Impact {
    const slot = this.ownerOf(missile);
    this.owners.delete(missile.id);
    const { angle } = missile;
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    for (let far = 0; far <= AHEAD; far += STEP) {
      const [x, y] = [missile.x + dx * far, missile.y + dy * far];
      if (solid?.(x, y)) {
        return { kind: "wall", slot, angle, x: x - dx * STEP, y: y - dy * STEP };
      }
      const enemy = enemies.find(
        (e) => open(e) && Math.hypot(e.x - x, e.y - y) <= radiusOf(e) + BOLT_REACH,
      );
      if (!enemy) continue;
      this.struck.set(enemy.id, now);
      const kind = LANDS[missile.kind] ?? "pierce";
      return { kind, slot, angle, enemy, ...edge(enemy, angle) };
    }
    return { kind: "fizzle", slot, angle, x: missile.x, y: missile.y };
  }

  /** Forgets what is over. */
  tidy(now: number): void {
    this.strikes = this.strikes.filter((s) => now - s.at <= WINDOW_MS * 2);
    for (const [id, at] of this.struck) if (now - at > WINDOW_MS) this.struck.delete(id);
  }
}

function reaches(strike: Strike, enemy: EffectEnemy): boolean {
  const { range, cos } = ATTACKS.get(strike.action)!;
  const [dx, dy] = [enemy.x - strike.x, enemy.y - strike.y];
  const distance = Math.hypot(dx, dy);
  const radius = radiusOf(enemy);
  if (distance > range + radius + SLACK) return false;
  if (strike.action === Action.Beam) {
    const [along, aside] = [
      dx * strike.aimX + dy * strike.aimY,
      dx * strike.aimY - dy * strike.aimX,
    ];
    return along > -radius && Math.abs(aside) <= BEAM_SIDE + radius + SLACK;
  }
  if (distance <= radius + SLACK * 2) return true;
  return (dx * strike.aimX + dy * strike.aimY) / distance >= cos - 0.2;
}

function pointBlank(strike: Strike, enemy: EffectEnemy): boolean {
  const [dx, dy] = [enemy.x - strike.x, enemy.y - strike.y];
  const distance = Math.hypot(dx, dy);
  if (distance > POINT_BLANK + radiusOf(enemy)) return false;
  return distance <= 24 || (dx * strike.aimX + dy * strike.aimY) / distance >= 0.7;
}
