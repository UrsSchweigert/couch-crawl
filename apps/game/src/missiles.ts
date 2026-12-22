/**
 * The heroes' arrows and light on their way, and what they lay on the floor: the healing circle
 * and the snare's net. Bright shapes that need no light of the room to be seen.
 */
import Phaser from "phaser";
import { Missile } from "@couch-crawl/sim";
import { fit, sprite } from "./art";
import { toScreen } from "./view";

export interface MissileView {
  id: number;
  /** A `Missile`, but never a spore: those are shots. */
  kind: number;
  x: number;
  y: number;
  /** World direction of flight. */
  angle: number;
  /** What it covers on the floor. */
  radius: number;
  /** Circles and nets: 1 to 0, the share of their time left. */
  left: number;
}

/** Under the warnings (enemyView.ts), over the floor. */
const FLOOR_DEPTH = -4.7;
const AIR_DEPTH = 40000;
/** Chest height in screen pixels. */
const HEIGHT = 46;
/** World units. */
const ARROW = 15;
/** The Cleric's lightning: world units it trails behind its head, and how often it changes shape. */
const FORK = 46;
const FLICKER_MS = 45;
const HEAL = 0x9bff3d;
/** The picture of a patch, and the world units it was painted for. */
const PATCH_PAGE = "moss";
const PATCH_RADIUS = 40;
const PATCH_GLOW = 0x707070;
/** Rope: neither the green of healing nor the red of the warnings. */
const ROPE = 0xe0c08a;

export class MissileRenderer {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  /** Added to what is under it, for what shines. */
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly patches: Phaser.GameObjects.Image[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
  ) {
    this.floor = scene.add.graphics().setDepth(FLOOR_DEPTH);
    this.air = scene.add.graphics().setDepth(AIR_DEPTH);
    this.glow = scene.add
      .graphics()
      .setDepth(AIR_DEPTH + 0.1)
      .setBlendMode(Phaser.BlendModes.ADD);
  }

  draw(missiles: readonly MissileView[], time: number): void {
    this.floor.clear();
    this.air.clear();
    this.glow.clear();
    for (const image of this.patches) image.setVisible(false);
    let patches = 0;
    for (const missile of missiles) {
      if (missile.kind === Missile.Arrow) this.arrow(missile);
      else if (missile.kind === Missile.Light) this.lightning(missile, time);
      else if (missile.kind === Missile.Circle) this.circle(missile, time);
      else if (missile.kind === Missile.Net) this.net(missile);
      else if (missile.kind === Missile.Patch) this.patch(missile, time, patches++);
    }
  }

  /** Where a point `back` world units behind the missile is on the screen. */
  private behind({ x, y, angle }: MissileView, back: number, side = 0): Phaser.Math.Vector2 {
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    const at = toScreen(x - dx * back - dy * side, y - dy * back + dx * side);
    return new Phaser.Math.Vector2(at.x, at.y - HEIGHT);
  }

  private arrow(m: MissileView): void {
    const [tip, tail] = [this.behind(m, 0), this.behind(m, ARROW)];
    const trail = this.behind(m, ARROW * 2.2);
    this.air.lineStyle(1.5, 0xffffff, 0.25);
    this.air.lineBetween(tail.x, tail.y, trail.x, trail.y);
    this.air.lineStyle(3.5, 0x14121c, 1);
    this.air.lineBetween(tip.x, tip.y, tail.x, tail.y);
    this.air.lineStyle(1.5, 0xf0dcae, 1);
    this.air.lineBetween(tip.x, tip.y, tail.x, tail.y);
    this.air.fillStyle(0xeef2ff, 1);
    this.air.fillPoints([this.behind(m, -4), this.behind(m, 2, 3), this.behind(m, 2, -3)], true);
    this.air.fillStyle(0xb070ff, 1);
    this.air.fillPoints(
      [this.behind(m, ARROW - 4), this.behind(m, ARROW + 2, 3), this.behind(m, ARROW + 2, -3)],
      true,
    );
  }

  /** A forked bolt behind a bright head, with sparks flying off; a new shape a few times a second. */
  private lightning(m: MissileView, time: number): void {
    const step = Math.floor(time / FLICKER_MS);
    // Between -1 and 1, the same for one shot until the next change of shape.
    const jitter = (n: number): number => {
      const value = Math.sin(m.id * 127.1 + step * 311.7 + n * 74.7) * 43758.5453;
      return (value - Math.floor(value)) * 2 - 1;
    };
    const path = [this.behind(m, 0)];
    for (let i = 1; i <= 5; i++) path.push(this.behind(m, (FORK * i) / 5, jitter(i) * 7));
    const stroke = (points: Phaser.Math.Vector2[], width: number, color: number, alpha: number) => {
      this.glow.lineStyle(width, color, alpha);
      this.glow.strokePoints(points, false);
    };
    stroke(path, 9, 0x3a6cff, 0.3);
    stroke(path, 4, 0x8fd0ff, 0.8);
    stroke(path, 1.5, 0xffffff, 1);
    // Two short branches off the main stroke.
    for (const [from, seed] of [
      [1, 10],
      [3, 20],
    ] as const) {
      const fork = [
        path[from]!,
        this.behind(m, (FORK * from) / 5 + 8, jitter(seed) * 14),
        this.behind(m, (FORK * from) / 5 + 16, jitter(seed + 1) * 18),
      ];
      stroke(fork, 2, 0x8fd0ff, 0.7);
    }
    const head = path[0]!;
    this.glow.fillStyle(0x3a6cff, 0.35);
    this.glow.fillCircle(head.x, head.y, 11 + jitter(30) * 2);
    this.glow.fillStyle(0xffffff, 1);
    this.glow.fillCircle(head.x, head.y, 4);
    // Sparks: each leaves the head, drifts back and out, and dies.
    for (let i = 0; i < 9; i++) {
      const age = (time / 190 + i / 9 + m.id * 0.37) % 1;
      const side = Math.sin(i * 12.9 + m.id) * 18 * age;
      const at = this.behind(m, age * FORK * 1.1, side);
      this.glow.fillStyle(i % 3 ? 0x8fd0ff : 0xffffff, 1 - age);
      this.glow.fillCircle(at.x, at.y + age * age * 14, 2.2 * (1 - age) + 0.6);
    }
  }

