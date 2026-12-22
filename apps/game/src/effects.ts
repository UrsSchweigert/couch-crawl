/**
 * Draws the ability effects: pooled images from one small texture made in code, two Graphics
 * for marks, slashes and rings, and what fiends and bosses throw on its way. Everything on the floor
 * stays under the warnings (enemyView.ts), which must remain the clearest thing on screen.
 */
import Phaser from "phaser";
import { colorOf } from "./playerColors";
import { EnemyType, HAMMER_FUSE, HAMMER_RADIUS, SHOT_FUSE } from "@couch-crawl/sim";
import { BOSS_COLORS } from "./effectsColors";
import { type EffectFrame, EffectWatcher, SLAM_RADIUS, TRAIL_MS, spitter } from "./effectsEvents";
import { joltOf } from "./effectsLooks";
import {
  COLORS,
  EffectStore,
  FIEND_COLORS,
  type Mark,
  type Particle,
  SHINING,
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
/** Seconds a crack in the floor glows. */
const HOT = 0.7;

type Drawn = Phaser.GameObjects.Image;

interface Ball {
  x: number;
  y: number;
}

export class Effects {
  private readonly watcher = new EffectWatcher();
  private readonly store = new EffectStore();
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  /** Made as they are needed. Those that shine are apart, so that each kind is one batch. */
  private readonly images = { solid: [] as Drawn[], shining: [] as Drawn[] };
  private readonly balls: Phaser.GameObjects.Image[] = [];
  /** By shot id: where it was spat from. */
  private origins = new Map<number, Ball>();
  private last: number | undefined;
  private layout: unknown;
  private readonly shown = { solid: 0, shining: 0 };
  private trailAt = 0;

  constructor(private readonly scene: Phaser.Scene) {
    makeTexture(scene);
    this.floor = scene.add.graphics().setDepth(FLOOR_EFFECT_DEPTH);
    this.air = scene.add.graphics().setDepth(AIR_DEPTH);
    for (let i = 0; i < MAX_BALLS; i++) this.balls.push(this.image("solid"));
  }

  private image(kind: keyof Effects["images"]): Drawn {
    const image = this.scene.add.image(0, 0, TEXTURE, "bead").setDepth(AIR_DEPTH);
    if (kind === "shining") {
      image.setDepth(AIR_DEPTH + 0.1).setBlendMode(Phaser.BlendModes.ADD);
    }
    return image.setVisible(false);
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
    let jolt = 0;
    for (const effect of this.watcher.watch(frame, tick, time)) {
      if (own && Math.hypot(effect.x - own.x, effect.y - own.y) > OFF_SCREEN) continue;
      this.store.emit(effect, colorOf(effect.slot));
      jolt = Math.max(jolt, joltOf(effect));
    }
    const camera = this.scene.cameras.main;
    if (jolt > 0) camera.shake(jolt > 0.006 ? 220 : 130, jolt / camera.zoom);
    this.drawBalls(frame, time);
    this.drawParticles();
    this.floor.clear();
    this.air.clear();
    for (const mark of this.store.marks) this.drawMark(mark);
    this.drawShapes();
  }

  private drawParticles(): void {
    const { particles, count } = this.store;
    const used = { solid: 0, shining: 0 };
    for (let i = 0; i < count; i++) {
      const p = particles[i]!;
      if (p.age < 0) continue;
      const kind = SHINING.has(p.sprite) ? "shining" : "solid";
      const image = (this.images[kind][used[kind]++] ??= this.image(kind));
      const share = p.age / p.life;
      const at = toScreen(p.x, p.y);
      image
        .setFrame(p.sprite)
        .setPosition(at.x, at.y - p.z)
        .setScale((p.from + (p.to - p.from) * share) / CELL)
        .setRotation(p.sprite === "streak" ? heading(p) : p.spin * p.age)
        .setTint(p.tint)
        // Solid for most of its life, like a toy, then quickly gone.
        .setAlpha(p.alpha * Math.min(1, (1 - share) * 2.5))
        .setVisible(true);
    }
    for (const kind of ["solid", "shining"] as const) {
      for (let i = used[kind]; i < this.shown[kind]; i++) this.images[kind][i]!.setVisible(false);
      this.shown[kind] = used[kind];
    }
  }

  /** Cracks, burnt spots and stains: there at once, gone slowly. */
  private drawMark(mark: Mark): void {
    const { x, y, radius, color, seed } = mark;
    const g = this.floor;
    const alpha = mark.alpha * Math.min(1, (1 - mark.age / mark.life) * 2);
    // Between 0 and 1, always the same for one mark.
    const rough = (n: number): number => {
      const value = Math.sin(seed * 12.9 + n * 78.2) * 43758.5453;
      return value - Math.floor(value);
    };
    const point = (angle: number, far: number): Phaser.Math.Vector2 => {
      const at = toScreen(x + Math.cos(angle) * far, y + Math.sin(angle) * far);
      return new Phaser.Math.Vector2(at.x, at.y);
    };
    if (mark.kind === "cracks") {
      const arms = radius > 50 ? 11 : 7;
      for (let arm = 0; arm < arms; arm++) {
        const angle = ((arm + rough(arm)) / arms) * Math.PI * 2;
        const far = radius * (0.55 + 0.45 * rough(arm + 20));
        const path = [0.12, 0.4, 0.7, 1].map((share, i) =>
          point(angle + (rough(arm * 5 + i) - 0.5) * 0.5, far * share),
        );
        g.lineStyle(radius > 50 ? 4 : 2.5, color, alpha);
        g.strokePoints(path.slice(0, 3), false);
        g.lineStyle(1.5, color, alpha);
        g.strokePoints(path.slice(2), false);
        // They glow at first, or nobody would see them on a dark floor.
        const heat = 1 - mark.age / HOT;
        if (heat <= 0) continue;
        g.lineStyle(1.5, COLORS.spark, heat * mark.alpha);
        g.strokePoints(path, false);
      }
      return;
    }
    const blob = (size: number): Phaser.Math.Vector2[] =>
      Array.from({ length: 18 }, (_, i) =>
        point((i / 18) * Math.PI * 2, radius * size * (0.75 + 0.25 * rough(i))),
      );
    g.fillStyle(color, alpha * 0.5);
    g.fillPoints(blob(1), true);
    g.fillPoints(blob(0.6), true);
  }

  private drawShapes(): void {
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
          g.fillPoints(crescent(shape, from, to, radius, 7), true);
        }
      } else {
        const radius = shape.radius * (0.25 + 0.75 * Math.sqrt(done));
        const points = circle(shape, radius, shape.angle - shape.half, shape.angle + shape.half);
        g.lineStyle(shape.kind === "wave" ? 16 : 9, shape.color, fade);
        g.strokePoints(points, shape.half >= Math.PI);
      }
    }
  }

  /**
   * What is on its way to where it bursts, with a trail: a spore from the Puffcap that spat it, a
   * boss's lob, the King's hammer from high above. A slam has nothing that flies.
   */
  private drawBalls(frame: EffectFrame, time: number): void {
    const present = new Set<number>();
    const trail = time - this.trailAt >= TRAIL_MS;
    if (trail) this.trailAt = time;
    const boss = frame.enemies.find((e) => e.boss)?.boss;
    const tint = BOSS_COLORS[boss ?? 0]?.bits ?? FIEND_COLORS[frame.place ?? 0]!.spore;
    let used = 0;
    for (const shot of frame.shots) {
      present.add(shot.id);
      let origin = this.origins.get(shot.id);
      if (!origin) this.origins.set(shot.id, (origin = spitter(frame, shot)));
      if ((shot.radius ?? 0) >= SLAM_RADIUS) continue;
      const ball = this.balls[used];
      if (!ball) continue;
      used++;
      const hammer = boss === EnemyType.King && shot.radius === HAMMER_RADIUS;
      const t = Phaser.Math.Clamp(1 - shot.fuse / (hammer ? HAMMER_FUSE : SHOT_FUSE), 0, 1);
      const x = origin.x + (shot.x - origin.x) * t;
      const y = origin.y + (shot.y - origin.y) * t;
      const lob = LOB * (hammer ? 2.5 : 1) * Math.sin(Math.PI * t);
      const z = MOUTH * (1 - t) + lob;
      const at = toScreen(x, y);
      ball
        .setFrame(hammer ? "chip" : boss === EnemyType.Hog ? "shard" : "bead")
        .setPosition(at.x, at.y - z)
        .setScale(hammer ? 2 : boss ? 0.8 : 0.55)
        .setRotation(t * (hammer ? 14 : 6))
        .setTint(tint)
        .setVisible(true);
      if (trail) this.store.trail(x, y, z, tint, hammer ? 26 : 14);
    }
    for (let i = used; i < MAX_BALLS; i++) this.balls[i]!.setVisible(false);
    for (const id of this.origins.keys()) if (!present.has(id)) this.origins.delete(id);
  }

  destroy(): void {
    const { solid, shining } = this.images;
    for (const thing of [...solid, ...shining, ...this.balls, this.floor, this.air])
      thing.destroy();
  }
}

