/**
 * Draws the ability effects: pooled images from one small texture made in code
 * (effectsTexture.ts), Graphics for marks and shapes (effectsShapes.ts), and what fiends and bosses throw on its way. Everything on the floor
 * stays under the warnings (enemyView.ts), which must remain the clearest thing on screen.
 */
import { AfterImages } from "./afterImages";
import { isCalm } from "./calm";
import { SPAT_SIZE, SPAT_TURNS, Smalls, spatFrame, spatTint } from "./smalls";
import Phaser from "phaser";
import { colorOf } from "./playerColors";
import { EnemyState, EnemyType, HAMMER_RADIUS, SHOT_RADIUS, fuseOf } from "@couch-crawl/sim";
import { EFFECT_AIR_DEPTH, EFFECT_FLOOR_DEPTH } from "./depths";
import { BOSS_COLORS } from "./effectsColors";
import {
  type Effect,
  type EffectFrame,
  EffectWatcher,
  SLAM_RADIUS,
  TRAIL_MS,
  spitter,
} from "./effectsEvents";
import { blowsOnBoss } from "./effectsHits";
import { joltOf } from "./effectsLooks";
import {
  EffectStore,
  FIEND_COLORS,
  type Particle,
  SHINING,
  type SpriteName,
} from "./effectsParticles";
import { type Layers, paintMark, paintShape } from "./effectsShapes";
import { CELL, TEXTURE, makeTexture } from "./effectsTexture";
import { throwKind } from "./throwMotion";
import { ThrowView, type ThrownShot } from "./throwView";
import { toScreen } from "./view";

/** World units from the own hero beyond which nothing is made: it is off the screen. */
const OFF_SCREEN = 480;
/** How high a spore flies, and from what height, in screen pixels. */
const LOB = 90;
const MOUTH = 44;
const MAX_BALLS = 8;
/** What is spat is to be seen coming, however dark it is. */
const SPAT_LIGHT = 0xe0d8e8;
/** These point the way they fly. */
const FLYING: ReadonlySet<SpriteName> = new Set(["streak", "feather", "cloth"]);
/** These stand still. */
const UPRIGHT: ReadonlySet<SpriteName> = new Set(["beam", "glow", "mote"]);

type Drawn = Phaser.GameObjects.Image;

interface Ball {
  x: number;
  y: number;
}

export class Effects {
  private readonly watcher = new EffectWatcher();
  private readonly store = new EffectStore();
  private readonly layers: Layers;
  /** Made as they are needed. Those that shine are apart, so that each kind is one batch. */
  private readonly images = { solid: [] as Drawn[], shining: [] as Drawn[] };
  private readonly balls: Phaser.GameObjects.Image[] = [];
  /** By shot id: where it was spat from. */
  private origins = new Map<number, Ball & { boss: boolean }>();
  private readonly throws: ThrowView;
  private last: number | undefined;
  private layout: unknown;
  private readonly shown = { solid: 0, shining: 0 };
  private trailAt = 0;
  private readonly spat: Smalls;
  private readonly afterImages: AfterImages;

  constructor(
    private readonly scene: Phaser.Scene,
    lit: () => boolean,
  ) {
    this.throws = new ThrowView(scene, lit);
    this.spat = new Smalls(scene, lit, SPAT_LIGHT);
    this.afterImages = new AfterImages(scene);
    makeTexture(scene);
    const layer = (depth: number): Phaser.GameObjects.Graphics =>
      scene.add.graphics().setDepth(depth);
    this.layers = {
      floor: layer(EFFECT_FLOOR_DEPTH),
      floorLight: layer(EFFECT_FLOOR_DEPTH + 0.01).setBlendMode(Phaser.BlendModes.ADD),
      air: layer(EFFECT_AIR_DEPTH),
      airLight: layer(EFFECT_AIR_DEPTH + 0.05).setBlendMode(Phaser.BlendModes.ADD),
    };
    for (let i = 0; i < MAX_BALLS; i++) this.balls.push(this.image("solid"));
  }

  /** The King's hammer is in the room: names and health bars go over it (`labelDepth`). */
  get hammerShown(): boolean {
    return this.throws.hammer;
  }

  private image(kind: keyof Effects["images"]): Drawn {
    const image = this.scene.add.image(0, 0, TEXTURE, "bead").setDepth(EFFECT_AIR_DEPTH);
    if (kind === "shining") {
      image.setDepth(EFFECT_AIR_DEPTH + 0.1).setBlendMode(Phaser.BlendModes.ADD);
    }
    return image.setVisible(false);
  }

