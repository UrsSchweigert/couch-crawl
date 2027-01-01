/**
 * The heroes' arrows and light on their way, and what they lay on the floor: the healing circle,
 * the snare's net, the rain of arrows and the moonlight. Bright shapes that need no light of the room to be seen.
 */
import { isCalm } from "./calm";
import Phaser from "phaser";
import { MISSILE_AIR_DEPTH, MISSILE_FLOOR_DEPTH } from "./depths";
import { Missile } from "@couch-crawl/sim";
import { fit, sprite } from "./art";
import { around, castWindow } from "./effectsBrush";
import { COLORS } from "./effectsColors";
import { HEALING_GLASS } from "./roseWindow";
import { Smalls } from "./smalls";
import { toScreen } from "./view";
import { weaponColors } from "./weaponColors";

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
  /** Light and arrows: the look of the weapon they come from. */
  look?: number;
}

/** Chest height in screen pixels. */
const HEIGHT = 46;
/** World units. */
const ARROW = 15;
/** The rendered one: world units, how long it is on the screen at size 1, how large, its least light. */
const SHAFT = 21;
const SHAFT_LONG = 0.6 * 113;
const SHAFT_SIZE = 1.15;
const SHAFT_LIGHT = 0xf4f0ff;
/** The Cleric's lightning: world units it trails behind its head, and how often it changes shape. */
const FORK = 46;
const FLICKER_MS = 45;
/** Of a plain staff. */
const LIGHTNING = { main: COLORS.light, deep: 0x3a6cff };
/** The share of its time that is left once a net is tight, and the hooks that hold it. */
const SNAPPED = 0.95;
const HOOKS = 10;
/** The world radius of the rendered net at size 1: 1.2 units in Blender, 40 world units each. */
export const NET_RADIUS = 1.2 * 40;
/** The rain: how many arrows are on their way down at once, from how high, in how many milliseconds. */
const FALLING = 16;
const FALLS_FROM = 260;
const FALL_MS = 330;
/** World units a falling one is long, and how far it comes from the side. */
const FALLING_LONG = 26;
const SLANT = 0.22;
/** The picture of a patch, and the world units it was painted for. */
const PATCH_PAGE = "moss";
const PATCH_RADIUS = 40;
const PATCH_GLOW = 0x707070;

export class MissileRenderer {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  /** Added to what is under it, for what shines. */
  private readonly glow: Phaser.GameObjects.Graphics;
  /** The same, on the floor. */
  private readonly cast: Phaser.GameObjects.Graphics;
  private readonly things: Smalls;
  private readonly shafts: Smalls;
  private readonly patches: Phaser.GameObjects.Image[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
  ) {
    this.things = new Smalls(scene, lit);
    this.shafts = new Smalls(scene, lit, SHAFT_LIGHT);
    this.floor = scene.add.graphics().setDepth(MISSILE_FLOOR_DEPTH);
    this.cast = scene.add
      .graphics()
      .setDepth(MISSILE_FLOOR_DEPTH + 0.01)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.air = scene.add.graphics().setDepth(MISSILE_AIR_DEPTH);
    this.glow = scene.add
      .graphics()
      .setDepth(MISSILE_AIR_DEPTH + 0.1)
      .setBlendMode(Phaser.BlendModes.ADD);
  }

  draw(missiles: readonly MissileView[], time: number): void {
    this.floor.clear();
    this.cast.clear();
    this.air.clear();
    this.glow.clear();
    for (const image of this.patches) image.setVisible(false);
    let patches = 0;
    for (const missile of missiles) {
      if (missile.kind === Missile.Arrow) this.arrow(missile);
      else if (missile.kind === Missile.FireArrow) this.fire(missile, time);
      else if (missile.kind === Missile.Light) this.lightning(missile, time);
      else if (missile.kind === Missile.Orb) this.orb(missile, time);
      else if (missile.kind === Missile.Pillar) this.moon(missile, time);
      else if (missile.kind === Missile.Rain) this.rain(missile, time);
      else if (missile.kind === Missile.Circle) this.circle(missile, time);
      else if (missile.kind === Missile.Net) this.net(missile);
      else if (missile.kind === Missile.Patch) this.patch(missile, time, patches++);
    }
    this.things.done();
    this.shafts.done();
  }

