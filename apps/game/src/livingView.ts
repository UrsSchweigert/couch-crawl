/**
 * Draws what lives on a floor (living.ts): critters, fog, moths, dust, snow, spores and breath. The plants are drawn by
 * scenery.ts with the rest of the room. All that is on the floor lies under every figure, mark,
 * find and warning, in a few draw calls; only what flies is over the room.
 */
import { isCalm } from "./calm";
import Phaser from "phaser";
import type { Point, Room } from "@couch-crawl/sim";
import { isSolidAt } from "@couch-crawl/sim";
import { LIVING, fit, sprite } from "./art";
import { Critter, type CritterKind, compass } from "./critters";
import { type Flyer, type Living, breathAt, flyerAt, fogAt } from "./living";
import { AIR, AIR_CELL, type AirFrame, FOG_WIDTH, makeAirTexture } from "./livingTexture";
import { type Air, type PlaceLife, placeLook } from "./places";
import { toScreen } from "./view";

/** World units from the middle of the view beyond which nothing is moved or drawn. */
const IN_VIEW = 500;
const FOG_ALPHA = 0.8;
/** Screen pixels the falling snow repeats after: more than the view, so nobody sees it happen. */
const AIR_FIELD = { x: 1500, y: 900 };
/** Screen pixels from a hero's feet to the mouth. */
const MOUTH = 74;
/** Fiends are drawn a hundred pixels high; these are small, dull and cast no light. */
const LOOKS: Readonly<
  Record<CritterKind, { figure: string; size: number; tint: number; beat: number; wide: number }>
> = {
  // The rat's fur is rendered pale.
  rat: { figure: "rat", size: 1, tint: 0xa88c78, beat: 80, wide: 34 },
  mouse: { figure: "rat", size: 0.72, tint: 0xffffff, beat: 70, wide: 24 },
  beetle: { figure: "beetle", size: 0.95, tint: 0xffffff, beat: 90, wide: 20 },
  frog: { figure: "frog", size: 1, tint: 0xffffff, beat: 0, wide: 24 },
  sparrow: { figure: "sparrow", size: 1, tint: 0xffffff, beat: 70, wide: 22 },
};

type Image = Phaser.GameObjects.Image;

/** Images that are used again for whatever is in view in this frame. */
class Pool {
  private readonly images: Image[] = [];
  private used = 0;
  private shown = 0;

  constructor(private readonly make: () => Image) {}

  next(): Image {
    return (this.images[this.used++] ??= this.make()).setVisible(true);
  }

  /** Hides what this frame did not need. */
  done(): void {
    for (let i = this.used; i < this.shown; i++) this.images[i]!.setVisible(false);
    this.shown = this.used;
    this.used = 0;
  }
}

/** A hero, as far as the air about them goes. */
export type Breather = Point & { slot: number; health: number };

export class LivingView {
  private living: Living = { sprouts: [], critters: [], fog: [], flyers: [] };
  private critters: Critter[] = [];
  private life: PlaceLife | undefined;
  private outdoors = false;
  private last: number | undefined;
  private readonly pools: Readonly<
    Record<"shadows" | "critters" | "fog" | "flyers" | "lights", Pool>
  >;

  /** `depth`: over the floor and its shadows, under every mark; `glare`: over the room. */
  constructor(
    scene: Phaser.Scene,
    depth: number,
    glare: number,
    /** Without WebGL there is no tint: fog and lights would be plain white. */
    private readonly possible: boolean,
  ) {
    makeAirTexture(scene);
    const pool = (at: number, blend?: Phaser.BlendModes): Pool =>
      new Pool(() => {
        const image = scene.add.image(0, 0, AIR, "mote").setDepth(at);
        return blend === undefined ? image : image.setBlendMode(blend);
      });
    this.pools = {
      shadows: pool(depth),
      critters: new Pool(() => sprite(scene, "rat00", 0, 0, LIVING).setDepth(depth + 0.01)),
      fog: pool(depth + 0.02),
      flyers: pool(glare),
      lights: pool(glare, Phaser.BlendModes.ADD),
    };
  }

  lay(room: Room, living: Living): void {
    this.living = living;
    this.outdoors = room.level === 0;
    this.life = placeLook(room.level).life;
    const near = room.tile * 1.4;
    this.critters = living.critters.map((home) => {
      // Not over the plate of a trap, which somebody may be looking for.
      const traps = room.traps.filter((t) => Math.hypot(t.x - home.x, t.y - home.y) < 400);
      return new Critter(
        home,
        (x, y) => isSolidAt(room, x, y) || traps.some((t) => Math.hypot(t.x - x, t.y - y) < near),
      );
    });
  }

