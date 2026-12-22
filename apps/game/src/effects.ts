/**
 * Draws the ability effects: pooled images from one small texture made in code, two Graphics
 * for slashes and rings, and the spore ball of a Puffcap on its way. Everything on the floor
 * stays under the warnings (enemyView.ts), which must remain the clearest thing on screen.
 */
import Phaser from "phaser";
import { colorOf } from "./playerColors";
import { EnemyType, SHOT_FUSE } from "@couch-crawl/sim";
import { type EffectFrame, type EffectShot, EffectWatcher } from "./effectsEvents";
import {
  COLORS,
  EffectStore,
  FIEND_COLORS,
  MAX_PARTICLES,
  SPRITES,
  type Shape,
  type SpriteName,
} from "./effectsParticles";
import { toScreen } from "./view";

/** Above the hero arcs (-5) and under the warnings (-4). */
const FLOOR_EFFECT_DEPTH = -4.5;
/** Over the figures, under the health bars (50000). */
const AIR_DEPTH = 40001;
const TEXTURE = "fx";
const CELL = 32;
/** World units from the own hero beyond which nothing is made: it is off the screen. */
const OFF_SCREEN = 480;
/** How high a spore flies, and from what height, in screen pixels. */
const LOB = 90;
const MOUTH = 44;
const MAX_BALLS = 8;

interface Ball {
  x: number;
  y: number;
}

/** Camera shake, as a share of the screen. */
const JOLT: Partial<Record<string, number>> = { sweep: 0.006, backOff: 0.005, downed: 0.008 };

export class Effects {
  private readonly watcher = new EffectWatcher();
  private readonly store = new EffectStore();
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly balls: Phaser.GameObjects.Image[] = [];
  /** By shot id: where it was spat from. */
  private origins = new Map<number, Ball>();
  private last: number | undefined;
  private layout: unknown;
  private shown = 0;

  constructor(private readonly scene: Phaser.Scene) {
    makeTexture(scene);
    this.floor = scene.add.graphics().setDepth(FLOOR_EFFECT_DEPTH);
    this.air = scene.add.graphics().setDepth(AIR_DEPTH);
    const image = (sprite: SpriteName): Phaser.GameObjects.Image =>
      scene.add.image(0, 0, TEXTURE, sprite).setDepth(AIR_DEPTH).setVisible(false);
    for (let i = 0; i < MAX_PARTICLES; i++) this.images.push(image("bead"));
    for (let i = 0; i < MAX_BALLS; i++) this.balls.push(image("bead"));
  }

  /**
   * Once per drawn frame. `tick` as for the enemy renderer, `time` in milliseconds, `detail`
   * below 1 makes fewer particles for a slow machine.
   */
  frame(frame: EffectFrame, tick: number, time: number, detail = 1): void {
    const seconds = Math.min((time - (this.last ?? time)) / 1000, 0.05);
    this.last = time;
    if (frame.floor !== this.layout) {
      this.layout = frame.floor;
      this.store.clear();
      this.origins.clear();
    }
    this.store.detail = detail;
    this.store.place = frame.place ?? 0;
    this.store.update(seconds);
    const own = frame.heroes.find((h) => h.slot === frame.ownSlot);
    for (const effect of this.watcher.watch(frame, tick, time)) {
      if (own && Math.hypot(effect.x - own.x, effect.y - own.y) > OFF_SCREEN) continue;
      this.store.emit(effect, colorOf(effect.slot));
      // A short jolt for the big moves of the own hero only.
      const jolt = effect.own ? JOLT[effect.kind] : undefined;
      if (jolt) this.scene.cameras.main.shake(130, jolt / this.scene.cameras.main.zoom);
    }
    this.drawParticles();
    this.drawShapes();
    this.drawBalls(frame);
  }

