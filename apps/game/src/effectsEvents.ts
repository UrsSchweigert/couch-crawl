/**
 * Which effects are due, from what changed between two frames. Like soundEvents.ts it reads
 * only what a client knows in local and in online play. No DOM or Phaser imports.
 */
import { Action, ENEMY_KINDS, EnemyState, EnemyType, SKILLS } from "@couch-crawl/sim";

export interface EffectHero {
  slot: number;
  x: number;
  y: number;
  aimX: number;
  aimY: number;
  action: number;
  health: number;
  /** 0 to 1, for a downed hero. */
  revive: number;
}

export interface EffectEnemy {
  id: number;
  type: number;
  x: number;
  y: number;
  facing: number;
  health: number;
  state: number;
}

export interface EffectShot {
  id: number;
  x: number;
  y: number;
  fuse: number;
}

export interface EffectFrame {
  /** Anything that differs between floors, such as `room.walls`: a new floor is silent. */
  floor: unknown;
  ownSlot: number | undefined;
  heroes: readonly EffectHero[];
  enemies: readonly EffectEnemy[];
  shots: readonly EffectShot[];
  over: boolean;
}

export type EffectKind =
  | "swing"
  | "sweep"
  | "backOff"
  | "pepTalk"
  | "dodge"
  | "dodgeTrail"
  | "potion"
  | "pepHeal"
  | "hurt"
  | "downed"
  | "reviving"
  | "revived"
  | "spawn"
  | "hit"
  | "death"
  | "swipe"
  | "spit"
  | "burst"
  | "scrape"
  | "chargeTrail"
  | "chargeEnd";

export interface Effect {
  kind: EffectKind;
  x: number;
  y: number;
  /** World direction: the aim, the facing or the way of movement. */
  angle: number;
  /** For hero effects. */
  slot: number;
  /** For fiend effects: the `EnemyType`. */
  type: number;
  /** The own hero's effects are drawn at full strength and never dropped first. */
  own: boolean;
}

/** Milliseconds between two puffs of anything that goes on: trails, scraping, reviving. */
export const TRAIL_MS = 50;
const SLOW_MS = 130;
/** A Pep Talk seen this long ago explains a heal; otherwise it was the potion. */
export const PEP_MEMORY_MS = 500;
/** Health that comes back by itself arrives in ones. */
const REGEN_GAIN = 1;
/** A shot gone with more fuse than this left only went out of view. */
const BURST_FUSE = 10;

interface Pep {
  x: number;
  y: number;
  at: number;
}

export class EffectWatcher {
  private last: EffectFrame | undefined;
  /** By enemy id: the tick the running windup was first seen. */
  private windups = new Map<number, number>();
  private peps: Pep[] = [];
  private trailAt = -Infinity;
  private slowAt = -Infinity;

  /**
   * Call once per drawn frame. `tick` is the game's (it stands still while paused), `now` is
   * in milliseconds. The first frame of a floor only sets the baseline. Frames are copied,
   * so the caller may pass live objects of the world.
   */
  watch(frame: EffectFrame, tick: number, now: number): Effect[] {
    const before = this.last;
    this.last = {
      ...frame,
      heroes: frame.heroes.map((h) => ({ ...h })),
      enemies: frame.enemies.map((e) => ({ ...e })),
      shots: frame.shots.map((s) => ({ ...s })),
    };
    if (!before || before.floor !== frame.floor || before.ownSlot !== frame.ownSlot) {
      this.windups.clear();
      this.peps = [];
      return [];
    }
    const effects: Effect[] = [];
    const trail = now - this.trailAt >= TRAIL_MS;
    if (trail) this.trailAt = now;
    const slow = now - this.slowAt >= SLOW_MS;
    if (slow) this.slowAt = now;
    this.heroes(before, frame, now, trail, slow, effects);
    this.enemies(before, frame, tick, trail, slow, effects);
    this.shots(before, frame, effects);
    return effects;
  }