  /**
   * Once per frame. Without light there is no fog, no snow, no breath and nothing that glows. Returns where
   * rats and mice have just been startled, for the sound of it. `tone` darkens a colour like the
   * rest of the room.
   */
  draw(
    middle: Point,
    heroes: readonly Breather[],
    time: number,
    lit: boolean,
    tone: (tint: number) => number,
  ): Point[] {
    const scurrying: Point[] = [];
    const seconds = Math.min((time - (this.last ?? time)) / 1000, 0.05);
    this.last = time;
    const inView = (at: Point): boolean =>
      Math.abs(at.x - middle.x) < IN_VIEW && Math.abs(at.y - middle.y) < IN_VIEW;
    for (const critter of this.critters) {
      // One that has fled counts its time wherever the hero is by now.
      if (critter.mood !== "gone" && !inView(critter.home)) continue;
      const { kind } = critter.home;
      if (critter.step(seconds, heroes) && (kind === "rat" || kind === "mouse")) {
        scurrying.push(critter);
      }
      if (critter.mood !== "gone") this.drawCritter(critter, time, lit, tone(LOOKS[kind].tint));
    }
    const t = time / 1000;
    if (this.possible && lit) {
      for (const bank of this.living.fog) {
        if (!inView(bank)) continue;
        // A circle on the floor is twice as wide as high, as the picture is.
        const scale = (toScreen(bank.radius, -bank.radius).x * Math.SQRT2) / FOG_WIDTH;
        for (const swathe of [0, 1] as const) {
          const { x, y, density } = fogAt(bank, swathe, t);
          const at = toScreen(x, y);
          this.pools.fog
            .next()
            .setFrame("fog")
            .setPosition(at.x, at.y)
            .setScale(swathe ? -scale : scale, swathe ? scale * 0.75 : scale)
            .setTint(this.life?.fog ?? 0xffffff)
            .setAlpha(FOG_ALPHA * density)
            .setLighting(true);
        }
      }
      if (this.life?.air && !this.outdoors) this.air(this.life.air, middle, t);
      if (this.life?.breath && !this.outdoors) this.breathe(heroes, t);
    }
    for (const flyer of this.living.flyers) {
      if (inView(flyer) && (lit || this.outdoors)) this.drawFlyer(flyer, t);
    }
    for (const pool of Object.values(this.pools)) pool.done();
    return scurrying;
  }

  private drawCritter(critter: Critter, time: number, lit: boolean, tint: number): void {
    const { kind, seed } = critter.home;
    const { figure, size, beat, wide } = LOOKS[kind];
    const at = toScreen(critter.x, critter.y);
    const direction = compass(critter.heading);
    let step = beat && critter.moving ? Math.floor((time + (seed % 97)) / beat) % 2 : 0;
    if (kind === "frog") step = critter.leap > 0.1 && critter.leap < 0.9 ? 1 : 0;
    if (kind === "sparrow") step = critter.mood === "fleeing" ? step + 1 : 0;
    this.pools.shadows
      .next()
      .setFrame("shadow" satisfies AirFrame)
      .setPosition(at.x, at.y)
      .setScale(wide / AIR_CELL)
      // Fainter the higher it is.
      .setAlpha(critter.alpha / (1 + critter.z / 20))
      .setLighting(lit);
    const image = this.pools.critters.next().setFrame(`${figure}${direction}${step}`);
    fit(image, size)
      .setPosition(at.x, at.y - critter.z)
      .setTint(tint)
      .setAlpha(critter.alpha)
      .setLighting(lit);
  }

  private drawFlyer(flyer: Flyer, t: number): void {
    const { x, y, z } = flyerAt(flyer, t);
    const at = toScreen(x, y);
    if (flyer.frame === "firefly" || flyer.frame === "dust") {
      if (!this.possible) return;
      const dust = flyer.frame === "dust";
      const glow = isCalm()
        ? 0.6
        : Math.max(0, Math.sin(t * (dust ? 0.6 : 1.4) + flyer.phase)) ** 0.7;
      this.pools.lights
        .next()
        .setFrame("mote")
        .setPosition(at.x, at.y - z)
        .setScale((dust ? 5 : 9) / AIR_CELL)
        .setTint(flyer.tint)
        .setAlpha(dust ? 0.55 * glow : 0.15 + 0.75 * glow);
      return;
    }
    const beat = flyer.frame === "moth" ? 55 : 130;
    this.pools.flyers
      .next()
      .setFrame(Math.floor((t * 1000 + flyer.phase * 50) / beat) % 2 ? "moth1" : "moth0")
      .setPosition(at.x, at.y - z)
      .setScale((flyer.frame === "moth" ? 11 : 15) / AIR_CELL)
      .setRotation(0.5 * Math.sin(t * 1.9 + flyer.phase))
      .setTint(flyer.tint)
      .setAlpha(0.85);
  }

  /** Snow that sinks through the light, or spores that rise, each at its own pace. */
  private air({ many, fall, tint, size, alpha }: Air, middle: Point, t: number): void {
    const eye = toScreen(middle.x, middle.y);
    const wrap = (n: number, by: number): number => (((n % by) + by) % by) - by / 2;
    for (let i = 0; i < many; i++) {
      const [a, b] = [(i * 0.618) % 1, (i * 0.414) % 1];
      // Of the room, not of the screen: walking leaves them behind.
      const x = a * AIR_FIELD.x + 26 * Math.sin(t * 0.5 + i) + t * 9;
      const y = b * AIR_FIELD.y + t * fall * (0.7 + 0.6 * a);
      this.pools.lights
        .next()
        .setFrame("mote")
        .setPosition(eye.x + wrap(x - eye.x, AIR_FIELD.x), eye.y + wrap(y - eye.y, AIR_FIELD.y))
        .setScale((size[0] + (size[1] - size[0]) * b) / AIR_CELL)
        .setTint(tint)
        .setAlpha(alpha[0] + (alpha[1] - alpha[0]) * a);
    }
  }

  /** A small cloud before each mouth now and then; none from whoever lies on the floor. */
  private breathe(heroes: readonly Breather[], t: number): void {
    for (const hero of heroes) {
      const gone = hero.health > 0 ? breathAt(hero.slot, t) : undefined;
      if (gone === undefined) continue;
      const at = toScreen(hero.x, hero.y);
      this.pools.lights
        .next()
        .setFrame("mote")
        .setPosition(at.x + 6 + 12 * gone, at.y - MOUTH - 14 * gone)
        .setScale((12 + 30 * gone) / AIR_CELL)
        .setTint(0xdce8ff)
        .setAlpha(0.4 * Math.min(1, gone * 6) * (1 - gone));
    }
  }
}
