/**
 * What a boss throws, on its way and for a moment where it hit: rendered (tools/blender/throws.py),
 * lit like the figures, with a shadow on the floor under it. How it moves is in throwMotion.ts, the
 * red circle in enemyView.ts, dust and light where it hits in effectsLooks.ts.
 */
import type Phaser from "phaser";
import { fuseOf } from "@couch-crawl/sim";
import { fit, leaveThrows, sprite, throwsPage } from "./art";
import { runsDown } from "./bellMotion";
import { isCalm } from "./calm";
import { EFFECT_AIR_DEPTH, SHADE_DEPTH } from "./depths";
import { BURST_FUSE } from "./effectsEvents";
import { Pool } from "./imagePool";
import {
  FLOOR,
  HANDLE_END,
  MIDDLE,
  type ThrowKind,
  type ThrowPose,
  flying,
  lying,
  throwKind,
} from "./throwMotion";
import { type Point, toScreen } from "./view";

/** Never darker: they are to be dodged. */
const LEAST_LIGHT = 0xdcd4cc;
/** The own hero can be seen through the hammer from so long after its blow, in ms, and so near it. */
const SEEN_AFTER = 140;
const SEEN_WITHIN = 60;
const SEEN_ALPHA = 0.5;

interface Thrown {
  kind: ThrowKind;
  id: number;
  from: Point;
  at: Point;
  radius: number;
  told: number;
  left: number;
  time: number;
}

export interface ThrownShot extends Point {
  id: number;
  fuse: number;
  radius: number;
  from: Point;
}

export class ThrowView {
  private flies = new Map<number, Thrown>();
  private lies: { kind: ThrowKind; at: Point; time: number }[] = [];
  private things: Pool | undefined;
  private shades: Pool | undefined;
  private page: string | undefined;
  /** The hammer is in the room: names and health bars go over it. */
  hammer = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
  ) {}

  /** Everything still in the air is forgotten: another floor. */
  forget(): void {
    this.flies.clear();
    this.lies = [];
  }

  /**
   * Once per drawn frame. `boss`: of this floor. `shots`: what it has thrown. Gives back whether
   * they are drawn: false while the pictures are not there yet.
   */
  draw(
    boss: number | undefined,
    shots: readonly ThrownShot[],
    own: Point | undefined,
    time: number,
  ): boolean {
    const page = throwsPage(this.scene, boss);
    if (page !== this.page) this.leave(page);
    if (!page || boss === undefined) return false;
    const before = this.flies;
    this.flies = new Map();
    for (const { id, x, y, fuse, radius, from } of shots) {
      const kind = throwKind(boss, radius);
      if (!kind) continue;
      const last = before.get(id);
      const left = runsDown(last?.left, fuse, time - (last?.time ?? time));
      this.flies.set(id, { kind, id, from, at: { x, y }, radius, told: fuse, left, time });
    }
    for (const [id, { kind, at, told }] of before) {
      // As told and not as drawn, like the dust (effectsEvents.ts).
      if (!this.flies.has(id) && told <= BURST_FUSE) this.lies.push({ kind, at, time });
    }
    this.hammer = false;
    const calm = isCalm();
    for (const { kind, id, from, at, radius, left } of this.flies.values()) {
      const t = Math.min(Math.max(1 - left / fuseOf(radius), 0), 1);
      this.show(page, kind, flying(kind, t, id, calm), from, at, 1);
    }
    this.lies = this.lies.filter(({ kind, at, time: since }) => {
      const pose = lying(kind, time - since, calm);
      if (!pose) return false;
      const hides =
        kind === "hammer" &&
        time - since > SEEN_AFTER &&
        !!own &&
        Math.hypot(own.x - at.x, own.y - at.y) < SEEN_WITHIN;
      this.show(page, kind, pose, at, at, hides ? SEEN_ALPHA : 1);
      return true;
    });
    this.things?.done();
    this.shades?.done();
    return true;
  }

  private show(
    page: string,
    kind: ThrowKind,
    pose: ThrowPose,
    from: Point,
    to: Point,
    share: number,
  ): void {
    if (kind === "hammer") this.hammer = true;
    this.things ??= new Pool(() =>
      sprite(this.scene, pose.frame, 0, 0, page).setTint2(LEAST_LIGHT),
    );
    this.shades ??= new Pool(() => sprite(this.scene, "shade").setDepth(SHADE_DEPTH + 0.02));
    const x = from.x + (to.x - from.x) * pose.along;
    const y = from.y + (to.y - from.y) * pose.along;
    const floor = toScreen(x, y);
    const about = kind === "hammer" ? HANDLE_END : pose.over ? MIDDLE : FLOOR;
    fit(this.things.next().setTexture(page, pose.frame), pose.size)
      .setOrigin(about.x, about.y)
      .setPosition(floor.x + pose.aside, floor.y - pose.up)
      .setRotation(pose.turn)
      .setDepth(pose.over ? EFFECT_AIR_DEPTH - 0.5 : x + y)
      .setAlpha(pose.alpha * share)
      .setLighting(this.lit());
    const low = 1 - Math.min(Math.abs(pose.up) / 260, 1);
    fit(this.shades.next(), kind === "hammer" ? 1.7 : 0.8)
      .setPosition(floor.x, floor.y)
      .setAlpha(pose.alpha * (0.3 + 0.5 * low));
  }

  /** Nothing may show a page any more before it gives its memory back. */
  private leave(page: string | undefined): void {
    this.things?.clear();
    this.page = page;
    this.hammer = false;
    this.forget();
    this.shades?.clear();
    leaveThrows(this.scene, page);
  }
}
