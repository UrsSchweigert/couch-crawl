/** What stands at the top of the screen in a boss fight. No DOM or Phaser, so it is tested. */
import type { HallState } from "@couch-crawl/protocol";
import { BOSSES, EnemyState, Puzzle, TICK_RATE, isBoss, toughness } from "@couch-crawl/sim";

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

export function bossPanel(
  enemies: readonly { type: number; health: number; state: number }[],
  hall: HallState | undefined,
  tick: number,
  /** The secrets found: each one missing makes him tougher, and that is in the name. */
  found: number,
): BossPanel | undefined {
  const boss = enemies.find((e) => isBoss(e.type));
  if (!boss || boss.state === EnemyState.Asleep || boss.state === EnemyState.Dying)
    return undefined;
  const tough = toughness(found, boss.type);
  const name = tough > 1 ? `${BOSSES[boss.type]!.name} x${tough}` : BOSSES[boss.type]!.name;
  if (!hall) return { name, health: boss.health, shielded: false, line: "" };
  if (hall.until > 0) {
    const seconds = Math.max(Math.ceil((hall.until - tick) / TICK_RATE), 0);
    const line = `His shield is broken: hit him! (${seconds} s)`;
    return { name, health: boss.health, shielded: false, line };
  }
  const line = `${LINES[hall.puzzle] ?? ""} (${hall.done} of ${hall.need})`;
  return { name, health: boss.health, shielded: true, line };
}
