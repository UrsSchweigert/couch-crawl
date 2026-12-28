/**
 * Burrs, a dark lamp, poison, confusion, the Supper bell and "slowed" in the room: on the body of the hero, as one
 * picture over the head, and on the elites that carry them. The bell (bellView.ts), burrs and lamps
 * (smalls.ts) are rendered, the rest and the pictures over heads are drawn (docs/specs/ailments.md).
 */
import type Phaser from "phaser";
import { Ailment, BELL_STILL_TICKS } from "@couch-crawl/sim";
import { BellView } from "./bellView";
import { isCalm } from "./calm";
import type { BellSight, Plight } from "./plight";
import { BELL, BUBBLES, BURR, DEAD_LAMP, PLIGHT_ICONS, SWIRL, type Shape } from "./plightIcons";
import { RING_COLORS } from "./ringLooks";
import { RingView } from "./ringView";
import { Smalls } from "./smalls";
import { type Point, toScreen } from "./view";

type Graphics = Phaser.GameObjects.Graphics;

/** Over the name and the health bar. */
const ICON_UP = 166;
const ICON_SIZE = 15;
const AIR_DEPTH = 50001;
/** Where burrs stick, in screen pixels from the feet, and how big. */
const STUCK: readonly (readonly [number, number, number])[] = [
  [-14, -50, 9],
  [12, -58, 10],
  [1, -36, 9],
  [-7, -72, 8],
  [15, -28, 8],
  [-13, -20, 8],
];
/** The size of a rendered burr for one of `STUCK`, and the pictures there are of them. */
export const BURR_SIZE = 1 / 9;
export const BURRS = 3;
/** How far the hook of a dead lamp reaches at size 1, in screen pixels. */
const HOOK_OUT = 0.225 * 113;
/**
 * The dead lamp of a hero, from the feet: it hangs from a hook at the shoulder, beside the figure and
 * under the name, so that it stands out at a glance.
 */
const SHOULDER = { x: 19, y: -76, size: 1.35 };
/** The same of an elite: `up` of its height. */
const ELITE_SHOULDER = { x: 29, up: 0.7, size: 1.4 };
/** The first of the three in the picture, about its own middle. */
const ONE_BUBBLE: readonly Shape[] = BUBBLES.slice(0, 3).map(({ color, points }) => ({
  color,
  points: points.map(([x, y]) => [((x + 3) * 10) / 6.4, ((y - 3.4) * 10) / 6.4] as const),
}));
/** The bell as a sign, until its pictures are there. */
const SIGN_UP = 235;
const SIGN_SIZE = 38;

function draw(g: Graphics, shapes: readonly Shape[], x: number, y: number, size: number, turn = 0) {
  const [cos, sin] = [(Math.cos(turn) * size) / 10, (Math.sin(turn) * size) / 10];
  for (const { color, points } of shapes) {
    g.fillStyle(color, 1);
    g.fillPoints(
      points.map(([px, py]) => ({
        x: x + px * cos - py * sin,
        y: y + px * sin + py * cos,
      })) as Phaser.Math.Vector2[],
      true,
    );
  }
}

/** Puffs that rise, widen and fade, one after another. */
function smoke(g: Graphics, x: number, y: number, time: number, color: number, height = 46): void {
  for (let i = 0; i < 5; i++) {
    const t = (time / 1500 + i / 5) % 1;
    g.fillStyle(color, 0.55 * (1 - t));
    g.fillCircle(x + Math.sin(t * 7 + i * 2) * 5, y - t * height, 3 + t * 7);
  }
}

export class PlightView {
  /** One for each hero or elite drawn, as deep as they stand. */
  private readonly pool: Graphics[] = [];
  private used = 0;
  private readonly air: Graphics;

  private readonly help: RingView;
  private readonly supper: BellView;
  private readonly things: Smalls;

  constructor(
    private readonly scene: Phaser.Scene,
    lit: () => boolean,
    /** False without WebGL: no tint. */
    possible: boolean,
    /** For what stands between the figures (oneBatch.ts). */
    private readonly join: (g: Graphics) => Graphics,
  ) {
    this.air = scene.add.graphics().setDepth(AIR_DEPTH);
    this.help = new RingView(scene, AIR_DEPTH + 0.02, lit, possible);
    this.supper = new BellView(scene, lit);
    this.things = new Smalls(scene, lit);
  }

  /** The bell is in the room: names and health bars go over it (`labelDepth`). */
  get bellShown(): boolean {
    return this.supper.shown;
  }

  /** Before the figures of a frame. */
  begin(): void {
    this.air.clear();
    for (const g of this.pool) g.clear();
    this.used = 0;
  }

  /** After the last hero of a frame. */
  end(): void {
    this.help.done();
    this.things.done();
  }

  private layer(depth: number): Graphics {
    return (this.pool[this.used++] ??= this.join(this.scene.add.graphics())).setDepth(depth);
  }