  /**
   * Once per drawn frame. `tick` as for the enemy renderer, `time` in milliseconds, `detail`
   * below 1 makes fewer particles for a slow machine. Gives back the blows that have just landed
   * on a boss, for its hit sound.
   */
  frame(frame: EffectFrame, tick: number, time: number, detail = 1): (Effect & { boss: number })[] {
    const seconds = Math.min((time - (this.last ?? time)) / 1000, 0.05);
    this.last = time;
    if (frame.floor !== this.layout) {
      this.layout = frame.floor;
      this.store.clear();
      this.origins.clear();
      this.throws.forget();
    }
    this.store.detail = detail;
    this.store.place = frame.place ?? 0;
    this.store.update(seconds);
    const own = frame.heroes.find((h) => h.slot === frame.ownSlot);
    let jolt = 0;
    const effects = this.watcher.watch(frame, tick, time);
    for (const effect of effects) {
      if (own && Math.hypot(effect.x - own.x, effect.y - own.y) > OFF_SCREEN) continue;
      this.store.emit(effect, colorOf(effect.slot));
      if (effect.kind === "afterImage") this.afterImages.add(effect, time);
      jolt = Math.max(jolt, joltOf(effect));
    }
    const camera = this.scene.cameras.main;
    if (jolt > 0 && !isCalm()) camera.shake(jolt > 0.006 ? 220 : 130, jolt / camera.zoom);
    this.afterImages.update(time);
    this.drawBalls(frame, own, time);
    this.drawParticles();
    for (const layer of Object.values(this.layers)) layer.clear();
    for (const mark of this.store.marks) paintMark(this.layers, mark);
    for (const shape of this.store.shapes) paintShape(this.layers, shape);
    return blowsOnBoss(effects);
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
        .setRotation(FLYING.has(p.sprite) ? heading(p) : UPRIGHT.has(p.sprite) ? 0 : p.spin * p.age)
        .setTint(p.cool === p.tint ? p.tint : blend(p.tint, p.cool, share))
        // Smoke thins out slowly; the rest holds, then is quickly gone.
        .setAlpha(p.alpha * Math.min(1, (1 - share) * (p.sprite === "puff" ? 1.3 : 2.5)))
        .setVisible(true);
    }
    for (const kind of ["solid", "shining"] as const) {
      for (let i = used[kind]; i < this.shown[kind]; i++) this.images[kind][i]!.setVisible(false);
      this.shown[kind] = used[kind];
    }
  }

  /**
   * What is on its way to where it bursts, with a trail: what a fiend spat, by the place, and what
   * bosses throw until its pictures are there (throwView.ts). A slam has nothing that flies.
   */
  private drawBalls(frame: EffectFrame, own: Ball | undefined, time: number): void {
    const present = new Set<number>();
    const trail = time - this.trailAt >= TRAIL_MS;
    if (trail) this.trailAt = time;
    const first = frame.enemies.find((e) => e.boss)?.boss;
    const { bossesHere = [] } = frame;
    let used = 0;
    const thrown: ThrownShot[] = [];
    for (const shot of frame.shots) {
      if (!this.origins.has(shot.id)) {
        const casts = frame.enemies.some((e) => e.boss && e.state === EnemyState.Cast);
        this.origins.set(shot.id, { ...spitter(frame, shot), boss: !!shot.by || casts });
      }
      const from = this.origins.get(shot.id)!;
      const radius = shot.radius ?? SHOT_RADIUS;
      const boss = shot.by ?? bossesHere[0] ?? -1;
      if (from.boss && throwKind(boss, radius)) {
        thrown.push({ id: shot.id, x: shot.x, y: shot.y, fuse: shot.fuse, radius, from, boss });
      }
    }
    const drawn = this.throws.draw(bossesHere, thrown, own, time);
    for (const shot of frame.shots) {
      present.add(shot.id);
      const origin = this.origins.get(shot.id)!;
      if ((shot.radius ?? 0) >= SLAM_RADIUS) continue;
      if (drawn.has(shot.id)) continue;
      const boss = shot.by ?? first;
      const tint = BOSS_COLORS[boss ?? 0]?.bits ?? FIEND_COLORS[frame.place ?? 0]!.spore;
      const hammer = boss === EnemyType.King && shot.radius === HAMMER_RADIUS;
      const t = Phaser.Math.Clamp(1 - shot.fuse / fuseOf(shot.radius ?? SHOT_RADIUS), 0, 1);
      const x = origin.x + (shot.x - origin.x) * t;
      const y = origin.y + (shot.y - origin.y) * t;
      const lob = LOB * (hammer ? 2.5 : 1) * Math.sin(Math.PI * t);
      const z = MOUTH * (1 - t) + lob;
      const at = toScreen(x, y);
      const width = hammer ? 26 : 14;
      if (trail) this.store.trail(x, y, z, tint, width);
      if (!origin.boss && this.spat.ready) {
        // It tumbles through its pictures, turning a little between them.
        const turns = isCalm() ? 0 : t * SPAT_TURNS;
        const step = Math.floor(turns);
        this.spat.put(spatFrame(frame.place ?? 0, step + shot.id), at.x, at.y - z, {
          depth: EFFECT_AIR_DEPTH + 0.1,
          turn: (turns - step) * 0.5 + shot.id,
          size: SPAT_SIZE,
          tint: spatTint(frame.place ?? 0),
        });
        continue;
      }
      const ball = this.balls[used];
      if (!ball) continue;
      used++;
      ball
        .setFrame(hammer ? "chip" : boss === EnemyType.Hog ? "shard" : "bead")
        .setPosition(at.x, at.y - z)
        .setScale(hammer ? 2 : boss ? 0.8 : 0.55)
        .setRotation(t * (hammer ? 14 : 6))
        .setTint(tint)
        .setVisible(true);
    }
    this.spat.done();
    for (let i = used; i < MAX_BALLS; i++) this.balls[i]!.setVisible(false);
    for (const id of this.origins.keys()) if (!present.has(id)) this.origins.delete(id);
  }

  destroy(): void {
    const { solid, shining } = this.images;
    for (const thing of [...solid, ...shining, ...this.balls, ...Object.values(this.layers)])
      thing.destroy();
  }
}

/** The way a particle moves on the screen. */
function heading(p: Particle): number {
  const way = toScreen(p.vx, p.vy);
  return Math.atan2(way.y - p.vz, way.x);
}

/** From one colour to another as `share` goes from 0 to 1. */
function blend(from: number, to: number, share: number): number {
  let color = 0;
  for (const shift of [16, 8, 0]) {
    const [a, b] = [(from >> shift) & 255, (to >> shift) & 255];
    color |= Math.round(a + (b - a) * share) << shift;
  }
  return color;
}
