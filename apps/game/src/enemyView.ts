/**
 * Drawing of enemies, their spore shots and the orange warnings that show where
 * an attack will land (docs/specs/enemies.md, "Readability").
 */
import Phaser from "phaser";
import {
  CHARGE_STEP,
  ENEMY_KINDS,
  EnemyState,
  EnemyType,
  Marked,
  SHOT_FUSE,
  SHOT_RADIUS,
  chargeOf,
  isBoss,
  warningTicks,
} from "@couch-crawl/sim";
import {
  type EnemyMemory,
  type Figure,
  type Pose,
  enemyPose,
  facing,
  fiend,
  frameName,
  newEnemy,
  voiceOf,
} from "./anim";
import { BOSS_LOOKS, bossPose } from "./bossArt";
import { ATLAS, FIEND_GLOW, fit, pageWith } from "./art";
import { COLORS } from "./effectsColors";
import { halfMoon } from "./missiles";
import { figurePages } from "./pages";
import { FONT } from "./fonts";
import type { BellSight } from "./plight";
import { BURR, SWIRL, type Shape } from "./plightIcons";
import { BURRS, BURR_SIZE, type PlightView } from "./plightView";
import type { Scenery } from "./scenery";
import { Smalls } from "./smalls";
import { isCalm } from "./calm";
import { toScreen } from "./view";
import { FLASH_TINT, flashAfterHit } from "./hitFlash";

/** An enemy as the renderer needs it, from the local world or from the server. */
export interface EnemyView {
  id: number;
  type: number;
  /** Leads its pack: bigger, tougher, and with a light of its own. */
  elite: boolean;
  /** Which of the floor's elites (`Enemy.nth` in packages/sim). */
  nth: number;
  /** Written above it: an elite near the own hero. */
  name?: string | undefined;
  /** The `Ailment` an elite has on it for the heroes. */
  carries?: number;
  x: number;
  y: number;
  facing: number;
  /** 0 to 1 of its maximum. */
  health: number;
  state: number;
  /** A burning arrow has set it on fire. */
  burning: boolean;
  /** A Battlemage's mark is on it: all damage to it is higher. */
  marked: boolean;
}

export interface ShotView {
  id: number;
  x: number;
  y: number;
  fuse: number;
  radius?: number;
  /** What it is, if no plain spore: `Marked` in packages/sim. */
  kind?: number;
  /** The Supper bell: over whom. */
  slot?: number;
}

/** Red, and no player's colour, so a warning is never mistaken for somebody's attack. */
const WARNING = 0xff1f4b;
/** Around it where a place asks for it: on snow the red alone looks pink, on grass brown. */
const WARNING_EDGE = 0x3a0614;
/** The Supper bell's ring: to gather in, so not red. */
const GATHER = 0xffd24a;
const BURST_MS = 200;
/** A shove (Back Off) moves an enemy at once; the figure slides there over this long. */
const SLIDE_MS = 320;
/** Further in one frame than anything walks is a shove; further still is another enemy. */
const SHOVE_FROM = 18;
const SHOVE_TO = 140;
/** Screen pixels a shoved figure hops. */
const HOP = 22;
/** An elite is drawn this much bigger; what it can hit and be hit by stays the same. */
const ELITE_SIZE = 1.25;
/** Pale and cold like its light, so it is not taken for the name of a player. */
const NAME_COLOR = "#a9d4ff";
/** The name's lower edge above the figure, in screen pixels: over the health bar. */
const NAME_UP = 20;
/** The sign of a marked one: its size, and how high it is over a boss's feet. */
const MOON = 13;
const BOSS_MOON = 200;
/** Size of the shadow, and the height of the figure for its health bar. */
const LOOKS: Record<Figure, { shadow: number; height: number }> = {
  warrior: { shadow: 0.6, height: 90 },
  cleric: { shadow: 0.6, height: 90 },
  ranger: { shadow: 0.6, height: 90 },
  battlemage: { shadow: 0.6, height: 90 },
  rogue: { shadow: 0.6, height: 90 },
  mudling: { shadow: 0.6, height: 40 },
  puffcap: { shadow: 0.55, height: 70 },
  boulderback: { shadow: 0.95, height: 84 },
  bramblet: { shadow: 0.6, height: 46 },
  bogbelly: { shadow: 0.7, height: 54 },
  stumphorn: { shadow: 0.95, height: 104 },
  frostling: { shadow: 0.6, height: 50 },
  rimespitter: { shadow: 0.55, height: 72 },
  snowroller: { shadow: 0.95, height: 92 },
  hotbramblet: { shadow: 0.6, height: 46 },
  hotbogbelly: { shadow: 0.7, height: 54 },
  hotfrostling: { shadow: 0.6, height: 50 },
  hotrimespitter: { shadow: 0.55, height: 72 },
  hotsnowroller: { shadow: 0.95, height: 92 },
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
  pose: EnemyMemory;
  x: number;
  y: number;
  /** How far behind its place a shoved figure still is, and since when. */
  slide: { x: number; y: number; from: number } | undefined;
}