/** The way a particle moves on the screen. */
function heading(p: Particle): number {
  const way = toScreen(p.vx, p.vy);
  return Math.atan2(way.y - p.vz, way.x);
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
 * Little toy pieces, a soft light and a spark in one texture, so they batch: white with a shaded underside and a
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
    glow: () => c.beginPath(),
    streak: () => {
      c.beginPath();
      c.ellipse(16, 16, 15.5, 1.5, 0, 0, Math.PI * 2);
    },
  };
  SPRITES.forEach((name, i) => {
    c.save();
    c.translate(i * CELL, 0);
    if (name === "glow") {
      const light = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      light.addColorStop(0, "rgba(255,255,255,1)");
      light.addColorStop(0.25, "rgba(255,255,255,0.6)");
      light.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = light;
      c.fillRect(0, 0, CELL, CELL);
      c.restore();
      texture.add(name, 0, i * CELL, 0, CELL, CELL);
      return;
    }
    const fill = c.createLinearGradient(0, 4, 0, 30);
    fill.addColorStop(0, "#ffffff");
    fill.addColorStop(1, "#b4b4bc");
    c.fillStyle = fill;
    paths[name]();
    c.fill();
    if (name !== "streak") {
      c.fillStyle = "rgba(255,255,255,0.9)";
      c.beginPath();
      c.arc(13, 11, 3, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    texture.add(name, 0, i * CELL, 0, CELL, CELL);
  });
  texture.refresh();
}
