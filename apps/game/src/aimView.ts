/**
 * What the thumbs of a phone are about to do, on the floor (thumbView.ts): whom the attack is for, where
 * a skill goes while it is aimed, whom a Mend is for, and the way to a healer who is down.
 */
import type Phaser from "phaser";
import type { HeroClassValue } from "@couch-crawl/protocol";
import { Action, CLASSES, VOLLEY_ARROWS, type Point } from "@couch-crawl/sim";
import { pointer } from "./practice";
import { ringWidth } from "./ringView";
import type { Aiming } from "./thumbView";
import { kindOf } from "./thumbs";
import { screenDirToWorld, toScreen } from "./view";

const GOLD = 0xf0c766;
const PALE = 0xffe9b0;
const GREEN = 0xb9f07a;
const DARK = 0x0a080b;
/** As in packages/sim, where the arrows of a Volley part by this. */
const VOLLEY_SPREAD = 0.16;
/** The way of an arrow, along its line on the screen. */
const DASH = { from: 26, long: 13, gap: 8 };
/** Points of an arc. */
const STEPS = 28;
/** The arrow to a healer who is down: a dart, pointing right. */
const DART: readonly Point[] = [
  { x: 14, y: 0 },
  { x: -10, y: -11 },
  { x: -4, y: 0 },
  { x: -10, y: 11 },
];

export interface AimScene {
  hero: Point;
  heroClass: HeroClassValue;
  aiming: Aiming | undefined;
  /** Whom the attack is for. */
  target: (Point & { radius: number }) | undefined;
  /** Those who can be healed or helped up. */
  friend: Point | undefined;
  down: readonly Point[];
}

export class AimView {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, floorDepth: number, airDepth: number) {
    this.floor = scene.add.graphics().setDepth(floorDepth);
    this.air = scene.add.graphics().setDepth(airDepth);
  }

  /** Once per drawn frame. `t` in seconds. */
  draw(scene: AimScene | undefined, t: number): void {
    this.floor.clear();
    this.air.clear();
    if (!scene) return;
    const { hero, aiming, target, friend } = scene;
    if (target) this.mark(target);
    if (aiming) this.skill(scene, aiming);
    if (aiming && friend) this.link(hero, friend);
    for (const at of scene.down) this.arrow(hero, at, t);
  }

  /** Four strokes round the feet of a fiend. */
  private mark(at: Point & { radius: number }): void {
    const { x, y } = toScreen(at.x, at.y);
    const wide = ringWidth(Math.max(at.radius, 10)) + 8;
    for (const [width, color, alpha] of [
      [6, DARK, 0.7],
      [3, GOLD, 1],
    ] as const) {
      this.floor.lineStyle(width, color, alpha);
      for (let part = 0; part < 4; part++) {
        const from = (part * Math.PI) / 2 + 0.25;
        this.path(
          Array.from({ length: 8 }, (_, i) => {
            const angle = from + (i / 7) * (Math.PI / 2 - 0.5);
            return { x: x + Math.cos(angle) * wide, y: y + (Math.sin(angle) * wide) / 2 };
          }),
        );
      }
    }
  }

  private path(points: readonly Point[]): void {
    this.floor.beginPath();
    points.forEach(({ x, y }, i) => (i === 0 ? this.floor.moveTo(x, y) : this.floor.lineTo(x, y)));
    this.floor.strokePath();
  }

  /** How far a skill gets, and which way if it is aimed. */
  private skill({ hero, heroClass }: AimScene, { skill, way }: Aiming): void {
    const { action, range, cos } = CLASSES[heroClass].skills[skill]!;
    const kind = kindOf(heroClass, skill);
    if (range === 0 || kind === "friend" || (kind === "way" && !way)) return;
    const to = way && screenDirToWorld(way.x, way.y);
    const middle = to ? Math.atan2(to.y, to.x) : 0;
    const half = kind === "round" ? Math.PI : Math.acos(cos);
    const at = (angle: number, far: number): Point =>
      toScreen(hero.x + Math.cos(angle) * far, hero.y + Math.sin(angle) * far);
    const edge = Array.from({ length: STEPS + 1 }, (_, i) =>
      at(middle - half + (2 * half * i) / STEPS, range),
    );
    const { x, y } = toScreen(hero.x, hero.y);
    const g = this.floor;
    g.fillStyle(GOLD, 0.18).lineStyle(3, GOLD, 0.95).beginPath();
    if (kind === "way") g.moveTo(x, y);
    edge.forEach((p, i) => (i === 0 && kind !== "way" ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath().fillPath().strokePath();
    if (action !== Action.Volley) return;
    for (let arrow = 0; arrow < VOLLEY_ARROWS; arrow++) {
      const angle = middle + (arrow - (VOLLEY_ARROWS - 1) / 2) * VOLLEY_SPREAD;
      this.dashes(at(angle, 0), at(angle, range), PALE);
    }
  }

  private dashes(from: Point, to: Point, color: number): void {
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const on = (far: number): Point => ({
      x: from.x + ((to.x - from.x) * far) / long,
      y: from.y + ((to.y - from.y) * far) / long,
    });
    this.floor.lineStyle(3, color, 0.95);
    for (let far = DASH.from; far < long; far += DASH.long + DASH.gap)
      this.path([on(far), on(Math.min(far + DASH.long, long))]);
  }

  /** From the healer to whom the Mend is for. */
  private link(hero: Point, friend: Point): void {
    const [from, to] = [toScreen(hero.x, hero.y), toScreen(friend.x, friend.y)];
    this.floor.fillStyle(0x8cc152, 0.32).lineStyle(4, 0xd6ff9a, 1);
    this.floor.fillEllipse(to.x, to.y, 84, 42).strokeEllipse(to.x, to.y, 84, 42);
    const [a, b] = [
      { x: from.x, y: from.y - 60 },
      { x: to.x, y: to.y - 60 },
    ];
    const over = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 55 };
    const on = (t: number): Point => ({
      x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * over.x + t ** 2 * b.x,
      y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * over.y + t ** 2 * b.y,
    });
    const parts = 13;
    this.air.lineStyle(4, GREEN, 1);
    for (let i = 0; i < parts; i++) {
      const [p, q] = [on(i / parts), on((i + 0.55) / parts)];
      this.air.lineBetween(p.x, p.y, q.x, q.y);
    }
  }

  private arrow(hero: Point, at: Point, t: number): void {
    const place = pointer(toScreen(hero.x, hero.y), toScreen(at.x, at.y));
    const swing = Math.sin(t * 5) * 4;
    const [cos, sin] = [Math.cos(place.angle), Math.sin(place.angle)];
    const points = DART.map(({ x, y }) => ({
      x: place.x + (x + swing) * cos - y * sin,
      y: place.y + (x + swing) * sin + y * cos,
    }));
    this.air.fillStyle(GOLD, 1).lineStyle(3, DARK, 1).beginPath();
    points.forEach((p, i) => (i === 0 ? this.air.moveTo(p.x, p.y) : this.air.lineTo(p.x, p.y)));
    this.air.closePath().fillPath().strokePath();
  }
}
