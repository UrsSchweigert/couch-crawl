/**
 * What bosses throw, on its way and for a moment where it hit: rendered (tools/blender/throws.py),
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
import { THROWS_PAGES } from "./pages";
import {
  FLOOR,
  HANDLE_END,
  MIDDLE,
  type ThrowKind,
  type ThrowPose,
  flying,
  hammerCovers,
  lying,
  throwKind,
  under,
} from "./throwMotion";
import { type Point, toScreen } from "./view";

/** Never darker: they are to be dodged. */
const LEAST_LIGHT = 0xdcd4cc;
/** The own hero can be seen through the hammer, which turns so thin, and back, in so many ms. */
const SEEN_ALPHA = 0.5;
const THINS_MS = 120;

interface Thrown {
  kind: ThrowKind;
  /** Whose page of the atlas its pictures are on. */
  boss: number;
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
  /** Who threw it, by `EnemyType`. */
  boss: number;
}

export class ThrowView {
  private flies = new Map<number, Thrown>();
  private lies: { kind: ThrowKind; boss: number; at: Point; time: number }[] = [];
  private things: Pool | undefined;
  private shades: Pool | undefined;
  /** Of this floor's bosses, there or still on their way. */
  private wanted: readonly string[] = [];
  /** 0 to 1: how far the hammer has thinned. */
  private thin = 0;
  private drawn = 0;
  /** The hammer is in the room: names and health bars go over it. */
  hammer = false;
  /** It is before the own hero. */
  private hides = false;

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
   * Once per drawn frame. `bosses`: of this floor. `shots`: what they have thrown. Gives back the ids
   * of those that are drawn: not while their pictures are not there yet.
   */
  draw(
    bosses: readonly number[],
    shots: readonly ThrownShot[],
    own: Point | undefined,
    time: number,
  ): ReadonlySet<number> {
    // Also of a page that is still loading, which is then not kept.
    const wanted = bosses.flatMap((boss) => THROWS_PAGES[boss] ?? []);
    if (wanted.join() !== this.wanted.join()) this.leave(wanted);
    const pages = new Map(
      bosses.flatMap((boss) => {
        const page = throwsPage(this.scene, boss);
        return page ? [[boss, page] as const] : [];
      }),
    );
    if (pages.size === 0) return new Set();
    const before = this.flies;
    this.flies = new Map();
    for (const { id, x, y, fuse, radius, from, boss } of shots) {
      const kind = throwKind(boss, radius);
      if (!kind || !pages.has(boss)) continue;
      const last = before.get(id);
      const left = runsDown(last?.left, fuse, time - (last?.time ?? time));
      this.flies.set(id, { kind, boss, id, from, at: { x, y }, radius, told: fuse, left, time });
    }
    for (const [id, { kind, boss, at, told }] of before) {
      // As told and not as drawn, like the dust (effectsEvents.ts).
      if (!this.flies.has(id) && told <= BURST_FUSE) this.lies.push({ kind, boss, at, time });
    }
    this.hammer = false;
    this.hides = false;
    const calm = isCalm();
    for (const { kind, boss, id, from, at, radius, left } of this.flies.values()) {
      const t = Math.min(Math.max(1 - left / fuseOf(radius), 0), 1);
      this.show(pages.get(boss)!, kind, flying(kind, t, id, calm), from, at, own);
    }
    this.lies = this.lies.filter(({ kind, boss, at, time: since }) => {
      const pose = lying(kind, time - since, calm);
      if (!pose) return false;
      this.show(pages.get(boss)!, kind, pose, at, at, own);
      return true;
    });
    const step = (time - this.drawn) / THINS_MS;
    this.drawn = time;
    this.thin = this.hammer ? Math.min(Math.max(this.thin + (this.hides ? step : -step), 0), 1) : 0;
    this.things?.done();
    this.shades?.done();
    return new Set(this.flies.keys());
  }

  private show(
    page: string,
    kind: ThrowKind,
    pose: ThrowPose,
    from: Point,
    to: Point,
    own: Point | undefined,
  ): void {
    this.things ??= new Pool(() =>
      sprite(this.scene, pose.frame, 0, 0, page).setTint2(LEAST_LIGHT),
    );
    this.shades ??= new Pool(() => sprite(this.scene, "shade").setDepth(SHADE_DEPTH + 0.02));
    const at = under(pose, from, to);
    const floor = toScreen(at.x, at.y);
    let share = 1;
    if (kind === "hammer") {
      this.hammer = true;
      this.hides ||= !!own && hammerCovers(pose, at, own);
      share = 1 - (1 - SEEN_ALPHA) * this.thin;
    }
    const about = kind === "hammer" ? HANDLE_END : pose.over ? MIDDLE : FLOOR;
    fit(this.things.next().setTexture(page, pose.frame), pose.size)
      .setOrigin(about.x, about.y)
      .setPosition(floor.x + pose.aside, floor.y - pose.up)
      .setRotation(pose.turn)
      .setDepth(pose.over ? EFFECT_AIR_DEPTH - 0.5 : at.x + at.y)
      .setAlpha(pose.alpha * share)
      .setLighting(this.lit());
    const low = 1 - Math.min(Math.abs(pose.up) / 260, 1);
    fit(this.shades.next(), kind === "hammer" ? 1.7 : 0.8)
      .setPosition(floor.x, floor.y)
      .setAlpha(pose.alpha * (0.3 + 0.5 * low));
  }

  /** Nothing may show a page any more before it gives its memory back. */
  private leave(pages: readonly string[]): void {
    this.things?.clear();
    // Its images are made with a picture of the page that goes.
    this.things = undefined;
    this.wanted = pages;
    this.hammer = false;
    this.forget();
    this.shades?.clear();
    leaveThrows(this.scene, pages);
  }
}