  /** On the figure itself, whose feet are at `x`, `y` on the screen. */
  onHero(ailment: number | undefined, x: number, y: number, depth: number, time: number): void {
    if (!ailment) return;
    const g = this.layer(depth + 0.0004);
    if (ailment === Ailment.Burrs) {
      smoke(g, x, y - 40, time, 0x9a7a50, 34);
      const wild = isCalm() ? 0 : 0.25;
      STUCK.forEach(([dx, dy, size], i) =>
        this.burr(g, i, x + dx, y + dy, size, Math.sin(time / 90 + i) * wild, depth),
      );
    } else if (ailment === Ailment.Snuffed) {
      if (!this.lamp(g, x + SHOULDER.x, y + SHOULDER.y, SHOULDER.size, depth, time))
        smoke(g, x + 12, y - 62, time, 0xc8c4d4);
    } else if (ailment === Ailment.Poisoned) {
      for (let i = 0; i < 7; i++) {
        const t = (time / 1400 + i / 7) % 1;
        const sway = Math.sin(t * 6 + i * 2.1) * 6;
        const size = (6 + (i % 3) * 2.5) * Math.min(t * 5, 1, (1 - t) * 6);
        draw(g, ONE_BUBBLE, x + sway + ((i * 11) % 34) - 17, y - 14 - t * 82, size);
      }
    } else if (ailment === Ailment.Confused) {
      draw(g, SWIRL, x, y - 96, 17, time / 260);
      for (let i = 0; i < 3; i++) {
        const angle = time / 330 + (i * Math.PI * 2) / 3;
        draw(g, SWIRL, x + Math.cos(angle) * 27, y - 84 + Math.sin(angle) * 9, 6, -time / 150);
      }
    }
  }

  /** One that sticks to a figure; drawn into `g` until its picture is there. */
  private burr(
    g: Graphics,
    i: number,
    x: number,
    y: number,
    size: number,
    turn: number,
    depth: number,
  ): void {
    if (!this.things.ready) draw(g, BURR, x, y, size, turn);
    else {
      const look = { depth: depth + 0.0003, turn: turn + i * 1.3, size: size * BURR_SIZE };
      this.things.put(`burr${i % BURRS}`, x, y, look);
    }
  }

  /** Swings, smoking, from a hook that starts at a shoulder. False while its picture is not there. */
  private lamp(
    g: Graphics,
    x: number,
    y: number,
    size: number,
    depth: number,
    time: number,
  ): boolean {
    if (!this.things.ready) return false;
    const end = x + HOOK_OUT * size;
    const turn = isCalm() ? 0 : Math.sin(time / 400) * 0.18;
    this.things.put("deadLamp", end, y, { depth: depth + 0.0003, turn, size });
    this.things.put("lampHook", x, y, { depth: depth + 0.0004, size });
    smoke(g, end, y + 14, time, 0xe0dcea, 40);
    return true;
  }

  /** On an elite: its burrs, or the lamp it carries. `height` of the figure in screen pixels. */
  onElite(
    carried: number,
    at: { x: number; y: number },
    height: number,
    depth: number,
    time: number,
    shaking: boolean,
  ): void {
    if (!carried) return;
    const g = this.layer(depth + 0.0004);
    const { x, y } = toScreen(at.x, at.y);
    if (carried === Ailment.Burrs) {
      const wild = shaking ? 0.9 : 0.12;
      const size = shaking ? 1.25 : 1;
      for (const [i, [dx, dy, s]] of STUCK.entries()) {
        const up = (dy / 72) * height * 0.95;
        const turn = isCalm() ? 0 : Math.sin(time / 45 + i) * wild;
        this.burr(g, i, x + dx * 1.5, y + up, s * size, turn, depth);
      }
    } else if (carried === Ailment.Snuffed) {
      const { x: aside, up, size } = ELITE_SHOULDER;
      if (this.lamp(g, x + aside, y - height * up, size, depth, time)) return;
      const side = x + 24;
      g.lineStyle(2, 0x3a2a14, 1);
      g.lineBetween(side - 8, y - height * 0.7, side, y - height * 0.62);
      const swing = Math.sin(time / 400) * 0.18;
      draw(g, DEAD_LAMP, side, y - height * 0.62 + 12, 13, swing);
      smoke(g, side, y - height * 0.62, time, 0xb4b0c0, 30);
    }
  }

  /** The picture over the head, with a circle that fills while somebody helps. */
  icon(plight: Plight | undefined, x: number, y: number, help: number, time: number): void {
    // The bell itself hangs there.
    if (!plight || plight === "bell") return;
    const g = this.air;
    const top = y - ICON_UP;
    g.fillStyle(0x0c0a0d, 0.8);
    g.fillCircle(x, top, ICON_SIZE + 6);
    g.lineStyle(2, 0xefe3c8, 0.9);
    g.strokeCircle(x, top, ICON_SIZE + 6);
    draw(g, PLIGHT_ICONS[plight], x, top, ICON_SIZE, plight === "confused" ? time / 260 : 0);
    if (help <= 0) return;
    const radius = ICON_SIZE + 10;
    this.help.ring(
      {
        at: { x, y: top },
        radius,
        color: RING_COLORS.green,
        full: help,
        way: 0,
        wide: 0.5,
        upright: true,
      },
      time / 1000,
    );
  }

  /**
   * The bell over its hero, who is at `hero` as drawn; then over the ring, and down. `here`: this
   * floor's boss has it.
   */
  bell(
    here: boolean,
    bell: BellSight | undefined,
    hero: Point | undefined,
    own: Point | undefined,
    time: number,
  ): void {
    const follows = bell && bell.fuse > BELL_STILL_TICKS ? hero : undefined;
    if (this.supper.draw(here, bell, follows, own, time) || !bell) return;
    // Its pictures are still on their way: a sign in its place, for it has to be seen.
    const { x, y } = toScreen((follows ?? bell).x, (follows ?? bell).y);
    draw(this.air, BELL, x, y - SIGN_UP, SIGN_SIZE);
  }
}