/** Where a shoved figure is drawn, relative to where the enemy already stands. */
function slideLeft(
  slide: { x: number; y: number; from: number } | undefined,
  now: number,
): { x: number; y: number; hop: number; tilt: number } {
  const t = slide ? (now - slide.from) / SLIDE_MS : 1;
  if (!slide || t >= 1) return { x: 0, y: 0, hop: 0, tilt: 0 };
  // Fast off the mark, slowing as it lands.
  const rest = (1 - t) ** 2;
  const air = Math.sin(Math.PI * t);
  return {
    x: slide.x * rest,
    y: slide.y * rest,
    hop: HOP * air,
    tilt: (slide.x > slide.y ? -0.3 : 0.3) * air,
  };
}

export class EnemyRenderer {
  private readonly warnings: Phaser.GameObjects.Graphics;
  /** Of what leaves something on a hero: shown always. */
  private readonly marked: Phaser.GameObjects.Graphics;
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly bars: Phaser.GameObjects.Graphics;
  /** Made as needed, and used again for other elites. */
  private readonly names: Phaser.GameObjects.Text[] = [];
  private named = 0;
  /** What is remembered between frames, by enemy id. */
  private seen = new Map<number, Memory>();
  private shots = new Map<number, ShotView>();
  private bursts: Array<{ x: number; y: number; radius: number; until: number; kind: number }> = [];

