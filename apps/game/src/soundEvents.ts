/**
 * Which sounds are due, from what changed between two frames. It reads only what a client
 * knows in local and in online play, so the simulation and the protocol need no events. No
 * DOM or Phaser imports, so it is tested in Node.
 */
import {
  Action,
  CHARGE_HIT_DISTANCE,
  EnemyState,
  EnemyType,
  REVIVE_HEALTH,
} from "@couch-crawl/sim";
import type { CueName } from "./soundClips";

export interface SoundFrame {
  /** Anything that differs between floors, such as `room.walls`: a new floor is silent. */
  floor: unknown;
  ownSlot: number | undefined;
  heroes: readonly {
    slot: number;
    x: number;
    y: number;
    health: number;
    /** The most health, where known. */
    most?: number;
    action: number;
  }[];
  /** `type` is an `EnemyType`, `state` an `EnemyState`; `health` in any unit that falls. */
  enemies: readonly {
    id: number;
    type: number;
    x: number;
    y: number;
    health: number;
    state: number;
  }[];
  gold: number;
  /** Rarities of the own gear, added up. */
  gear: number;
  exitOpen: boolean;
  cleared: boolean;
  over: boolean;
}

export interface Cue {
  name: CueName;
  /** 0 to 1: how near it happened. */
  gain: number;
  /** For what a fiend does or suffers: its `EnemyType`, which has its own voice. */
  fiend?: number;
}

/** Fights further from the own hero than this are not heard. */
export const HEARING_RANGE = 480;
/** A teammate going down or getting up is heard from anywhere, at least this loud. */
const TEAM_GAIN = 0.35;

/** Smaller gains are the slow recovery of resting, which makes no sound. */
const HEAL_STEP = 5;
/** A revived hero may have recovered a little before the first frame that shows it. */
const REVIVE_SLACK = 5;
/** A charge has hit a hero this near it; wider than the rule, as a client smooths positions. */
const RAM_RANGE = CHARGE_HIT_DISTANCE * 2;

/** What is heard of the own hero's actions. */
const OWN_ACTIONS: Record<number, CueName> = {
  [Action.Swing]: "swing",
  [Action.BigSweep]: "skill",
  [Action.BackOff]: "skill",
  [Action.Dodge]: "dodge",
  [Action.Bolt]: "bolt",
  [Action.Mend]: "mend",
  [Action.HealingCircle]: "circle",
  [Action.Flash]: "flash",
  [Action.Shot]: "shot",
  [Action.Volley]: "volley",
  [Action.Snare]: "snare",
  [Action.Stealth]: "stealth",
};

export class SoundWatcher {
  private last: SoundFrame | undefined;

  /**
   * Call once per drawn frame. The first frame of a floor only sets the baseline. Frames are
   * copied, so the caller may pass live objects of the world.
   */
  watch(frame: SoundFrame): Cue[] {
    const before = this.last;
    this.last = {
      ...frame,
      heroes: frame.heroes.map((h) => ({ ...h })),
      enemies: frame.enemies.map((e) => ({ ...e })),
    };
    if (!before || before.floor !== frame.floor || before.ownSlot !== frame.ownSlot) return [];

    // One cue per sound and fiend voice, as near as the nearest; one per Warrior who taunts.
    const cues = new Map<string, Cue>();
    const cue = (name: CueName, gain = 1, fiend?: number, slot?: number): void => {
      const key = `${name} ${fiend ?? ""} ${slot ?? ""}`;
      if (gain <= (cues.get(key)?.gain ?? 0)) return;
      cues.set(key, fiend === undefined ? { name, gain } : { name, gain, fiend });
    };
    const own = frame.heroes.find((h) => h.slot === frame.ownSlot);
    const near = (at: { x: number; y: number }): number =>
      own ? Math.max(1 - Math.hypot(at.x - own.x, at.y - own.y) / HEARING_RANGE, 0) : 0;

    const heroes = new Map(before.heroes.map((h) => [h.slot, h]));
    for (const hero of frame.heroes) {
      const was = heroes.get(hero.slot);
      if (!was) continue;
      const mine = hero.slot === frame.ownSlot;
      const team = mine ? 1 : Math.max(near(hero), TEAM_GAIN);
      if (was.health > 0 && hero.health === 0) cue("downed", team);
      // A new floor or restart raises the fallen to full health; a revive does not. Online
      // the teammates arrive later than the floor, so the health is what tells them apart.
      else if (was.health === 0 && hero.health > 0) {
        if (hero.health < (hero.most ?? REVIVE_HEALTH + REVIVE_SLACK + 1)) cue("revived", team);
      } else if (mine && hero.health < was.health) cue("hurt");
      else if (mine && was.health > 0 && hero.health >= was.health + HEAL_STEP) cue("heal");

      if (hero.action === was.action) continue;
      // The party hears who has called the fiends over.
      if (hero.action === Action.Taunt) cue("taunt", mine ? 1 : near(hero), undefined, hero.slot);
      const sound = mine ? OWN_ACTIONS[hero.action] : undefined;
      if (sound) cue(sound);
    }

    // An enemy that is merely gone may only have left the view radius of the server, so a
    // kill is one seen dying.
    const enemies = new Map(before.enemies.map((e) => [e.id, e]));
    for (const enemy of frame.enemies) {
      const was = enemies.get(enemy.id);
      if (!was || was.state === EnemyState.Dying) continue;
      if (enemy.state === EnemyState.Dying) cue("kill", near(enemy), enemy.type);
      else if (enemy.health > 0 && enemy.health < was.health) cue("hit", near(enemy), enemy.type);
      if (enemy.state === EnemyState.Dying) continue;
      if (was.state === EnemyState.Spawning && enemy.state !== EnemyState.Spawning)
        cue("notice", near(enemy), enemy.type);
      if (enemy.state === EnemyState.Windup && was.state !== EnemyState.Windup)
        cue("windup", near(enemy), enemy.type);
      // A windup that ends unhurt was carried out; a hurt one was most likely interrupted.
      // A Boulderback's ends in its charge, and its attack is heard where that hits.
      if (
        was.state === EnemyState.Windup &&
        enemy.state === EnemyState.Recover &&
        enemy.type !== EnemyType.Boulderback &&
        enemy.health >= was.health
      )
        cue("attack", near(enemy), enemy.type);
      // Only a Boulderback charges.
      if (enemy.state === EnemyState.Charge && was.state !== EnemyState.Charge)
        cue("roar", near(enemy));
    }
    const charging = frame.enemies.filter(
      (e) =>
        e.type === EnemyType.Boulderback &&
        (e.state === EnemyState.Charge || enemies.get(e.id)?.state === EnemyState.Charge),
    );
    for (const hero of frame.heroes) {
      const was = heroes.get(hero.slot);
      if (!was || hero.health >= was.health) continue;
      if (charging.some((e) => Math.hypot(e.x - hero.x, e.y - hero.y) <= RAM_RANGE))
        cue("attack", near(hero), EnemyType.Boulderback);
    }

    if (frame.gold > before.gold) cue("coin");
    if (frame.gear > before.gear) cue("item");
    if (frame.over && !before.over) cue("over");
    if (frame.cleared && !before.cleared) cue("cleared");
    else if (frame.exitOpen && !before.exitOpen) cue("exit");

    return [...cues.values()];
  }
}
