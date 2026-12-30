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
  toughness,
} from "@couch-crawl/sim";
import { sleepingLine, weakerLine } from "./secretText";

const LINES: Record<number, string> = {
  [Puzzle.Echo]: "Watch the plates light up, then step on them in the same order",
  [Puzzle.Together]: "Stand on all glowing plates at the same time",
  [Puzzle.Callings]: "Each glowing plate wants the class written on it",
  [Puzzle.Embers]: "Beaten fiends drop embers: carry them to the glowing bowls before they go out",
  [Puzzle.Hammer]: "Lure his hammer onto the glowing plates, then run",
};
/** The hammer of one of four. */
const HAMMER_OF_FOUR = "Lure the King's hammer onto the glowing plates, then run";

export interface BossPanel {
  name: string;
  /** 0 to 1. */
  health: number;
  shielded: boolean;
  line: string;
  /** The line is about secrets: in the language of the player, the others are English. */
  secrets?: true;
}

/** One of the bosses who fight at once (docs/specs/foundry.md). */
export interface HallBar {
  type: number;
  name: string;
  /** 0 to 1; 0 once it has fallen. */
  health: number;
  shielded: boolean;
  /** It attacks within half a second (turns.ts). */
  next: boolean;
  fallen: boolean;
}
export interface HallPanel {
  bars: readonly HallBar[];
  /** What the King's puzzle wants, as long as he stands. */
  line: string;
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
    // Where several fight together nobody is alone in that way.
    if (!boss || !arena || arena.bosses.length > 1 || boss.state === EnemyState.Asleep) {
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

/** So long the line over a fight says what the secrets found were worth. */
export const BEGINS_TICKS = 8 * TICK_RATE;

/** Whether the fight against a boss has just begun. */
export class FightStart {
  private boss = -1;
  private since = 0;

  /** Call once per drawn frame. */
  begins(enemies: readonly { id: number; type: number; state: number }[], tick: number): boolean {
    const boss = enemies.find((e) => isBoss(e.type) && e.state !== EnemyState.Asleep);
    if (boss?.id !== this.boss) [this.boss, this.since] = [boss?.id ?? -1, tick];
    return !!boss && tick - this.since < BEGINS_TICKS;
  }
}

/**
 * All of them side by side, always in the order in which their turns come; nothing while they sleep
 * or once the last has fallen. `next`: whose turn it is, by `EnemyType`.
 */
export function hallPanel(
  enemies: readonly { type: number; health: number; state: number }[],
  order: readonly number[],
  hall: HallState | undefined,
  tick: number,
  next: number | undefined,
): HallPanel | undefined {
  const up = enemies.filter((e) => isBoss(e.type) && e.state !== EnemyState.Dying);
  if (!up.some((e) => e.state !== EnemyState.Asleep)) return undefined;
  const king = hall && up.some((e) => e.type === EnemyType.King);
  const seconds = king && hall.until > 0 ? secondsTo(hall.until, tick) : undefined;
  const bars = order.map((type): HallBar => {
    const boss = up.find((e) => e.type === type);
    return {
      type,
      // Four names in a row: without the article.
      name: BOSSES[type]!.name.replace(/^The /, ""),
      health: boss?.health ?? 0,
      shielded: !!boss && !!king && type === EnemyType.King && seconds === undefined,
      next: !!boss && type === next,
      fallen: !boss,
    };
  });
  if (!king) return { bars, line: "" };
  if (seconds !== undefined) {
    return { bars, line: `The King's shield is broken: hit him! (${seconds} s)` };
  }
  const wanted = hall.puzzle === Puzzle.Hammer ? HAMMER_OF_FOUR : (LINES[hall.puzzle] ?? "");
  return { bars, line: `${wanted} (${hall.done} of ${hall.need})` };
}

const secondsTo = (until: number, tick: number): number =>
  Math.max(Math.ceil((until - tick) / TICK_RATE), 0);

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
  /** The fight has just begun (`FightStart`). */
  begins = false,
): BossPanel | undefined {
  const up = enemies.filter((e) => isBoss(e.type) && e.state !== EnemyState.Dying);
  // Of several the King as long as he stands: his puzzle has to be read. It is about nobody else.
  const king = hall && up.find((e) => e.type === EnemyType.King);
  const boss = king ?? up[0];
  if (!boss) return undefined;
  const tough = toughness(found, boss.type);
  const name = tough > 1 ? `${BOSSES[boss.type]!.name} x${tough}` : BOSSES[boss.type]!.name;
  if (boss.state === EnemyState.Asleep) {
    // What is found, what is missing and what it costs, while there is still time to fetch it.
    if (!before) return undefined;
    const line = sleepingLine(found, boss.type);
    return { name, health: boss.health, shielded: false, line, secrets: true };
  }
  if (!king) {
    const weaker = begins ? weakerLine(found, boss.type) : "";
    if (weaker) return { name, health: boss.health, shielded: false, line: weaker, secrets: true };
    const line = alone ? "It recovers too fast for one hero alone: this one takes a team" : "";
    return { name, health: boss.health, shielded: false, line };
  }
  if (hall.until > 0) {
    const line = `His shield is broken: hit him! (${secondsTo(hall.until, tick)} s)`;
    return { name, health: boss.health, shielded: false, line };
  }
  const line = `${LINES[hall.puzzle] ?? ""} (${hall.done} of ${hall.need})`;
  return { name, health: boss.health, shielded: true, line };
}
