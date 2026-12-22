/**
 * Which sounds are due, from what changed between two frames. It reads only what a client
 * knows in local and in online play, so the simulation and the protocol need no events. No
 * DOM or Phaser imports, so it is tested in Node.
 */
import { Action, EnemyState, HERO_MAX_HEALTH } from "@couch-crawl/sim";
import type { SoundName } from "./soundSynth";

export interface SoundFrame {
  /** Anything that differs between floors, such as `room.walls`: a new floor is silent. */
  floor: unknown;
  ownSlot: number | undefined;
  heroes: readonly { slot: number; x: number; y: number; health: number; action: number }[];
  /** `state` is an `EnemyState`; `health` in any unit that falls with damage. */
  enemies: readonly { id: number; x: number; y: number; health: number; state: number }[];
  gold: number;
  items: number;
  exitOpen: boolean;
  cleared: boolean;
  over: boolean;
}

export interface Cue {
  name: SoundName;
  /** 0 to 1: how near it happened. */
  gain: number;
}

/** Fights further from the own hero than this are not heard. */
export const HEARING_RANGE = 480;
/** A teammate going down or getting up is heard from anywhere, at least this loud. */
const TEAM_GAIN = 0.35;

/** Smaller gains are the slow recovery of resting, which makes no sound. */
const HEAL_STEP = 5;

const SKILL_ACTIONS: readonly number[] = [Action.BigSweep, Action.BackOff, Action.PepTalk];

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

    const cues = new Map<SoundName, number>();
    const cue = (name: SoundName, gain = 1): void => {
      if (gain > 0) cues.set(name, Math.max(gain, cues.get(name) ?? 0));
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
        if (hero.health < HERO_MAX_HEALTH) cue("revived", team);
      } else if (mine && hero.health < was.health) cue("hurt");
      else if (mine && was.health > 0 && hero.health >= was.health + HEAL_STEP) cue("heal");

      if (!mine || hero.action === was.action) continue;
      if (hero.action === Action.Swing) cue("swing");
      else if (hero.action === Action.Dodge) cue("dodge");
      else if (SKILL_ACTIONS.includes(hero.action)) cue("skill");
    }

    // An enemy that is merely gone may only have left the view radius of the server, so a
    // kill is one seen dying.
    const enemies = new Map(before.enemies.map((e) => [e.id, e]));
    for (const enemy of frame.enemies) {
      const was = enemies.get(enemy.id);
      if (!was || was.state === EnemyState.Dying) continue;
      if (enemy.state === EnemyState.Dying) cue("kill", near(enemy));
      else if (enemy.health > 0 && enemy.health < was.health) cue("hit", near(enemy));
    }

    if (frame.gold > before.gold) cue("coin");
    if (frame.items > before.items) cue("item");
    if (frame.over && !before.over) cue("over");
    if (frame.cleared && !before.cleared) cue("cleared");
    else if (frame.exitOpen && !before.exitOpen) cue("exit");

    return [...cues].map(([name, gain]) => ({ name, gain }));
  }
}
