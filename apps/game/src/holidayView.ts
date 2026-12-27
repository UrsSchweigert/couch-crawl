/**
 * Draws the holiday surprise of a floor (surprise.ts): its picture, the glow of its lamps, and a
 * small sparkle when a hero walks up to it. Its page of the atlas is loaded when a floor has one
 * and freed when the next has another.
 */
import { isCalm } from "./calm";
import Phaser from "phaser";
import type { Holiday } from "@couch-crawl/protocol";
import type { Point, Room } from "@couch-crawl/sim";
import { fit, holidayPage, sprite } from "./art";
import type { Decoration, Fire } from "./decor";
import { Greeter, ROCKET, SURPRISES, type Surprise, holidayFrames, surprise } from "./surprise";
import { toScreen } from "./view";

/** World units from the middle of the view beyond which nothing is drawn. */
const IN_VIEW = 520;
const GLOW_ALPHA = 0.3;
/** The turnip shuts its eyes this long, this often. */
const BLINK = { ms: 170, every: 3400 };
const SPIN_MS = 60;
/** The rocket: how long it climbs, and how many screen pixels. */
const CLIMB = { ms: 750, high: 150 };

type Image = Phaser.GameObjects.Image;

export interface Depths {
  /** Over the floor and its shadows, under every mark. */
  floor: number;
  /** Soft shadows on the floor. */
  shade: number;
  /** Over the room, like the halos of fires. */
  glare: number;
}

/**
 * Hangs a picture on a wall in place of what decor.ts has hung there, so that it fades with the
 * wall. Returns how to take it down again.
 */
export type Hang = (cell: number, image: Image) => () => void;

