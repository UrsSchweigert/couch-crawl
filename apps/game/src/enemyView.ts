/**
 * Placeholder drawing of enemies, their spore shots and the orange warnings that show where
 * an attack will land (docs/specs/enemies.md, "Readability").
 */
import Phaser from "phaser";
import {
  CHARGE_HIT_DISTANCE,
  CHARGE_STEP,
  CHARGE_TICKS,
  ENEMY_KINDS,
  EnemyState,
  EnemyType,
  SHOT_FUSE,
  SHOT_RADIUS,
} from "@couch-crawl/sim";
import { toScreen } from "./view";

/** An enemy as the renderer needs it, from the local world or from the server. */
export interface EnemyView {
  id: number;
  type: number;
  x: number;
  y: number;
  facing: number;
  /** 0 to 1 of its maximum. */
  health: number;
  state: number;
}

export interface ShotView {
  id: number;
  x: number;
  y: number;
  fuse: number;
}

/** Red, and no player's colour, so a warning is never mistaken for somebody's attack. */
const WARNING = 0xff1f4b;
const FLASH_MS = 100;
const BURST_MS = 200;
const LOOKS: Record<number, { color: number; height: number }> = {
  [EnemyType.Mudling]: { color: 0x8a6d4b, height: 14 },
  [EnemyType.Puffcap]: { color: 0xb05ac8, height: 30 },
  [EnemyType.Boulderback]: { color: 0x8c93a6, height: 32 },
};