  private drawParticles(): void {
    const { particles, count } = this.store;
    for (let i = 0; i < count; i++) {
      const p = particles[i]!;
      const share = p.age / p.life;
      const at = toScreen(p.x, p.y);
      this.images[i]!.setFrame(p.sprite)
        .setPosition(at.x, at.y - p.z)
        .setScale((p.from + (p.to - p.from) * share) / CELL)
        .setRotation(p.spin * p.age)
        .setTint(p.tint)
        // Solid for most of its life, like a toy, then quickly gone.
        .setAlpha(p.alpha * Math.min(1, (1 - share) * 2.5))
        .setVisible(true);
    }
    for (let i = count; i < this.shown; i++) this.images[i]!.setVisible(false);
    this.shown = count;
  }

  private drawShapes(): void {
    this.floor.clear();
    this.air.clear();
    for (const shape of this.store.shapes) {
      const g = shape.z > 0 ? this.air : this.floor;
      const done = shape.age / shape.life;
      const fade = shape.alpha * 0.6 * (1 - done * done);
      if (shape.kind === "slash") {
        // A band of one width that runs round the whole arc with the blade: from the hero's
        // right to the left, once the pull-back is over.
        const run = Phaser.Math.Clamp((done - 0.2) / 0.5, 0, 1);
        if (run === 0) continue;
        const tail = shape.angle + shape.half;
        const lead = tail - 2 * shape.half * run;
        g.fillStyle(shape.color, 0.85 * fade);
        g.fillPoints(crescent(shape, tail, lead, shape.radius, 30, false), true);
        g.fillStyle(COLORS.white, 0.9 * fade);
        g.fillPoints(crescent(shape, tail, lead, shape.radius, 11, false), true);
      } else if (shape.kind === "claw") {
        // Three nicks, one behind the other.
        const from = shape.angle - shape.half;
        const to = from + 2 * shape.half * Math.min(done * 2, 1);
        g.fillStyle(shape.color, fade);
        for (const radius of [shape.radius, shape.radius - 9, shape.radius - 18]) {
          g.fillPoints(crescent(shape, from, to, radius, 4), true);
        }
      } else {
        const radius = shape.radius * (0.25 + 0.75 * Math.sqrt(done));
        const points = circle(shape, radius, shape.angle - shape.half, shape.angle + shape.half);
        g.lineStyle(shape.kind === "wave" ? 16 : 9, shape.color, fade);
        g.strokePoints(points, shape.half >= Math.PI);
      }
    }
  }

  /** The spore on its way: from the Puffcap that spat it down to the circle it bursts in. */
  private drawBalls(frame: EffectFrame): void {
    const present = new Set<number>();
    let used = 0;
    for (const shot of frame.shots) {
      present.add(shot.id);
      let origin = this.origins.get(shot.id);
      if (!origin) this.origins.set(shot.id, (origin = spitter(frame, shot)));
      const ball = this.balls[used];
      if (!ball) continue;
      used++;
      const t = Phaser.Math.Clamp(1 - shot.fuse / SHOT_FUSE, 0, 1);
      const from = toScreen(origin.x, origin.y);
      const to = toScreen(shot.x, shot.y);
      const height = MOUTH * (1 - t) + LOB * Math.sin(Math.PI * t);
      ball
        .setPosition(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - height)
        .setScale(0.55)
        .setRotation(t * 6)
        .setTint(FIEND_COLORS[frame.place ?? 0]!.spore)
        .setVisible(true);
    }
    for (let i = used; i < MAX_BALLS; i++) this.balls[i]!.setVisible(false);
    for (const id of this.origins.keys()) if (!present.has(id)) this.origins.delete(id);
  }

  destroy(): void {
    for (const thing of [...this.images, ...this.balls, this.floor, this.air]) thing.destroy();
  }
}