export class HolidayView {
  /** Where a holiday's surprise is on this floor. */
  private find: ((holiday: Holiday) => Surprise | undefined) | undefined;
  /** What is asked for on this floor; undefined: not asked yet. */
  private wanted: Holiday | "" | undefined;
  private found: Surprise | undefined;
  private image: Image | undefined;
  private shadow: Image | undefined;
  private halos: Image[] = [];
  private rocket: { image: Image; since: number } | undefined;
  private takeDown: (() => void) | undefined;
  private greeter = new Greeter();
  private sparks: Phaser.GameObjects.Particles.ParticleEmitter | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depths: Depths,
    private readonly hang: Hang,
    /** Without WebGL there is no tint: glows and sparks would be plain white. */
    private readonly possible: boolean,
  ) {}

  /** Before the walls of a floor go. */
  leave(): void {
    this.clear();
    this.wanted = undefined;
    this.found = undefined;
    this.find = undefined;
  }

  /** A new floor. The place is worked out only if there is a holiday. */
  lay(
    room: Room,
    lights: readonly Fire[],
    things: readonly Decoration[],
    plants: readonly Point[],
  ): void {
    this.leave();
    this.find = (holiday) => surprise(room, holiday, lights, things, plants);
  }

  /** Once per frame: whose surprise the floor has, "" for none. */
  show(holiday: Holiday | ""): void {
    if (!this.find) return;
    if (holiday !== this.wanted) {
      this.clear();
      this.wanted = holiday;
      this.greeter = new Greeter();
      this.found = holiday ? this.find(holiday) : undefined;
      // Also gives back the page of the last one.
      holidayPage(this.scene, this.found?.holiday);
    }
    if (!this.found || this.image) return;
    const page = holidayPage(this.scene, this.found.holiday);
    if (page) this.place(this.found, page);
  }

  private place(found: Surprise, page: string): void {
    const { x, y, frame, cell, holiday } = found;
    const { way, sparks, glows = [] } = SURPRISES[holiday];
    const at = toScreen(x, y);
    const depth = way === "lies" ? this.depths.floor : x + y + (way === "hangs" ? 1 : 0);
    this.image = sprite(this.scene, frame, at.x, at.y, page).setDepth(depth);
    if (cell !== undefined) this.takeDown = this.hang(cell, this.image);
    if (way === "stands") {
      this.shadow = sprite(this.scene, "shade", at.x, at.y).setDepth(this.depths.shade);
    }
    if (!this.possible) return;
    this.halos = glows.map(({ dx, rise, color, size }) =>
      this.scene.add
        .image(at.x + dx, at.y - rise, "glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(color)
        .setScale(size)
        .setDepth(this.depths.glare),
    );
    this.sparks = this.scene.add
      .particles(0, 0, "glow", {
        lifespan: { min: 500, max: 1100 },
        speed: { min: 12, max: 52 },
        gravityY: -18,
        scale: { start: 0.085, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [...sparks],
        blendMode: "ADD",
        emitting: false,
      })
      .setDepth(this.depths.glare);
  }

  private clear(): void {
    this.takeDown?.();
    this.takeDown = undefined;
    for (const thing of [this.image, this.shadow, this.sparks, this.rocket?.image, ...this.halos]) {
      thing?.destroy();
    }
    this.image = this.shadow = this.sparks = this.rocket = undefined;
    this.halos = [];
  }

  /**
   * Once per frame, after show(). Returns where a hero has just walked up to it, for the sound.
   * `tone` darkens a colour like the rest of the room when nothing is lit.
   */
  draw(
    middle: Point,
    heroes: readonly (Point & { slot: number })[],
    time: number,
    lit: boolean,
    tone: (tint: number) => number,
  ): Point | undefined {
    const { found, image } = this;
    if (!found || !image) return undefined;
    const inView = Math.abs(found.x - middle.x) < IN_VIEW && Math.abs(found.y - middle.y) < IN_VIEW;
    image.setVisible(inView).setLighting(lit).setTint(tone(0xffffff));
    this.shadow?.setVisible(inView).setLighting(lit);
    this.halos.forEach((halo, i) => {
      const flicker = isCalm()
        ? 1
        : 1 + 0.12 * Math.sin(time / 170 + i * 2.3) + 0.08 * Math.sin(time / 73 + i);
      halo.setVisible(inView).setAlpha(GLOW_ALPHA * image.alpha * flicker);
    });
    const greets = this.greeter.greets(found.front, heroes, time);
    const { frames } = SURPRISES[found.holiday];
    if (frames) {
      const names = holidayFrames(found.holiday);
      const spinning = frames.how === "spin" && this.greeter.visited;
      const shut = frames.how === "blink" && time % BLINK.every < BLINK.ms;
      image.setFrame(names[spinning ? Math.floor(time / SPIN_MS) % names.length : shut ? 1 : 0]!);
    }
    this.climb(time, lit);
    if (!greets) return undefined;
    if (inView) this.sparkle(found, time);
    return found.front;
  }

  private sparkle(found: Surprise, time: number): void {
    const at = toScreen(found.front.x, found.front.y);
    if (this.sparks) {
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2 + 0.3;
        this.sparks.explode(2, at.x + 34 * Math.cos(angle), at.y - 26 + 20 * Math.sin(angle));
      }
    }
    const { image } = this;
    if (found.holiday !== "newyear" || !image || this.rocket) return;
    const rocket = sprite(this.scene, ROCKET, image.x + 10, image.y - 14, image.texture.key);
    this.rocket = { image: fit(rocket).setDepth(image.depth + 0.1), since: time };
  }

  /** The one that still goes off: up, a small burst, and gone. */
  private climb(time: number, lit: boolean): void {
    const { rocket, image, sparks } = this;
    if (!rocket || !image) return;
    const share = (time - rocket.since) / CLIMB.ms;
    const y = image.y - 14 - CLIMB.high * share * share;
    rocket.image.setPosition(image.x + 10 + 5 * Math.sin(share * 9), y).setLighting(lit);
    if (share < 1) {
      sparks?.explode(1, rocket.image.x, y + 14);
      return;
    }
    // Two rings of sparks, like a flower.
    for (let i = 0; i < 20; i++) {
      const [angle, radius] = [(i / 20) * Math.PI * 4, i < 10 ? 14 : 32];
      const at = [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
      sparks?.explode(2, rocket.image.x + at[0], y - 22 + at[1]);
    }
    rocket.image.destroy();
    this.rocket = undefined;
  }
}
