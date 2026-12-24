/** What stands at the top of the screen in a boss fight. No DOM or Phaser, so it is tested. */
import type { HallState } from "@couch-crawl/protocol";
import {
  BOSSES,
  EnemyState,
  EnemyType,
  Puzzle,
  TICK_RATE,
  type Arena,
  companyLeft,
  inArena,
  isBoss,
  secretsOf,
  toughness,
} from "@couch-crawl/sim";

const LINES: Record<number, string> = {
  [Puzzle.Echo]: "Watch the plates light up, then step on them in the same order",
  [Puzzle.Together]: "Stand on all glowing plates at the same time",
  [Puzzle.Callings]: "Each glowing plate wants the class written on it",
  [Puzzle.Embers]: "Beaten fiends drop embers: carry them to the glowing bowls before they go out",
  [Puzzle.Hammer]: "Lure his hammer onto the glowing plates, then run",
};

export interface BossPanel {
  name: string;
  /** 0 to 1. */
  health: number;
  shielded: boolean;
  line: string;
}

/** "1 of 3 secrets found here.", or for the last boss those of the whole run. */
function secretsFor(found: number, boss: number): string {
  const secrets = secretsOf(found, boss);
  const here = boss === EnemyType.King ? "" : " here";
  return `${secrets.found} of ${secrets.of} secrets found${here}.`;
}

/**
 * Whether a boss takes its heroes for one alone, by the rule of the simulation (`companyLeft`), from
 * what the page sees: all heroes of the run are always in view. A page loaded in the middle of a
 * fight does not know who was there before.
 */
export class LoneWatch {
  private boss = -1;
  private most = 0;
  private left = 0;
  private tick = 0;

  /** Call once per drawn frame. */
  alone(
    enemies: readonly { id: number; type: number; state: number }[],
    heroes: readonly { x: number; y: number; health: number }[],
    arena: Arena | undefined,
    tick: number,
  ): boolean {
    const boss = enemies.find((e) => isBoss(e.type));
    if (!boss || !arena || boss.state === EnemyState.Asleep) {
      this.boss = -1;
      return false;
    }
    if (boss.id !== this.boss) [this.boss, this.most, this.left] = [boss.id, 0, 0];
    else if (tick <= this.tick) return this.left === 0;
    const there = heroes.filter((h) => h.health > 0 && inArena(arena, h)).length;
    this.most = Math.max(this.most, there);
    this.left = companyLeft(this.left, this.most, heroes.length, tick - this.tick);
    this.tick = tick;
    return this.left === 0;
  }
}

export function bossPanel(
  enemies: readonly { type: number; health: number; state: number }[],
  hall: HallState | undefined,
  tick: number,
  /** The secrets found: each one missing makes him tougher, and that is in the name. */
  found: number,
  /** The own hero stands before a boss who still sleeps. */
  before = false,
  /** It recovers as from one hero alone (`LoneWatch`): faster than that one can strike. */
  alone = false,
): BossPanel | undefined {
  const boss = enemies.find((e) => isBoss(e.type));
  if (!boss || boss.state === EnemyState.Dying) return undefined;
  const tough = toughness(found, boss.type);
  const name = tough > 1 ? `${BOSSES[boss.type]!.name} x${tough}` : BOSSES[boss.type]!.name;
  if (boss.state === EnemyState.Asleep) {
    // What is missing and what it costs, while there is still time to fetch it.
    if (!before || tough === 1) return undefined;
    // From the last hall there is no way back to them.
    const fetch = boss.type === EnemyType.King ? "" : " Missed ones can still be fetched.";
    const line = `${secretsFor(found, boss.type)} ${BOSSES[boss.type]!.name} is ${tough} times as tough.${fetch}`;
    return { name, health: boss.health, shielded: false, line };
  }
  if (!hall) {
    const line = alone ? "It recovers too fast for one hero alone: this one takes a team" : "";
    return { name, health: boss.health, shielded: false, line };
  }
  if (hall.until > 0) {
    const seconds = Math.max(Math.ceil((hall.until - tick) / TICK_RATE), 0);
    const line = `His shield is broken: hit him! (${seconds} s)`;
    return { name, health: boss.health, shielded: false, line };
  }
  const line = `${LINES[hall.puzzle] ?? ""} (${hall.done} of ${hall.need})`;
  return { name, health: boss.health, shielded: true, line };
}
