/**
 * What the abilities of the party are doing for a hero while they last, on the floor under them:
 * iron plates for a Brace and for whoever a Guardian covers, a warm light for an Inspire, and the
 * Guardian's whole reach round the Warrior. Friends see it too: they have to know where to stand.
 */
import type Phaser from "phaser";
import { Aid, SKILLS } from "@couch-crawl/sim";
import { isCalm } from "./calm";
import { MISSILE_FLOOR_DEPTH } from "./depths";
import { band } from "./effectsBrush";
import { COLORS } from "./effectsColors";

export interface AidSight {
  x: number;
  y: number;
  own: boolean;
  /** `Aid` in packages/sim. */
  aid: number;
}

const TURN = Math.PI * 2;
const whole = { from: 0, to: TURN };

export class AidView {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.floor = scene.add.graphics().setDepth(MISSILE_FLOOR_DEPTH + 0.02);
    this.light = scene.add
      .graphics()
      .setDepth(MISSILE_FLOOR_DEPTH + 0.03)
      // `Phaser.BlendModes.ADD`: the type alone is imported here.
      .setBlendMode(1);
  }

  /** `time` in milliseconds. */
  draw(heroes: readonly AidSight[], time: number): void {
    this.floor.clear();
    this.light.clear();
    const t = isCalm() ? 0 : time / 1000;
    for (const hero of heroes) {
      const { aid } = hero;
      if (aid & Aid.Guardian) this.guardian(hero, t);
      if (aid & Aid.Inspire) this.inspired(hero, t);
      if (aid & (Aid.Brace | Aid.Guarded)) this.plates(hero, t, aid);
    }
  }

  /** As far as it covers friends. */
  private guardian(at: AidSight, t: number): void {
    const { range } = SKILLS[4];
    const beat = 0.75 + 0.25 * Math.sin(t * 5);
    const rim = { ...whole, steps: 48, outer: range };
    band(this.floor, at, { ...rim, inner: range - 9 }, COLORS.smoke, 0, 0.55);
    band(this.light, at, { ...rim, inner: range * 0.72 }, COLORS.shout, 0, 0.3 * beat);
    band(this.floor, at, { ...rim, inner: range - 3 }, COLORS.shout, 0.85, 0.85);
    this.pieces(at, 12, range - 14, range - 5, t * 0.35, COLORS.silver, 0.55);
  }

  private inspired(at: AidSight, t: number): void {
    const beat = 0.75 + 0.25 * Math.sin(t * 4);
    const near = at.own ? 1 : 0.8;
    band(this.light, at, { ...whole, inner: 4, outer: 34 }, COLORS.gold, 0.42 * beat * near, 0);
    this.pieces(at, 8, 30, 38, -t * 0.8, COLORS.candle, 0.4 * near);
  }

  /** Six when it is their own Brace, three when a friend covers them; both together, all of them. */
  private plates(at: AidSight, t: number, aid: number): void {
    const count = aid & Aid.Brace ? 6 : 3;
    this.pieces(at, count, 19, 27, t * 1.1, COLORS.smoke, 0.7, 0.8);
    this.pieces(at, count, 21, 26, t * 1.1, COLORS.silver, at.own ? 1 : 0.85, 0.74);
  }

  /** Parts of a ring with gaps between them. */
  private pieces(
    at: AidSight,
    count: number,
    inner: number,
    outer: number,
    turn: number,
    color: number,
    alpha: number,
    full = 0.6,
  ): void {
    for (let i = 0; i < count; i++) {
      const from = turn + (i / count) * TURN;
      const arc = { from, to: from + (TURN / count) * full, inner, outer, steps: 6 };
      band(this.floor, at, arc, color, alpha * 0.55, alpha);
    }
  }
}
