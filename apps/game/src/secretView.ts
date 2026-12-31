/** The things of a floor's secret, the witchfire once it is found, and the lines about it. */
import Phaser from "phaser";
import { RING_RADIUS, RING_TICKS, TICK_RATE, type Point, type Room } from "@couch-crawl/sim";
import type { SecretProgress, SecretRing } from "@couch-crawl/protocol";
import { band, pool } from "./effectsBrush";
import { fit, leaveSecrets, secretPage, sprite } from "./art";
import { FONT } from "./fonts";
import { Pool } from "./imagePool";
import { LITTER_DEPTH, STAIRS_DEPTH, STONE_TINT, UNLIT_ROOM_TINT, multiply } from "./scenery";
import {
  HEARTHS,
  type Flame,
  type Hearth,
  Kindling,
  LAMP_LIGHT,
  leastLight,
  type SecretThing,
  WITCH,
  flicker,
  motes,
  secretFrame,
  witchfire,
} from "./secretLooks";
import { SecretNews, chestLine, ringLine, secretLine } from "./secretText";
import { WALL_HALF, hidesHero } from "./seeThrough";
import { toScreen } from "./view";
import { EMBER, POOL, TONGUE, WITCH_LIGHT, makeWitchTexture } from "./witchTexture";
import { hide, write } from "./onPage";

/** Light on the floor: with the quest rings, under the figures and every warning (enemyView.ts). */
const FLOOR_DEPTH = -4.75;
const SIGN_DEPTH = 99990;
const LINE_DOWN = 70;
/** World units from the middle of the view beyond which nothing is drawn. */
const IN_VIEW = 480;
/** Real lights at once: as many as there are counting stones. The game has 16 in all. */
const MOST_LIGHTS = 4;
/** Stones lie in the floor, but their studs are to be counted also in the dark. */
const LEAST_LIGHT_STONE = 0x4c4642;
/** Warmer than rendered. */
const LAMP_GLASS = 0xffd08c;
/** How much of the light that shows the form of a lamp or chest is added. */
const SHAPE_ALPHA = 0.34;
const HIDING_ALPHA = 0.45;
/** Half the width of a lamp or chest and how far up the screen it reaches, as `hidesHero` counts. */
const HALF = 11;
const TALL = 80;
/** The pale stretch is two cells of the wall; it stands before the nearer one. */
const BEFORE_WALL = 11;

type Image = Phaser.GameObjects.Image;

export interface SecretSight {
  room: Room;
  progress: SecretProgress;
  broken: ReadonlySet<number>;
  own: Point | undefined;
}