  private heroes(
    before: EffectFrame,
    frame: EffectFrame,
    now: number,
    trail: boolean,
    slow: boolean,
    effects: Effect[],
  ): void {
    const was = new Map(before.heroes.map((h) => [h.slot, h]));
    const add = (kind: EffectKind, hero: EffectHero, angle: number): void => {
      const { x, y, slot } = hero;
      effects.push({ kind, x, y, angle, slot, type: 0, own: slot === frame.ownSlot });
    };
    this.peps = this.peps.filter((pep) => now - pep.at < PEP_MEMORY_MS);
    // All Pep Talks first: the healed may come before the healer in the list.
    for (const hero of frame.heroes) {
      if (hero.action === Action.PepTalk && was.get(hero.slot)?.action !== Action.PepTalk) {
        this.peps.push({ x: hero.x, y: hero.y, at: now });
      }
    }
    const range = SKILLS[2].range;
    for (const hero of frame.heroes) {
      const old = was.get(hero.slot);
      if (!old) continue;
      const aim = Math.atan2(hero.aimY, hero.aimX);
      const moved = Math.hypot(hero.x - old.x, hero.y - old.y);
      const heading = moved > 0.05 ? Math.atan2(hero.y - old.y, hero.x - old.x) : aim;
      if (hero.action !== old.action) {
        if (hero.action === Action.Swing) add("swing", hero, aim);
        else if (hero.action === Action.BigSweep) add("sweep", hero, aim);
        else if (hero.action === Action.BackOff) add("backOff", hero, aim);
        else if (hero.action === Action.PepTalk) add("pepTalk", hero, aim);
        else if (hero.action === Action.Dodge) add("dodge", hero, heading);
      }
      if (hero.action === Action.Dodge && trail && moved > 0.05) add("dodgeTrail", hero, heading);

      if (old.health > 0 && hero.health === 0) add("downed", hero, aim);
      else if (old.health === 0 && hero.health > 0) {
        if (!before.over) add("revived", hero, aim);
      } else if (hero.health < old.health) add("hurt", hero, aim);
      else if (hero.health > old.health + REGEN_GAIN) {
        const pep = this.peps.some((p) => Math.hypot(hero.x - p.x, hero.y - p.y) <= range + 16);
        add(pep ? "pepHeal" : "potion", hero, aim);
      }
      if (hero.health === 0 && hero.revive > 0 && slow) add("reviving", hero, aim);
    }
  }

  private enemies(
    before: EffectFrame,
    frame: EffectFrame,
    tick: number,
    trail: boolean,
    slow: boolean,
    effects: Effect[],
  ): void {
    const was = new Map(before.enemies.map((e) => [e.id, e]));
    const present = new Set<number>();
    for (const enemy of frame.enemies) {
      present.add(enemy.id);
      const add = (kind: EffectKind): void => {
        const { x, y, type, facing } = enemy;
        effects.push({ kind, x, y, angle: facing, slot: -1, type, own: false });
      };
      const old = was.get(enemy.id);
      if (enemy.state === EnemyState.Windup && old?.state !== EnemyState.Windup) {
        this.windups.set(enemy.id, tick);
      }
      if (!old) {
        if (enemy.state === EnemyState.Spawning) add("spawn");
        continue;
      }
      if (old.state === EnemyState.Dying) continue;
      if (enemy.state === EnemyState.Dying) {
        add("death");
        continue;
      }
      if (enemy.health < old.health) add("hit");

      if (enemy.state === EnemyState.Windup) {
        if (enemy.type === EnemyType.Boulderback && slow) add("scrape");
      } else if (enemy.state === EnemyState.Charge) {
        if (trail) add("chargeTrail");
      } else if (enemy.state === EnemyState.Recover && old.state !== EnemyState.Recover) {
        if (old.state === EnemyState.Charge) add("chargeEnd");
        else if (old.state === EnemyState.Windup && enemy.type === EnemyType.Mudling) {
          // A windup cut short by Back Off does not swipe.
          const since = this.windups.get(enemy.id) ?? tick;
          if (tick - since >= ENEMY_KINDS[1].windup * 0.75) add("swipe");
        }
      }
    }
    for (const id of this.windups.keys()) if (!present.has(id)) this.windups.delete(id);
  }

  private shots(before: EffectFrame, frame: EffectFrame, effects: Effect[]): void {
    const add = (kind: EffectKind, shot: EffectShot): void => {
      const { x, y } = shot;
      effects.push({ kind, x, y, angle: 0, slot: -1, type: EnemyType.Puffcap, own: false });
    };
    const old = new Set(before.shots.map((s) => s.id));
    const now = new Set(frame.shots.map((s) => s.id));
    for (const shot of before.shots) {
      if (!now.has(shot.id) && shot.fuse <= BURST_FUSE) add("burst", shot);
    }
    for (const shot of frame.shots) if (!old.has(shot.id)) add("spit", shot);
  }
}