/** Screen points of an arc of a circle on the floor. */
function arc(
  x: number,
  y: number,
  radius: number,
  from: number,
  to: number,
): Phaser.Math.Vector2[] {
  return Array.from({ length: 25 }, (_, i) => {
    const angle = from + ((to - from) * i) / 24;
    const p = toScreen(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    return new Phaser.Math.Vector2(p.x, p.y);
  });
}

interface Attack {
  x: number;
  y: number;
  facing: number;
  /** The tick the windup was first seen. */
  from: number;
}

interface Memory {
  health: number;
  flashUntil: number;
  attack: Attack | undefined;
}

export class EnemyRenderer {
  private readonly warnings: Phaser.GameObjects.Graphics;
  private readonly pool: Phaser.GameObjects.Graphics[] = [];
  /** What is remembered between frames, by enemy id. */
  private seen = new Map<number, Memory>();
  private shots = new Map<number, ShotView>();
  private bursts: Array<{ x: number; y: number; until: number }> = [];

  constructor(private readonly scene: Phaser.Scene) {
    // Above the hero arcs, under every character.
    this.warnings = scene.add.graphics().setDepth(0.5);
  }

  /**
   * Draws warnings and returns the enemies as drawables, to be depth sorted with the heroes:
   * `key` grows towards the viewer. `tick` stands still while the game is paused, so the
   * warnings do too.
   */
  draw(
    enemies: EnemyView[],
    shots: ShotView[],
    tick: number,
  ): Array<{ key: number; paint(depth: number): void }> {
    const now = this.scene.time.now;
    this.warnings.clear();
    for (const g of this.pool) g.clear();
    this.drawShots(shots, now);

    const present = new Set<number>();
    const drawables = enemies.map((enemy, i) => {
      present.add(enemy.id);
      const memory: Memory = this.seen.get(enemy.id) ?? {
        health: enemy.health,
        flashUntil: 0,
        attack: undefined,
      };
      this.seen.set(enemy.id, memory);
      if (enemy.health < memory.health) memory.flashUntil = now + FLASH_MS;
      memory.health = enemy.health;
      // The warning stays where the attack was aimed, also while a charge runs along it.
      if (enemy.state === EnemyState.Windup) {
        memory.attack ??= { x: enemy.x, y: enemy.y, facing: enemy.facing, from: tick };
      } else if (enemy.state !== EnemyState.Charge) memory.attack = undefined;
      if (memory.attack) this.telegraph(enemy.type, memory.attack, tick - memory.attack.from);
      return {
        key: enemy.x + enemy.y,
        paint: (depth: number) => this.body(i, enemy, depth, memory.flashUntil > now),
      };
    });
    for (const id of this.seen.keys()) if (!present.has(id)) this.seen.delete(id);
    return drawables;
  }

  /** The circles where spores will land, and a short flash where one just burst. */
  private drawShots(shots: ShotView[], now: number): void {
    const present = new Set(shots.map((shot) => shot.id));
    for (const [id, shot] of this.shots) {
      if (!present.has(id)) this.bursts.push({ x: shot.x, y: shot.y, until: now + BURST_MS });
    }
    this.shots = new Map(shots.map((shot) => [shot.id, { ...shot }]));
    this.bursts = this.bursts.filter((burst) => burst.until > now);
    for (const burst of this.bursts) {
      this.warnings.fillStyle(0xffffff, 0.6);
      this.warnings.fillPoints(arc(burst.x, burst.y, SHOT_RADIUS, 0, Math.PI * 2), true);
    }
    for (const shot of shots) {
      const done = Phaser.Math.Clamp(1 - shot.fuse / SHOT_FUSE, 0, 1);
      this.warn(
        arc(shot.x, shot.y, SHOT_RADIUS, 0, Math.PI * 2),
        arc(shot.x, shot.y, SHOT_RADIUS * done, 0, Math.PI * 2),
      );
    }
  }

  private warn(outline: Phaser.Math.Vector2[], fill: Phaser.Math.Vector2[]): void {
    this.warnings.lineStyle(3, WARNING, 1);
    this.warnings.strokePoints(outline, true, true);
    this.warnings.fillStyle(WARNING, 0.15);
    this.warnings.fillPoints(outline, true);
    this.warnings.fillStyle(WARNING, 0.35);
    this.warnings.fillPoints(fill, true);
  }

  /** The wedge of a swipe or the lane of a charge, filling up as the attack nears. */
  private telegraph(type: number, attack: Attack, ticks: number): void {
    const { x, y, facing } = attack;
    if (type === EnemyType.Mudling) {
      const done = Phaser.Math.Clamp(ticks / ENEMY_KINDS[1].windup, 0, 1);
      const wedge = (radius: number): Phaser.Math.Vector2[] => [
        ...arc(x, y, radius, facing - Math.PI / 3, facing + Math.PI / 3),
        ...arc(x, y, 0, 0, 0).slice(0, 1),
      ];
      this.warn(wedge(44), wedge(44 * done));
    } else if (type === EnemyType.Boulderback) {
      const done = Phaser.Math.Clamp(ticks / ENEMY_KINDS[3].windup, 0, 1);
      const [ux, uy] = [Math.cos(facing), Math.sin(facing)];
      // Everywhere a hero's centre can be hit: the swept circle of the charge.
      const side = CHARGE_HIT_DISTANCE;
      const length = CHARGE_STEP * CHARGE_TICKS + side;
      const lane = (to: number): Phaser.Math.Vector2[] =>
        [
          [-side, side],
          [to, side],
          [to, -side],
          [-side, -side],
        ].map(([along, across]) => {
          const p = toScreen(x + ux * along! - uy * across!, y + uy * along! + ux * across!);
          return new Phaser.Math.Vector2(p.x, p.y);
        });
      this.warn(lane(length), lane(length * done));
    }
  }

  private body(index: number, enemy: EnemyView, depth: number, flash: boolean): void {
    const g = (this.pool[index] ??= this.scene.add.graphics());
    const look = LOOKS[enemy.type];
    const radius =
      enemy.type === EnemyType.Boulderback ? ENEMY_KINDS[3].radius : ENEMY_KINDS[1].radius;
    if (!look) return;
    const feet = toScreen(enemy.x, enemy.y);
    const faded = enemy.state === EnemyState.Spawning || enemy.state === EnemyState.Dying;
    const scale = enemy.state === EnemyState.Dying ? 0.6 : 1;
    const width = radius * 2.6 * scale;
    const height = look.height * scale;
    g.setDepth(depth).setAlpha(faded ? 0.45 : 1);
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(feet.x, feet.y, width, width / 2);
    g.fillStyle(flash ? 0xffffff : look.color, 1);
    g.fillEllipse(feet.x, feet.y - height / 2, width, height);
    // Eyes on the side it faces, so the direction of a charge reads.
    const nose = toScreen(
      enemy.x + Math.cos(enemy.facing) * radius * 0.6,
      enemy.y + Math.sin(enemy.facing) * radius * 0.6,
    );
    g.fillStyle(0x111118, 1);
    g.fillCircle(nose.x - 3, nose.y - height * 0.65, 2);
    g.fillCircle(nose.x + 3, nose.y - height * 0.65, 2);
    if (enemy.type === EnemyType.Boulderback && enemy.health < 1) {
      g.fillStyle(0x000000, 0.7);
      g.fillRect(feet.x - 20, feet.y - height - 10, 40, 5);
      g.fillStyle(0xff5555, 1);
      g.fillRect(feet.x - 20, feet.y - height - 10, 40 * enemy.health, 5);
    }
  }
}