  /** Where a point `back` world units behind the missile is on the screen. */
  private behind({ x, y, angle }: MissileView, back: number, side = 0): Phaser.Math.Vector2 {
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    const at = toScreen(x - dx * back - dy * side, y - dy * back + dx * side);
    return new Phaser.Math.Vector2(at.x, at.y - HEIGHT);
  }

  private arrow(m: MissileView): void {
    const rendered = this.shafts.ready;
    const [tip, tail] = [this.behind(m, 0), this.behind(m, rendered ? SHAFT : ARROW)];
    const trail = this.behind(m, rendered ? ARROW * 3 : ARROW * 2.6);
    // A thin streak of silver with violet feathers, or in the colours of a better bow.
    const bow = weaponColors(m.look);
    if (bow) {
      // Behind the rendered one, whose head is to be seen.
      const from = rendered ? tail : tip;
      this.glow.lineStyle(6, bow.deep, 0.45);
      this.glow.lineBetween(from.x, from.y, trail.x, trail.y);
    }
    this.glow.lineStyle(bow ? 2.5 : 1.5, bow?.main ?? 0xc8c0e0, bow ? 0.8 : 0.35);
    this.glow.lineBetween(tail.x, tail.y, trail.x, trail.y);
    if (rendered) {
      // Its picture flies to the right; one that comes at the viewer is seen shorter.
      const look = {
        depth: MISSILE_AIR_DEPTH + 0.05,
        turn: Math.atan2(tip.y - tail.y, tip.x - tail.x),
        size: SHAFT_SIZE,
        long: Math.hypot(tip.x - tail.x, tip.y - tail.y) / SHAFT_LONG,
      };
      this.shafts.put("arrow", tip.x, tip.y, look);
      const tint = bow?.main ?? COLORS.feather;
      this.shafts.put("arrowFeathers", tip.x, tip.y, { ...look, tint });
      return;
    }
    this.air.lineStyle(3, COLORS.smoke, 0.9);
    this.air.lineBetween(tip.x, tip.y, tail.x, tail.y);
    this.air.lineStyle(1.2, bow?.spark ?? 0xd6dce4, 1);
    this.air.lineBetween(tip.x, tip.y, tail.x, tail.y);
    this.air.fillStyle(0xffffff, 1);
    this.air.fillPoints([this.behind(m, -4), this.behind(m, 2, 2), this.behind(m, 2, -2)], true);
    this.air.fillStyle(bow?.main ?? COLORS.feather, 1);
    this.air.fillPoints(
      [this.behind(m, ARROW - 4), this.behind(m, ARROW + 2, 3), this.behind(m, ARROW + 2, -3)],
      true,
    );
  }

  /** An arrow whose head burns, with a tail of flame; the smoke is the effects' (effectsLooks.ts). */
  private fire(m: MissileView, time: number): void {
    this.arrow(m);
    const tail = isCalm() ? 0 : time / 60;
    for (let i = 7; i >= 0; i--) {
      const sway = Math.sin(tail + i * 1.7 + m.id) * i * 0.7;
      const at = this.behind(m, i * 4, sway);
      this.glow.fillStyle(i < 3 ? COLORS.lantern : COLORS.ember, 0.75 - i * 0.08);
      this.glow.fillCircle(at.x, at.y - i, 8 - i * 0.7);
    }
    const head = this.behind(m, 0);
    this.glow.fillStyle(0xffffff, 0.9);
    this.glow.fillCircle(head.x, head.y, 3);
  }

  /** Arrows that come down all over a circle. Its rim says how far, and stays to the last one. */
  private rain(m: MissileView, time: number): void {
    const alpha = Math.min(m.left * 8, 1);
    this.floor.fillStyle(COLORS.smoke, 0.28 * alpha);
    this.floor.fillPoints(ring(m, m.radius), true);
    this.floor.lineStyle(3, COLORS.feather, 0.75 * alpha);
    this.floor.strokePoints(ring(m, m.radius), true, true);
    this.cast.lineStyle(7, COLORS.feather, 0.25 * alpha);
    this.cast.strokePoints(ring(m, m.radius - 4), true, true);
    for (let i = 0; i < FALLING; i++) {
      const fall = time / FALL_MS + i / FALLING;
      const [turn, share] = [Math.floor(fall), fall % 1];
      // Another place each time, spread evenly over the circle.
      const n = i + turn * FALLING + m.id;
      const far = Math.sqrt((n * 0.618034) % 1) * m.radius * 0.95;
      const foot = toScreen(m.x + Math.cos(n * 2.4) * far, m.y + Math.sin(n * 2.4) * far);
      const up = FALLS_FROM * (1 - share);
      const [x, y] = [foot.x + up * SLANT, foot.y - up];
      const [endX, endY] = [x + FALLING_LONG * SLANT, y - FALLING_LONG];
      const seen = alpha * Math.min(share * 4, 1);
      this.air.lineStyle(3.5, COLORS.smoke, 0.8 * seen);
      this.air.lineBetween(x, y, endX, endY);
      this.air.lineStyle(1.8, COLORS.silver, seen);
      this.air.lineBetween(x, y, endX, endY);
      this.air.lineStyle(4, COLORS.feather, seen);
      this.air.lineBetween(endX, endY, endX + 7 * SLANT, endY - 7);
      this.glow.lineStyle(2, 0xc8c0e0, 0.3 * seen);
      this.glow.lineBetween(endX, endY, endX + 50 * SLANT, endY - 50);
    }
  }