export class SecretView {
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  /** The ring in which the party gathers. */
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly near: Phaser.GameObjects.Text;
  /** Pictures by what they are, and whether this frame shows them. */
  private readonly things = new Map<string, { image: Image; shown: boolean }>();
  private readonly pools: Readonly<Record<"shade" | "floor" | "air", Pool>>;
  private readonly lights: Phaser.GameObjects.Light[] = [];
  private lightsUsed = 0;
  private readonly fire = new Kindling();
  private readonly news = new SecretNews();
  private readonly panel = document.querySelector<HTMLElement>("#secrets")!;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    private readonly stand: (image: Image, on: boolean) => void,
  ) {
    makeWitchTexture(scene);
    const pool = (depth: number, blend: Phaser.BlendModes): Pool =>
      new Pool(() =>
        scene.add.image(0, 0, WITCH_LIGHT, "pool").setDepth(depth).setBlendMode(blend),
      );
    this.pools = {
      shade: pool(FLOOR_DEPTH - 0.01, Phaser.BlendModes.NORMAL),
      floor: pool(FLOOR_DEPTH, Phaser.BlendModes.ADD),
      // Over what is behind it also on snow, where added light would be lost.
      air: pool(0, Phaser.BlendModes.NORMAL),
    };
    this.light = scene.add
      .graphics()
      .setDepth(FLOOR_DEPTH + 0.01)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.near = scene.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "19px",
        color: "#f4ecd8",
        stroke: "#000000",
        strokeThickness: 4,
        align: "center",
        wordWrap: { width: 330 },
      })
      .setOrigin(0.5, 0)
      .setDepth(SIGN_DEPTH + 1)
      .setVisible(false);
  }

  /** Once per drawn frame; undefined while there is nothing to show. `middle`: of the view. */
  draw(sight: SecretSight | undefined, middle: Point, now: number): void {
    this.near.setVisible(false);
    this.light.clear();
    for (const thing of this.things.values()) thing.shown = false;
    this.lightsUsed = 0;
    const secret = sight?.room.secret;
    const level = sight?.room.level ?? 0;
    const found = sight?.progress.found ?? 0;
    const done = !!secret && (found & (1 << (level - 1))) !== 0;
    const line = sight
      ? this.news.line(
          level,
          found,
          sight.progress.beaten,
          !!secret && !done,
          now,
          sight.progress.hint,
          (sight.room.seed ?? 0) - level,
          sight.progress.ring,
        )
      : "";
    write(this.panel, line);
    hide(this.panel, line === "");
    if (sight && secret) this.secret(sight, secret, done, middle, now);
    for (const { image, shown } of this.things.values()) {
      if (shown) continue;
      image.setVisible(false);
      this.stand(image, false);
    }
    for (const pool of Object.values(this.pools)) pool.done();
    for (let i = this.lightsUsed; i < this.lights.length; i++) this.lights[i]!.setVisible(false);
    // Now that nothing shows them.
    if (sight) leaveSecrets(this.scene, level);
  }

  private secret(
    { room, progress, broken, own }: SecretSight,
    secret: NonNullable<Room["secret"]>,
    done: boolean,
    middle: Point,
    now: number,
  ): void {
    const level = room.level!;
    // Its fire burns as soon as it is solved, also while the ring waits for the party.
    const solved = done || progress.ring !== null;
    // With reduced motion the fire stands still.
    const t = this.calm.matches ? 4.2 : now / 1000;
    const burns = this.fire.next((room.seed ?? 0) * 16 + level, solved, now / 1000);
    const page = secretPage(this.scene, level);
    const seen = (at: Point): boolean =>
      Math.abs(at.x - middle.x) < IN_VIEW && Math.abs(at.y - middle.y) < IN_VIEW;
    const show = (key: string, thing: SecretThing, at: Point): Image | undefined =>
      page ? this.thing(key, page, secretFrame(level, thing), at) : undefined;
    const upright = (image: Image | undefined, at: Point): void => {
      if (!image) return;
      const hides = own && hidesHero(at, HALF, own, TALL);
      image
        .setDepth(at.x + at.y)
        .setAlpha(hides ? HIDING_ALPHA : 1)
        .setTint2(leastLight(level));
      this.stand(image, true);
    };
    const shape = (key: string, thing: SecretThing, at: Point, of: Image | undefined): void => {
      if (!this.lit()) return;
      show(key, thing, at)
        ?.setDepth(at.x + at.y + 0.0005)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setLighting(false)
        .setAlpha(SHAPE_ALPHA * (of?.alpha ?? 1));
    };
    const barrels = secret.containers.map((i) => room.containers[i]!);
    let parts: readonly Point[] = secret.kind === "barrels" ? barrels : secret.spots;
    const fallen = secret.kind === "wall" && (solved || progress.step > 0);
    if (secret.kind === "stones") {
      for (const [i, spot] of secret.spots.entries()) {
        if (!seen(spot)) continue;
        const dots = secret.order[i]! as 1 | 2 | 3 | 4;
        const trodden = solved || dots <= progress.step;
        const tint = this.lit() ? STONE_TINT : multiply(STONE_TINT, UNLIT_ROOM_TINT);
        show(`stone${i}`, `Stone${dots}`, spot)
          ?.setDepth(STAIRS_DEPTH)
          .setTint(tint)
          .setTint2(LEAST_LIGHT_STONE);
        // The slime gives a little light, much once it is trodden on in its turn.
        const pulse = 0.5 + 0.5 * Math.sin(t * 1.8 + dots);
        show(`glow${i}`, `Stone${dots}Glow`, spot)
          ?.setDepth(STAIRS_DEPTH + 0.01)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setLighting(false)
          .setAlpha(trodden ? 0.45 + 0.15 * pulse : 0.14 + 0.12 * pulse);
        if (trodden && !solved) {
          this.pool("floor", "pool", spot, 150, 0.4 + 0.1 * pulse);
          this.flames(spot, witchfire(HEARTHS.stone, t, i, 0.45, 0.5));
        }
        // In the order in which they are trodden.
        this.burn(spot, HEARTHS.stone, t, i, burns(dots - 1));
      }
    } else if (secret.kind === "lamps") {
      for (const [i, spot] of secret.spots.entries()) {
        if (!seen(spot)) continue;
        const tenths = solved ? 0 : progress.lit[i]!;
        const size = burns(i);
        const lamp = show(`lamp${i}`, "LampCold", spot);
        upright(lamp, spot);
        shape(`shape${i}`, "LampColdShape", spot, lamp);
        if (tenths > 0) this.flame(show, i, spot, tenths, t, lamp?.alpha ?? 1);
        // The glass shines by itself, whatever light falls on the lamp.
        const glass = solved && show(`flame${i}`, "LampWitch", spot);
        if (glass) {
          glass
            .setDepth(spot.x + spot.y + 0.001)
            .setLighting(false)
            .setTint(0xffffff)
            .setAlpha(size * 0.95 * (lamp?.alpha ?? 1));
        }
        this.burn(spot, HEARTHS.lamp, t, i, size);
      }
    } else if (secret.kind === "barrels") {
      // The barrels themselves are drawn with all others (lootView.ts).
      secret.containers.forEach((container, i) => {
        const at = barrels[i]!;
        if (!seen(at)) return;
        if (!solved) this.flames(at, motes(t, i, broken.has(container) ? 2 : 4, 30, 80));
        this.burn(at, HEARTHS.barrel, t, i, burns(i));
      });
      parts = barrels.filter((_, i) => !broken.has(secret.containers[i]!));
    } else {
      const wall = secret.spots[0]!;
      if (fallen) {
        const chest = secret.chest!;
        parts = [chest];
        show("wall", "Rubble", wall)
          ?.setDepth(LITTER_DEPTH + 0.01)
          .setAlpha(1)
          .setTint2(0);
        const box = show("chest", solved ? "ChestOpen" : "Chest", chest);
        upright(box, chest);
        if (!solved) shape("shape", "ChestShape", chest, box);
        if (!solved) this.flames(chest, motes(t, 3, 4, 26, 60));
        this.burn(chest, HEARTHS.chest, t, 0, burns(0));
      } else {
        const hides = own && hidesHero(wall, WALL_HALF * 2, own);
        show("wall", "Wall", wall)
          ?.setDepth(wall.x + wall.y + BEFORE_WALL)
          .setAlpha(hides ? HIDING_ALPHA : 1)
          .setTint2(leastLight(level));
        if (seen(wall)) this.dust(wall, t);
        // In front of the wall, where one can stand.
        parts = [{ x: wall.x + room.tile, y: wall.y }];
      }
    }
    if (!done && progress.ring) this.ring(secret.chamber, progress.ring, t);
    if (solved || !own) return;
    const near = secretLine(secret.kind, parts, own);
    if (!near) return;
    const at = toScreen(near.at.x, near.at.y);
    this.near
      .setText(fallen ? chestLine() : near.text)
      .setPosition(at.x, at.y + LINE_DOWN)
      .setVisible(true);
  }

  /** Light on the floor round the chamber's middle, that fills once enough of the party are in it. */
  private ring(at: Point, ring: SecretRing, t: number): void {
    const [inside, needed, tenths] = ring;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
    const whole = { from: 0, to: Math.PI * 2, steps: 48 };
    const g = this.light;
    pool(g, at, RING_RADIUS, WITCH.light, 0.3 + 0.1 * pulse);
    band(g, at, { ...whole, inner: RING_RADIUS - 12, outer: RING_RADIUS }, WITCH.body, 0, 0.75);
    band(g, at, { ...whole, inner: RING_RADIUS, outer: RING_RADIUS + 9 }, WITCH.body, 0.75, 0);
    const share = Math.min(1, (tenths * TICK_RATE) / 10 / RING_TICKS);
    const from = -Math.PI * 0.75;
    const filled = { from, to: from + share * Math.PI * 2, steps: 48 };
    if (inside >= needed)
      band(g, at, { ...filled, inner: RING_RADIUS - 5, outer: RING_RADIUS + 1 }, WITCH.heart, 1, 1);
    this.shine(at, WITCH.light, 220, 1.2 + 0.4 * pulse, 60);
    const { x, y } = toScreen(at.x, at.y);
    this.near
      .setText(ringLine(ring))
      .setPosition(x, y + RING_RADIUS * Math.SQRT2 + 14)
      .setVisible(true);
  }

  private thing(key: string, page: string, frame: string, at: Point): Image {
    let thing = this.things.get(key);
    if (!thing)
      this.things.set(key, (thing = { image: sprite(this.scene, frame, 0, 0, page), shown: true }));
    thing.shown = true;
    const { x, y } = toScreen(at.x, at.y);
    return fit(thing.image.setTexture(page, frame))
      .setPosition(x, y)
      .setLighting(this.lit())
      .setVisible(true);
  }

  /** A lamp that somebody lit: its flame, light and sparks go down with the time it has left. */
  private flame(
    show: (key: string, thing: SecretThing, at: Point) => Image | undefined,
    index: number,
    at: Point,
    tenths: number,
    t: number,
    /** The lamp's own: it is see-through where it hides the hero. */
    through: number,
  ): void {
    const left = Math.min(1, tenths / 10);
    // In its last seconds it gutters.
    const bright =
      (0.3 + 0.7 * left) * (tenths <= 3 ? 0.8 + 0.2 * Math.sin(t * 16) : flicker(t, index));
    show(`flame${index}`, "LampLit", at)
      ?.setDepth(at.x + at.y + 0.001)
      .setLighting(false)
      .setTint(LAMP_GLASS)
      .setAlpha(Math.min(1, bright) * through);
    this.pool("floor", "warm", at, 120 + 130 * left, 0.45 * bright);
    this.shine(at, LAMP_LIGHT, 120 + 90 * left, 1.5 * bright, 90);
    const sparks = motes(t * 2, index, Math.ceil(5 * left), 9, 44);
    this.flames(at, sparks, "spark", 56);
  }

  /** Witchfire, and its light on the floor and on what stands near it. */
  private burn(at: Point, hearth: Hearth, t: number, seed: number, size: number): void {
    if (size <= 0) return;
    const light = flicker(t, seed) * size;
    this.pool("shade", "shade", at, hearth.rx * 2 + 90, 0.35 * size);
    this.pool("floor", "pool", at, hearth.rx * 2 + 150, 0.36 * light);
    this.shine(at, WITCH.light, 175, 1.9 * light, 60 + hearth.up);
    this.flames(at, witchfire(hearth, t, seed, size, this.lit() ? 1 : 0.5));
  }

  private flames(at: Point, flames: readonly Flame[], dot = "ember", up = 0): void {
    const { x, y } = toScreen(at.x, at.y);
    for (const flame of flames) {
      const tongue = flame.frame !== "ember";
      const [wide, tall] = tongue
        ? [TONGUE.width * 0.6, TONGUE.height - 20]
        : [EMBER * 0.5, EMBER * 0.5];
      this.pools.air
        .next()
        .setTexture(WITCH_LIGHT, tongue ? flame.frame : dot)
        .setOrigin(0.5, tongue ? 1 - 8 / TONGUE.height : 0.5)
        .setPosition(x + flame.x, y + flame.y - up)
        .setScale(flame.wide / wide, flame.tall / tall)
        .setFlipX(flame.flip)
        .setRotation(flame.lean)
        .setAlpha(Math.max(0, Math.min(1, flame.alpha)))
        .setDepth(at.x + at.y + flame.near + 0.01);
    }
  }

  /** It trickles from the joints of the hollow wall. */
  private dust(at: Point, t: number): void {
    for (let i = 0; i < 7; i++) {
      const fall = (t / 1.3 + i / 7) % 1;
      const along = (((i * 37) % 10) / 10 - 0.45) * 34;
      const from = toScreen(at.x + 5, at.y + along);
      this.pools.air
        .next()
        .setTexture(WITCH_LIGHT, "dust")
        .setOrigin(0.5)
        .setPosition(from.x, from.y - 62 + 60 * fall * fall)
        .setScale(6 / EMBER, 9 / EMBER)
        .setFlipX(false)
        .setRotation(0)
        .setAlpha(0.8 * (1 - fall))
        .setDepth(at.x + at.y + BEFORE_WALL + 0.01);
    }
  }

  private pool(
    layer: "shade" | "floor",
    frame: string,
    at: Point,
    wide: number,
    alpha: number,
  ): void {
    const { x, y } = toScreen(at.x, at.y);
    this.pools[layer]
      .next()
      .setTexture(WITCH_LIGHT, frame)
      .setPosition(x, y)
      .setScale(wide / POOL.width)
      .setAlpha(Math.min(1, alpha));
  }

  /** A real light, as torches have; there is none without WebGL. */
  private shine(at: Point, color: number, radius: number, intensity: number, height: number): void {
    if (!this.lit() || this.lightsUsed >= MOST_LIGHTS) return;
    const light = (this.lights[this.lightsUsed++] ??= this.scene.lights.addLight());
    const { x, y } = toScreen(at.x, at.y);
    light.setPosition(x, y).setRadius(radius).setColor(color).setIntensity(intensity);
    light.setVisible(true).z = height;
  }
}