/** The nearest Puffcap to the landing spot, or straight above it if none is in sight. */
function spitter(frame: EffectFrame, shot: EffectShot): Ball {
  let best: Ball = { x: shot.x, y: shot.y };
  let nearest = 320;
  for (const enemy of frame.enemies) {
    if (enemy.type !== EnemyType.Puffcap) continue;
    const distance = Math.hypot(enemy.x - shot.x, enemy.y - shot.y);
    if (distance >= nearest) continue;
    nearest = distance;
    best = { x: enemy.x, y: enemy.y };
  }
  return best;
}

function circle(shape: Shape, radius: number, from: number, to: number): Phaser.Math.Vector2[] {
  return Array.from({ length: 25 }, (_, i) => {
    const angle = from + ((to - from) * i) / 24;
    const at = toScreen(shape.x + Math.cos(angle) * radius, shape.y + Math.sin(angle) * radius);
    return new Phaser.Math.Vector2(at.x, at.y - shape.z);
  });
}

/** An arc of a band `width` wide at its end `to`; tapered, it runs to a point at `from`. */
function crescent(
  shape: Shape,
  from: number,
  to: number,
  radius: number,
  width: number,
  tapered = true,
): Phaser.Math.Vector2[] {
  const point = (i: number, inner: boolean): Phaser.Math.Vector2 => {
    const share = i / 24;
    const angle = from + (to - from) * share;
    const r = inner ? radius - width * (tapered ? share : 1) : radius;
    const at = toScreen(shape.x + Math.cos(angle) * r, shape.y + Math.sin(angle) * r);
    return new Phaser.Math.Vector2(at.x, at.y - shape.z);
  };
  const outer = Array.from({ length: 25 }, (_, i) => point(i, false));
  const inner = Array.from({ length: 25 }, (_, i) => point(24 - i, true));
  return [...outer, ...inner];
}

/**
 * Six little toy pieces in one texture, so they batch: white with a shaded underside and a
 * highlight, to be tinted.
 */
function makeTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEXTURE)) return;
  const texture = scene.textures.createCanvas(TEXTURE, CELL * SPRITES.length, CELL);
  if (!texture) return;
  const c = texture.context;
  const polygon = (points: ReadonlyArray<readonly [number, number]>): void => {
    c.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
    c.closePath();
  };
  const paths: Record<SpriteName, () => void> = {
    puff: () => {
      c.beginPath();
      for (const [x, y, r] of [
        [12, 18, 9],
        [21, 17, 9],
        [16, 11, 8],
      ] as const) {
        c.moveTo(x + r, y);
        c.arc(x, y, r, 0, Math.PI * 2);
      }
    },
    bead: () => {
      c.beginPath();
      c.arc(16, 16, 14, 0, Math.PI * 2);
    },
    chip: () =>
      polygon([
        [6, 9],
        [22, 4],
        [28, 21],
        [11, 27],
      ]),
    shard: () =>
      polygon([
        [16, 1],
        [25, 14],
        [16, 31],
        [7, 14],
      ]),
    plus: () =>
      polygon([
        [11, 3],
        [21, 3],
        [21, 11],
        [29, 11],
        [29, 21],
        [21, 21],
        [21, 29],
        [11, 29],
        [11, 21],
        [3, 21],
        [3, 11],
        [11, 11],
      ]),
    star: () =>
      polygon([
        [16, 1],
        [20, 12],
        [31, 16],
        [20, 20],
        [16, 31],
        [12, 20],
        [1, 16],
        [12, 12],
      ]),
  };
  SPRITES.forEach((name, i) => {
    c.save();
    c.translate(i * CELL, 0);
    const fill = c.createLinearGradient(0, 4, 0, 30);
    fill.addColorStop(0, "#ffffff");
    fill.addColorStop(1, "#b4b4bc");
    c.fillStyle = fill;
    paths[name]();
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.9)";
    c.beginPath();
    c.arc(13, 11, 3, 0, Math.PI * 2);
    c.fill();
    c.restore();
    texture.add(name, 0, i * CELL, 0, CELL, CELL);
  });
  texture.refresh();
}