  /** A forked bolt behind a bright head, with sparks flying off; a new shape a few times a second. */
  private lightning(m: MissileView, time: number): void {
    const step = isCalm() ? 0 : Math.floor(time / FLICKER_MS);
    const staff = weaponColors(m.look);
    const { main, deep } = staff ?? LIGHTNING;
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
    // Broader from a better staff: a plain one's light is pale blue too.
    stroke(path, staff ? 18 : 9, deep, staff ? 0.5 : 0.3);
    stroke(path, staff ? 7 : 4, main, 0.8);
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
      stroke(fork, 2, main, 0.7);
    }
    const head = path[0]!;
    this.glow.fillStyle(deep, 0.35);
    this.glow.fillCircle(head.x, head.y, 11 + jitter(30) * 2);
    this.glow.fillStyle(0xffffff, 1);
    this.glow.fillCircle(head.x, head.y, 4);
    // Sparks: each leaves the head, drifts back and out, and dies.
    for (let i = 0; i < 9; i++) {
      const age = (time / 190 + i / 9 + m.id * 0.37) % 1;
      const side = Math.sin(i * 12.9 + m.id) * 18 * age;
      const at = this.behind(m, age * FORK * 1.1, side);
      this.glow.fillStyle(i % 3 ? main : 0xffffff, 1 - age);
      this.glow.fillCircle(at.x, at.y + age * age * 14, 2.2 * (1 - age) + 0.6);
    }
  }

  /** A ball of violet light with the edge of a moon, which turns as it flies. */
  private orb(m: MissileView, time: number): void {
    const staff = weaponColors(m.look);
    const at = this.behind(m, 0);
    const main = staff?.main ?? COLORS.violet;
    for (let i = 1; i <= 5; i++) {
      const tail = this.behind(m, i * 7);
      this.glow.fillStyle(main, 0.3 - i * 0.045);
      this.glow.fillCircle(tail.x, tail.y, 13 - i * 1.7);
    }
    this.air.fillStyle(COLORS.smoke, 0.5);
    this.air.fillCircle(at.x, at.y, 13);
    this.glow.fillStyle(staff?.deep ?? 0x5b3fd0, 0.55);
    this.glow.fillCircle(at.x, at.y, 17);
    this.glow.fillStyle(main, 0.85);
    this.glow.fillCircle(at.x, at.y, 9);
    halfMoon(this.glow, at.x, at.y, 13, isCalm() ? 0.5 : time / 130 + m.id, COLORS.moon, 1);
  }

  /** Where moonlight is about to strike: silver, there at once, and full when it does. */
  private moon(m: MissileView, time: number): void {
    const done = 1 - m.left;
    this.floor.fillStyle(COLORS.smoke, 0.3);
    this.floor.fillPoints(ring(m, m.radius), true);
    this.cast.fillStyle(COLORS.moon, 0.1 + 0.16 * done);
    this.cast.fillPoints(ring(m, m.radius * Math.sqrt(done)), true);
    this.cast.lineStyle(9, COLORS.violet, 0.4);
    this.cast.strokePoints(ring(m, m.radius - 4), true, true);
    this.floor.lineStyle(3, COLORS.moon, 0.95);
    this.floor.strokePoints(ring(m, m.radius), true, true);
    const middle = toScreen(m.x, m.y);
    const turn = isCalm() ? -0.6 : time / 500;
    halfMoon(this.cast, middle.x, middle.y, m.radius * 0.22, turn, COLORS.moon, 0.85);
  }

  /** A church window's light on the floor. Fades in its last fifth: nobody should rely on it then. */
  private circle(m: MissileView, time: number): void {
    const alpha = Math.min(m.left * 5, 1);
    // A darker floor under it, so that it reads on any place's tiles.
    this.floor.fillStyle(COLORS.smoke, 0.35 * alpha);
    this.floor.fillPoints(ring(m, m.radius), true);
    castWindow(this.cast, m, m.radius, HEALING_GLASS, 0.9 * alpha, isCalm() ? 0 : time / 1000);
    // A cross in the middle, for whoever does not see the green.
    const [long, wide] = [14, 4];
    this.floor.fillStyle(0xfff6dc, 0.85 * alpha);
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
        .setDepth(MISSILE_FLOOR_DEPTH - 0.01)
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

  /** The rope net that snaps tight and is held by iron hooks. */
  private net(m: MissileView): void {
    const alpha = Math.min(m.left * 5, 1);
    const slack = Math.max(0, (m.left - SNAPPED) / (1 - SNAPPED));
    const radius = m.radius * (1 + 0.5 * slack);
    const g = this.floor;
    const rope = (draw: () => void, width: number): void => {
      g.lineStyle(width + 3, COLORS.smoke, 0.7 * alpha);
      draw();
      g.lineStyle(width, COLORS.rope, 0.9 * alpha);
      draw();
    };
    g.fillStyle(COLORS.smoke, 0.3 * alpha);
    g.fillPoints(ring(m, radius), true);
    if (this.things.ready) {
      // The rope of its rim is the edge of what it holds.
      const at = toScreen(m.x, m.y);
      const look = { depth: MISSILE_FLOOR_DEPTH + 0.005, size: radius / NET_RADIUS, alpha };
      this.things.put("net", at.x, at.y, look);
      return;
    }
    rope(() => {
      for (let offset = 20 - radius; offset < radius; offset += 20) {
        const half = Math.sqrt(radius * radius - offset * offset);
        const [a, b] = [point(m.x + offset, m.y - half), point(m.x + offset, m.y + half)];
        const [c, d] = [point(m.x - half, m.y + offset), point(m.x + half, m.y + offset)];
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineBetween(c.x, c.y, d.x, d.y);
      }
    }, 1.5);
    rope(() => g.strokePoints(ring(m, radius), true, true), 3);
    for (let i = 0; i < HOOKS; i++) this.hook(m, (i / HOOKS) * Math.PI * 2, radius, alpha);
  }

  /** An iron hook through the rim, its point in the floor. */
  private hook(m: MissileView, angle: number, radius: number, alpha: number): void {
    const at = (far: number, side: number, lift: number): Phaser.Math.Vector2 => {
      const p = around(m, angle + side / radius, radius + far, lift);
      return new Phaser.Math.Vector2(p.x, p.y);
    };
    const shape = [at(-3, 0, 3), at(4, 0, 9), at(10, 1, 9), at(13, 3, 4), at(11, 5, -2)];
    this.floor.lineStyle(5.5, COLORS.smoke, 0.9 * alpha);
    this.floor.strokePoints(shape, false);
    this.floor.lineStyle(2.5, COLORS.iron, alpha);
    this.floor.strokePoints(shape, false);
  }
}

/** A crescent, its horns the way of `turn`. */
export function halfMoon(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  radius: number,
  turn: number,
  color: number,
  alpha: number,
): void {
  const steps = 14;
  const at = (angle: number, r: number, off: number): Phaser.Math.Vector2 =>
    new Phaser.Math.Vector2(
      x + Math.cos(turn) * off + Math.cos(turn + angle) * r,
      y + Math.sin(turn) * off + Math.sin(turn + angle) * r,
    );
  // The back of the outer circle, and the smaller one that is cut out of it.
  const outer = Array.from({ length: steps + 1 }, (_, i) =>
    at(0.9 + ((Math.PI * 2 - 1.8) * i) / steps, radius, 0),
  );
  const inner = Array.from({ length: steps + 1 }, (_, i) =>
    at(1.3 + ((Math.PI * 2 - 2.6) * i) / steps, radius * 0.78, radius * 0.41),
  );
  g.fillStyle(color, alpha);
  g.fillPoints([...outer, ...inner.reverse()], true);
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
