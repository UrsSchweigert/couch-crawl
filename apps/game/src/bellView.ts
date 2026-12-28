/**
 * The Supper bell in the room: rendered (tools/blender/bell.py), lit like the figures, on a chain
 * that is lost in the dark above. It is over the figures as long as it hangs and among them once it
 * is down. The ring on the floor is in enemyView.ts, dust and light where it lands in
 * effectsLooks.ts.
 */
import Phaser from "phaser";
import { bellPage, fit, leaveBell, sprite } from "./art";
import {
  CHAIN,
  DARK_UP,
  EYE_IN_PICTURE,
  EYE_UP,
  FELL_TICKS,
  type BellPose,
  fallen,
  hanging,
  runsDown,
} from "./bellMotion";
import { isCalm } from "./calm";
import { EFFECT_AIR_DEPTH, SHADE_DEPTH } from "./depths";
import { TEXTURE, makeTexture } from "./effectsTexture";
import { Pool } from "./imagePool";
import type { BellSight } from "./plight";
import { type Point, toScreen } from "./view";

type Image = Phaser.GameObjects.Image;

/** Under the health bars and the pictures over heads, which stay readable. */
const HANG_DEPTH = EFFECT_AIR_DEPTH + 0.5;
/** It stands before whoever is under it, in world units down the screen. */
const BEFORE = 14;
/** Never darker: it is a warning. */
const LEAST_LIGHT = 0xdcd0bc;
const GLOW = 0xffb04a;
/** The own hero can be seen through it, from this long after the fall, in ms, and within so much. */
const SEEN_AFTER = 140;
const SEEN_ALPHA = 0.5;
const OVER = 34;
/** The ground point and the eye in its pictures, in shares of the canvas. */
const FOOT = 204 / 320;
const EYE = FOOT - EYE_IN_PICTURE / 320;
const EYE_DOWN = FOOT - EYE_UP / 320;

export class BellView {
  private body: Image | undefined;
  private shade: Image | undefined;
  private glow: Image | undefined;
  private chain: Pool | undefined;
  private last: { id: number; at: Point; left: number; time: number } | undefined;
  private landed: { at: Point; time: number } | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
  ) {}

  /**
   * Once per drawn frame. `here`: this floor's boss has the bell. `hero`: whom it is meant for, as
   * drawn. False while its pictures are not there yet.
   */
  draw(
    here: boolean,
    bell: BellSight | undefined,
    follows: Point | undefined,
    own: Point | undefined,
    time: number,
  ): boolean {
    if (!here) {
      this.leave();
      return true;
    }
    const page = bellPage(this.scene);
    const last = this.last;
    if (last && bell?.id !== last.id) {
      if (last.left <= FELL_TICKS) this.landed = { at: last.at, time };
      this.last = undefined;
    }
    let pose: BellPose | undefined;
    let at: Point | undefined;
    let since = 0;
    if (bell) {
      const before = last?.id === bell.id ? last : undefined;
      const left = runsDown(before?.left, bell.fuse, time - (before?.time ?? time));
      at = follows ?? { x: bell.x, y: bell.y };
      this.last = { id: bell.id, at: { x: bell.x, y: bell.y }, left, time };
      this.landed = undefined;
      pose = hanging(left, isCalm());
    } else if (this.landed) {
      since = time - this.landed.time;
      at = this.landed.at;
      pose = fallen(since, isCalm());
      if (!pose) this.landed = undefined;
    }
    if (!page) return !bell;
    this.show(page, pose, at, since, own);
    return true;
  }

  private show(
    page: string,
    pose: BellPose | undefined,
    at: Point | undefined,
    since: number,
    own: Point | undefined,
  ): void {
    if (!this.body) {
      if (!pose) return;
      makeTexture(this.scene);
      this.body = sprite(this.scene, "bellDown", 0, 0, page).setTint2(LEAST_LIGHT);
      this.shade = sprite(this.scene, "shade").setDepth(SHADE_DEPTH + 0.02);
      this.glow = this.scene.add
        .image(0, 0, TEXTURE, "glow")
        .setTint(GLOW)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.chain = new Pool(() =>
        sprite(this.scene, "bellChain", 0, 0, page).setTint2(LEAST_LIGHT),
      );
    }
    const { body, shade, glow, chain } = this;
    for (const image of [body, shade!, glow!]) image.setVisible(!!pose);
    if (pose && at) {
      const { x, y } = toScreen(at.x, at.y);
      const depth = pose.down ? at.x + at.y + BEFORE : HANG_DEPTH;
      const hides = pose.down && !!own && Math.hypot(own.x - at.x, own.y - at.y) < OVER;
      const alpha = pose.alpha * (hides && since > SEEN_AFTER ? SEEN_ALPHA : 1);
      const eye = y - pose.up;
      fit(body.setTexture(page, pose.frame))
        .setOrigin(0.5, pose.down ? EYE_DOWN : EYE)
        .setPosition(x, eye)
        .setRotation(pose.turn)
        .setDepth(depth)
        .setAlpha(alpha)
        .setLighting(this.lit());
      fit(shade!, 1 + 0.9 * pose.low)
        .setPosition(x, y)
        .setAlpha(pose.alpha * (0.35 + 0.5 * pose.low));
      glow!
        .setPosition(x, eye + EYE_UP * 0.6)
        .setScale(7)
        .setDepth(depth - 0.01)
        .setAlpha(0.42 * alpha);
      for (let up = pose.up - 3; up < DARK_UP; up += CHAIN) {
        // Fades towards the dark it comes out of.
        const seen = (height: number): number => alpha * Math.min((DARK_UP - height) / CHAIN, 1);
        const [top, foot] = [Math.max(seen(up + CHAIN), 0), seen(up)];
        fit(chain!.next())
          .setPosition(x, y - up)
          .setDepth(depth - 0.005)
          .setAlpha(top, top, foot, foot)
          .setLighting(this.lit());
      }
    }
    chain!.done();
  }

  /** Nothing may show the page any more before it gives its memory back. */
  private leave(): void {
    if (this.body) {
      for (const image of [this.body, this.shade!, this.glow!]) image.destroy();
      this.chain!.clear();
      this.body = undefined;
    }
    this.last = undefined;
    this.landed = undefined;
    leaveBell(this.scene);
  }
}