  /** Burrs that fly out, over the marks. */
  private readonly things: Smalls;
  private readonly thingDepth: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly scenery: Scenery,
    private readonly plights: PlightView,
    depth: number,
  ) {
    // Above the hero arcs, under every character.
    this.warnings = scene.add.graphics().setDepth(depth);
    this.marked = scene.add.graphics().setDepth(depth + 0.1);
    this.bars = scene.add.graphics().setDepth(50000);
    this.things = new Smalls(scene, () => scenery.lit);
    this.thingDepth = depth + 0.11;
  }

  /** Shows or hides the warnings on the floor, but for those of burrs, smoke and the bell. */
  setMarks(show: boolean): void {
    this.warnings.setVisible(show);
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
    bell?: BellSight,
  ): Array<{ key: number; paint(depth: number): void }> {
    const now = this.scene.time.now;
    this.warnings.clear();
    this.marked.clear();
    this.pool.forEach((image, i) => {
      image.setVisible(false);
      // The pages of a floor go with it (loadFloor).
      if (i >= enemies.length && image.texture.key !== ATLAS) image.setTexture(ATLAS);
    });
    this.bars.clear();
    for (const name of this.names) name.setVisible(false);
    this.named = 0;
    this.drawShots(shots, now, bell);
    this.things.done();

    const present = new Set<number>();
    const drawables = enemies.map((enemy, i) => {
      present.add(enemy.id);
      const memory: Memory = this.seen.get(enemy.id) ?? {
        health: enemy.health,
        flashUntil: 0,
        attack: undefined,
        pose: newEnemy(enemy.x, enemy.y),
        x: enemy.x,
        y: enemy.y,
        slide: undefined,
      };
      this.seen.set(enemy.id, memory);
      if (enemy.health < memory.health)
        memory.flashUntil = flashAfterHit(memory.flashUntil, now, isBoss(enemy.type));
      memory.health = enemy.health;
      const jump = Math.hypot(enemy.x - memory.x, enemy.y - memory.y);
      if (enemy.state !== EnemyState.Charge && jump > SHOVE_FROM && jump < SHOVE_TO) {
        // On top of what is left of a slide under way: online a shove comes in pieces.
        const left = slideLeft(memory.slide, now);
        memory.slide = {
          x: memory.x - enemy.x + left.x,
          y: memory.y - enemy.y + left.y,
          from: now,
        };
      }
      memory.x = enemy.x;
      memory.y = enemy.y;
      // The warning stays where the attack was aimed, also while a charge runs along it.
      if (enemy.state === EnemyState.Windup) {
        memory.attack ??= { x: enemy.x, y: enemy.y, facing: enemy.facing, from: tick };
      } else if (enemy.state !== EnemyState.Charge) memory.attack = undefined;
      if (memory.attack) this.telegraph(enemy.type, memory.attack, tick - memory.attack.from);
      const look = toScreen(Math.cos(enemy.facing), Math.sin(enemy.facing));
      const direction = facing(look.x, look.y);
      const pose = enemyPose(memory.pose, enemy, direction, tick, now);
      if (isBoss(enemy.type)) {
        const { since, walked } = memory.pose;
        const own = bossPose(enemy.type, enemy.state, tick - since, walked, direction, now);
        const place = slideLeft(undefined, now);
        return {
          key: enemy.x + enemy.y,
          paint: (depth: number) =>
            this.body(i, enemy, pose, depth, memory.flashUntil > now, place, own),
        };
      }
      return {
        key: enemy.x + enemy.y,
        paint: (depth: number) =>
          this.body(i, enemy, pose, depth, memory.flashUntil > now, slideLeft(memory.slide, now)),
      };
    });
    for (const id of this.seen.keys()) if (!present.has(id)) this.seen.delete(id);
    return drawables;
  }

  /** The circles where spores will land, and a short flash where one just burst. */
  private drawShots(shots: ShotView[], now: number, bell: BellSight | undefined): void {
    const present = new Set(shots.map((shot) => shot.id));
    for (const [id, shot] of this.shots) {
      if (!present.has(id))
        this.bursts.push({
          x: shot.x,
          y: shot.y,
          radius: shot.radius ?? SHOT_RADIUS,
          until: now + BURST_MS,
          kind: shot.kind ?? 0,
        });
    }
    this.shots = new Map(shots.map((shot) => [shot.id, { ...shot }]));
    this.bursts = this.bursts.filter((burst) => burst.until > now);
    for (const burst of this.bursts) {
      const g = burst.kind ? this.marked : this.warnings;
      g.fillStyle(burst.kind === Marked.Bell ? GATHER : 0xffffff, 0.35);
      g.fillPoints(arc(burst.x, burst.y, burst.radius, 0, Math.PI * 2), true);
    }
    for (const shot of shots) {
      // The larger the circle, the longer it takes.
      const radius = shot.radius ?? SHOT_RADIUS;
      const kind = shot.kind ?? 0;
      const done = Phaser.Math.Clamp(1 - shot.fuse / warningTicks(kind, radius), 0, 1);
      if (kind === Marked.Bell) {
        this.gather(shot, radius, done, bell);
        continue;
      }
      this.warn(
        arc(shot.x, shot.y, radius, 0, Math.PI * 2),
        arc(shot.x, shot.y, radius * done, 0, Math.PI * 2),
        kind ? this.marked : this.warnings,
      );
      if (kind === Marked.Burrs) this.flying(shot, radius, done);
      else if (kind === Marked.Smoke) this.smoking(shot, radius, now);
      else if (kind === Marked.Poison) this.bubbling(shot, radius, now);
      else if (kind === Marked.Swirl) this.swirling(shot, radius, now);
    }
  }

  /** The bell's ring, in as many parts as heroes are needed: full ones are taken. */
  private gather(at: ShotView, radius: number, done: number, bell: BellSight | undefined): void {
    const g = this.marked;
    const needed = Math.max(bell?.needed ?? 1, 1);
    g.fillStyle(GATHER, 0.14);
    g.fillPoints(arc(at.x, at.y, radius, 0, Math.PI * 2), true);
    g.fillStyle(GATHER, 0.2);
    g.fillPoints(arc(at.x, at.y, radius * done, 0, Math.PI * 2), true);
    const gap = needed > 1 ? 0.18 : 0;
    for (let part = 0; part < needed; part++) {
      const from = ((part + gap / 2) / needed - 0.25) * Math.PI * 2;
      const to = ((part + 1 - gap / 2) / needed - 0.25) * Math.PI * 2;
      const taken = part < (bell?.inside ?? 0);
      g.lineStyle(taken ? 14 : 9, WARNING_EDGE, 0.7);
      g.strokePoints(arc(at.x, at.y, radius, from, to), false);
      g.lineStyle(taken ? 9 : 4, GATHER, taken ? 1 : 0.7);
      g.strokePoints(arc(at.x, at.y, radius, from, to), false);
    }
  }

  /** Burrs on their way out to the edge of the ring. */
  private flying(at: ShotView, radius: number, done: number): void {
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const out = radius * (0.35 + 0.65 * done);
      const { x, y } = toScreen(at.x + Math.cos(angle) * out, at.y + Math.sin(angle) * out);
      if (this.things.ready) {
        // They come out of the shaking fiend high, and are on the floor as they hit.
        const lift = 26 * Math.sin(Math.PI * (0.25 + 0.75 * done));
        const turn = isCalm() ? i : i + done * 7;
        const look = { depth: this.thingDepth, turn, size: 9 * BURR_SIZE };
        this.things.put(`burr${i % BURRS}`, x, y - lift, look);
      } else this.shapes(BURR, x, y, 0.7);
    }
  }

  private shapes(all: readonly Shape[], x: number, y: number, size: number, turn = 0): void {
    const [cos, sin] = [Math.cos(turn) * size, Math.sin(turn) * size];
    for (const { color, points } of all) {
      this.marked.fillStyle(color, 1);
      this.marked.fillPoints(
        points.map(
          ([px, py]) => new Phaser.Math.Vector2(x + px * cos - py * sin, y + px * sin + py * cos),
        ),
        true,
      );
    }
  }

  /** Green bubbles that swell and burst all over a circle that poisons. */
  private bubbling(at: ShotView, radius: number, now: number): void {
    for (let i = 0; i < 9; i++) {
      const t = (now / 800 + i * 0.37) % 1;
      const angle = i * 2.4;
      const out = radius * 0.85 * Math.sqrt((i + 0.5) / 9);
      const { x, y } = toScreen(at.x + Math.cos(angle) * out, at.y + Math.sin(angle) * out);
      this.marked.fillStyle(0x123008, 1 - t ** 3);
      this.marked.fillCircle(x, y - t * 14, 4 + t * 8);
      this.marked.fillStyle(0x74c22c, 1 - t ** 3);
      this.marked.fillCircle(x, y - t * 14, 3 + t * 6.2);
    }
  }

  /** Swirls that turn and go round in a circle that confuses: its middle is under the hero. */
  private swirling(at: ShotView, radius: number, now: number): void {
    for (let i = 0; i < 5; i++) {
      const angle = now / 900 + (i * Math.PI * 2) / 5;
      const out = radius * 0.68;
      const { x, y } = toScreen(at.x + Math.cos(angle) * out, at.y + Math.sin(angle) * out);
      this.shapes(SWIRL, x, y, 1.1, now / 180 + i);
    }
  }

  /** Grey puffs over a circle that blows out lamps. */
  private smoking(at: ShotView, radius: number, now: number): void {
    const puffs = Math.max(6, Math.round(radius / 7));
    for (let i = 0; i < puffs; i++) {
      const t = (now / 900 + i * 0.37) % 1;
      const angle = i * 2.4;
      const out = radius * Math.sqrt((i + 0.5) / puffs);
      const { x, y } = toScreen(at.x + Math.cos(angle) * out, at.y + Math.sin(angle) * out);
      this.marked.fillStyle(0xc8c4d4, 0.5 * (1 - t));
      this.marked.fillCircle(x, y - t * 34, 5 + t * 8);
    }
  }

  private warn(
    outline: Phaser.Math.Vector2[],
    fill: Phaser.Math.Vector2[],
    g = this.warnings,
  ): void {
    const edged = this.scenery.look.warningEdge;
    if (edged) {
      g.lineStyle(9, WARNING_EDGE, 0.55);
      g.strokePoints(outline, true, true);
    }
    g.lineStyle(3, WARNING, edged ? 1 : 0.6);
    g.strokePoints(outline, true, true);
    g.fillStyle(WARNING, edged ? 0.2 : 0.08);
    g.fillPoints(outline, true);
    g.fillStyle(WARNING, edged ? 0.3 : 0.18);
    g.fillPoints(fill, true);
  }

  /** The wedge of a swipe or the lane of a charge, filling up as the attack nears. */
  private telegraph(type: number, attack: Attack, ticks: number): void {
    const { x, y, facing } = attack;
    if (voiceOf(type) === EnemyType.Mudling) {
      const done = Phaser.Math.Clamp(ticks / ENEMY_KINDS[1].windup, 0, 1);
      const wedge = (radius: number): Phaser.Math.Vector2[] => [
        ...arc(x, y, radius, facing - Math.PI / 3, facing + Math.PI / 3),
        ...arc(x, y, 0, 0, 0).slice(0, 1),
      ];
      this.warn(wedge(44), wedge(44 * done));
    } else if (voiceOf(type) === EnemyType.Boulderback || isBoss(type)) {
      const windup = isBoss(type) ? SHOT_FUSE : ENEMY_KINDS[3].windup;
      const done = Phaser.Math.Clamp(ticks / windup, 0, 1);
      const [ux, uy] = [Math.cos(facing), Math.sin(facing)];
      // Everywhere a hero's centre can be hit: the swept circle of the charge.
      const { side, ticks: runs } = chargeOf(type);
      const length = CHARGE_STEP * runs + side;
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

  /** The name of an elite, clear of its health bar. */
  private label(name: string, x: number, y: number): void {
    const label = (this.names[this.named++] ??= this.scene.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "18px",
        color: NAME_COLOR,
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(50000));
    if (label.text !== name) label.setText(name);
    label.setPosition(x, y).setVisible(true);
  }

  private body(
    index: number,
    enemy: EnemyView,
    pose: Pose,
    depth: number,
    flash: boolean,
    slide: { x: number; y: number; hop: number; tilt: number },
    bossOwn?: Pose,
  ): void {
    const { level } = this.scenery;
    const figure = fiend(enemy.type, level);
    if (!figure) return;
    const look = LOOKS[figure];
    const boss = BOSS_LOOKS[enemy.type];
    const frame =
      boss && bossOwn
        ? `${boss.figure}_${bossOwn.clip}_${bossOwn.direction}_${String(bossOwn.index).padStart(2, "0")}`
        : frameName(figure, pose);
    // Only a shadow until its pages are there.
    const page = pageWith(this.scene, figurePages(enemy.type, level), frame);
    const image = (this.pool[index] ??= this.scenery.figure("shade", FIEND_GLOW, look.shadow));
    const size = enemy.elite && !boss ? ELITE_SIZE : 1;
    this.scenery.widen(image, boss ? 1.6 : look.shadow * size);
    const feet = toScreen(enemy.x + slide.x, enemy.y + slide.y);
    const shaking = !boss && enemy.state === EnemyState.Cast;
    const time = this.scene.time.now;
    if (shaking) feet.x += Math.sin(time / 22) * 4;
    const faded = enemy.state === EnemyState.Spawning;
    // The last frames of dying fade away.
    const gone = enemy.state === EnemyState.Dying && pose.index === 3;
    fit(image.setTexture(page ?? ATLAS, page ? frame : "shade"), size)
      .setPosition(feet.x, feet.y - slide.hop)
      .setRotation(slide.tilt)
      .setDepth(depth)
      // Without WebGL there is no tint: a hit blinks instead.
      .setAlpha(faded ? 0.45 : gone ? 0.5 : flash && !this.scenery.possible ? 0.5 : 1)
      .setLighting(this.scenery.lit)
      .setTint(flash ? FLASH_TINT : 0xffffff)
      .setTintMode(flash ? Phaser.TintModes.SCREEN : Phaser.TintModes.MULTIPLY)
      .setVisible(true);
    if (enemy.marked && enemy.state !== EnemyState.Dying) {
      // The one everybody should hit: a half moon turns over it.
      const top = feet.y - (boss ? BOSS_MOON : look.height * size + 40 + (enemy.name ? 22 : 0));
      const turn = isCalm() ? -0.6 : time / 420;
      this.bars.fillStyle(COLORS.ink, 0.6);
      this.bars.fillCircle(feet.x, top, MOON + 5);
      halfMoon(this.bars, feet.x, top, MOON + 2.5, turn, COLORS.violet, 1);
      halfMoon(this.bars, feet.x, top, MOON, turn, COLORS.moon, 1);
    }
    if (enemy.carries && enemy.state !== EnemyState.Dying)
      this.plights.onElite(enemy.carries, enemy, look.height * size, depth, time, shaking);
    if (
      (enemy.elite || (!boss && voiceOf(enemy.type) === EnemyType.Boulderback)) &&
      enemy.health < 1
    ) {
      const top = feet.y - look.height * size - 16;
      this.bars.fillStyle(0x000000, 0.7);
      this.bars.fillRect(feet.x - 24, top, 48, 6);
      this.bars.fillStyle(0xff5555, 1);
      this.bars.fillRect(feet.x - 24, top, 48 * enemy.health, 6);
    }
    if (enemy.name && enemy.state !== EnemyState.Dying)
      this.label(enemy.name, feet.x, feet.y - look.height * size - NAME_UP);
  }
}