  private circle(m: MissileView, time: number): void {
    // Fades in its last fifth, so that nobody relies on it any longer.
    const alpha = Math.min(m.left * 5, 1);
    const { radius } = m;
    this.floor.fillStyle(HEAL, 0.14 * alpha);
    this.floor.fillPoints(ring(m, radius), true);
    this.floor.lineStyle(4, HEAL, 0.85 * alpha);
    this.floor.strokePoints(ring(m, radius), true, true);
    const wave = (time / 1200) % 1;
    this.floor.lineStyle(3, HEAL, 0.5 * alpha * (1 - wave));
    this.floor.strokePoints(ring(m, radius * wave), true, true);
    // A cross in the middle, for whoever does not see the green.
    const [long, wide] = [22, 7];
    this.floor.fillStyle(0xffffff, 0.7 * alpha);
    for (const [w, h] of [
      [long, wide],
      [wide, long],
    ] as const) {
      const corners = [
        [-w, -h],
        [w, -h],
        [w, h],
        [-w, h],
      ].map(([x, y]) => point(m.x + x!, m.y + y!));
      this.floor.fillPoints(corners, true);
    }
  }

  /** Brown and bubbling: walking is slow there. */
  private patch(m: MissileView, time: number, index: number): void {
    const alpha = Math.min(m.left * 5, 1);
    const painted = this.scene.textures.exists(PATCH_PAGE);
    if (painted) {
      const image = (this.patches[index] ??= sprite(this.scene, "shade").setTint2(PATCH_GLOW));
      const at = toScreen(m.x, m.y);
      fit(image.setTexture(PATCH_PAGE, "slowPatch"), m.radius / PATCH_RADIUS)
        .setPosition(at.x, at.y)
        .setDepth(FLOOR_DEPTH - 0.01)
        .setLighting(this.lit())
        .setAlpha(alpha)
        .setVisible(true);
    } else {
      this.floor.fillStyle(0x5a3d22, 0.7 * alpha);
      this.floor.fillPoints(ring(m, m.radius), true);
    }
    // Where it ends must be clear, whatever its picture looks like at the rim.
    this.floor.lineStyle(3, 0x8a6238, (painted ? 0.5 : 0.9) * alpha);
    this.floor.strokePoints(ring(m, m.radius), true, true);
    for (let i = 0; i < 5; i++) {
      const rise = (time / 900 + i / 5) % 1;
      const angle = i * 2.4 + m.id;
      const at = point(
        m.x + Math.cos(angle) * m.radius * 0.6,
        m.y + Math.sin(angle) * m.radius * 0.6,
      );
      this.floor.lineStyle(2, 0xb08a58, (1 - rise) * alpha);
      this.floor.strokeCircle(at.x, at.y, 2 + 7 * rise);
    }
  }

  private net(m: MissileView): void {
    const alpha = Math.min(m.left * 5, 1);
    const { radius } = m;
    this.floor.fillStyle(ROPE, 0.08 * alpha);
    this.floor.fillPoints(ring(m, radius), true);
    this.floor.lineStyle(3, ROPE, 0.9 * alpha);
    this.floor.strokePoints(ring(m, radius), true, true);
    this.floor.lineStyle(2, ROPE, 0.65 * alpha);
    for (let offset = 20 - radius; offset < radius; offset += 20) {
      const half = Math.sqrt(radius * radius - offset * offset);
      for (const [a, b] of [
        [point(m.x + offset, m.y - half), point(m.x + offset, m.y + half)],
        [point(m.x - half, m.y + offset), point(m.x + half, m.y + offset)],
      ] as const) {
        this.floor.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
  }
}

function point(x: number, y: number): Phaser.Math.Vector2 {
  const at = toScreen(x, y);
  return new Phaser.Math.Vector2(at.x, at.y);
}

function ring({ x, y }: { x: number; y: number }, radius: number): Phaser.Math.Vector2[] {
  return Array.from({ length: 32 }, (_, i) => {
    const angle = (i / 32) * Math.PI * 2;
    return point(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  });
}
