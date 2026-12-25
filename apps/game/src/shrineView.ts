/** The shrines of a floor, the auras of those who took one, and the lines about them. */
import Phaser from "phaser";
import { Shrine, type Point, type Room } from "@couch-crawl/sim";
import type { HeroClassValue } from "@couch-crawl/protocol";
import { fit, shrinePage, sprite } from "./art";
import { FONT } from "./fonts";
import { hidesHero } from "./seeThrough";
import { AURA_REACH, SHRINE_LOOKS, SHRINE_SPARKS, auraState, pulse, sparksOf } from "./shrineLooks";
import { SHRINE_LIGHT, SIGN, SPARK_CELL, makeShrineTexture, signOf } from "./shrineTexture";
import { boonLine, isEbbing, nearLine } from "./shrineText";
import { toScreen } from "./view";

/** With the quest rings, under the figures and under every warning (enemyView.ts). */
const FLOOR_DEPTH = -4.7;
/** Over the figures, under the effects of a fight. */
const AIR_DEPTH = 40000;
const SIGN_DEPTH = 99990;
const NEAR = 120;
/** Never quite dark: they have to be found. A spent one may be overlooked. */
const LEAST_LIGHT = 0x8a8680;
const LEAST_LIGHT_SPENT = 0x3c3a38;
/** Under each light, or it would be lost on snow. */
const SHADE = 0x120e14;
/** World units from the middle of the view beyond which nothing is drawn. */
const IN_VIEW = 480;
const HIDING_ALPHA = 0.5;
/** Half the width of a shrine and how far up the screen it reaches, as `hidesHero` counts. */
const HALF = 12;
const TALL = 70;

type Image = Phaser.GameObjects.Image;

export interface ShrineSight {
  room: Room;
  /** How many of the floor's places have one, and one bit for each that has been taken. */
  count: number;
  used: number;
  /** The own hero, if there is one: where it is and what it has. */
  own: (Point & { heroClass: HeroClassValue; shrine: number; ticks: number }) | undefined;
  /**
   * Who shows an aura. `ebb`: 4 or, near its end, less (shrineLooks.ts); `lift`: screen pixels the
   * feet are above the floor, on stairs.
   */
  auras: readonly (Point & {
    slot: number;
    type: number;
    ebb: number;
    own: boolean;
    lift: number;
  })[];
}

/** Images of the one texture, used again in every frame. */
class Pool {
  private readonly images: Image[] = [];
  private used = 0;
  private shown = 0;

  constructor(private readonly make: () => Image) {}

  next(): Image {
    return (this.images[this.used++] ??= this.make()).setVisible(true);
  }

  done(): void {
    for (let i = this.used; i < this.shown; i++) this.images[i]!.setVisible(false);
    this.shown = this.used;
    this.used = 0;
  }
}

export class ShrineView {
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly near: Phaser.GameObjects.Text;
  private readonly panel = document.querySelector<HTMLElement>("#boon")!;
  /** The figures, and their light by itself, by place. */
  private readonly figures: { body: Image; glow: Image }[] = [];
  private readonly pools: Readonly<Record<"shade" | "floor" | "air", Pool>>;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    private readonly stand: (image: Image, on: boolean) => void,
    /** Without WebGL there is no tint: each type gets a texture in its own colour. */
    private readonly possible: boolean,
  ) {
    if (possible) makeShrineTexture(scene);
    else {
      for (const [type, { tint }] of Object.entries(SHRINE_LOOKS)) {
        makeShrineTexture(scene, SHRINE_LIGHT + type, tint);
      }
    }
    const pool = (depth: number, blend: Phaser.BlendModes): Pool =>
      new Pool(() =>
        scene.add
          .image(0, 0, SHRINE_LIGHT + (possible ? "" : Shrine.Hare), "pool")
          .setDepth(depth)
          .setBlendMode(blend),
      );
    this.pools = {
      shade: pool(FLOOR_DEPTH - 0.01, Phaser.BlendModes.NORMAL),
      floor: pool(FLOOR_DEPTH, Phaser.BlendModes.ADD),
      air: pool(AIR_DEPTH, Phaser.BlendModes.ADD),
    };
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
  draw(sight: ShrineSight | undefined, middle: Point, now: number): void {
    this.near.setVisible(false);
    const own = sight?.own;
    const line = own ? boonLine(own.shrine, own.heroClass, own.ticks) : "";
    this.panel.hidden = !line;
    if (this.panel.textContent !== line) this.panel.textContent = line;
    this.panel.classList.toggle("ebbing", !!own && isEbbing(own.shrine, own.ticks));
    const t = now / 1000;
    const inView = (at: Point): boolean =>
      Math.abs(at.x - middle.x) < IN_VIEW && Math.abs(at.y - middle.y) < IN_VIEW;
    const shrines = (sight?.room.shrines ?? []).slice(0, sight?.count ?? 0);
    const page = shrines.length > 0 ? shrinePage(this.scene) : undefined;
    this.figures.forEach(({ body, glow }, i) => {
      if (page && shrines[i] && inView(shrines[i])) return;
      body.setVisible(false);
      glow.setVisible(false);
      this.stand(body, false);
    });
    for (const [i, shrine] of shrines.entries()) {
      if (!inView(shrine)) continue;
      const taken = (sight!.used & (1 << i)) !== 0;
      const close = !!own && !taken && Math.hypot(shrine.x - own.x, shrine.y - own.y) <= NEAR;
      if (page) this.figure(i, shrine, taken, page, own, t);
      if (!taken) this.shine(i, shrine, close, t);
      if (!close) continue;
      const { x, y } = toScreen(shrine.x, shrine.y);
      this.near
        .setText(nearLine(shrine.type, own.heroClass, { type: own.shrine, ticks: own.ticks }))
        .setPosition(x, y + 46)
        .setVisible(true);
    }
    for (const aura of sight?.auras ?? []) if (inView(aura)) this.aura(aura, t);
    for (const pool of Object.values(this.pools)) pool.done();
  }

  private figure(
    index: number,
    at: Point & { type: number },
    taken: boolean,
    page: string,
    own: Point | undefined,
    t: number,
  ): void {
    const look = SHRINE_LOOKS[at.type];
    if (!look) return;
    const { x, y } = toScreen(at.x, at.y);
    const depth = at.x + at.y;
    const alpha = own && hidesHero(at, HALF, own, TALL) ? HIDING_ALPHA : 1;
    const { body, glow } = (this.figures[index] ??= {
      body: sprite(this.scene, look.frame, 0, 0, page),
      glow: sprite(this.scene, `${look.frame}Glow`, 0, 0, page).setBlendMode(Phaser.BlendModes.ADD),
    });
    fit(body.setTexture(page, taken ? `${look.frame}Spent` : look.frame))
      .setPosition(x, y)
      .setDepth(depth)
      .setAlpha(alpha)
      .setTint2(taken ? LEAST_LIGHT_SPENT : LEAST_LIGHT)
      .setLighting(this.lit())
      .setVisible(true);
    this.stand(body, true);
    glow.setVisible(!taken);
    if (taken) return;
    fit(glow.setTexture(page, `${look.frame}Glow`))
      .setPosition(x, y)
      .setDepth(depth + 0.0001)
      .setAlpha(alpha * (0.25 + 0.75 * pulse(t + index * 0.37, look.beat)) * (look.glow ?? 1));
  }

  /** The light round a waiting shrine: on the floor, about it and in the air. */
  private shine(index: number, at: Point & { type: number }, close: boolean, t: number): void {
    const look = SHRINE_LOOKS[at.type];
    if (!look) return;
    const { x, y } = toScreen(at.x, at.y);
    const beat = pulse(t + index * 0.37, look.beat);
    const glow = look.glow ?? 1;
    this.light("shade", "pool", at.type, x, y, 190, SHADE, 0.5);
    this.light(
      "floor",
      "pool",
      at.type,
      x,
      y,
      210 + 26 * beat,
      look.tint,
      ((close ? 0.5 : 0.34) + 0.22 * beat) * glow,
    );
    // Round, not lying: twice as high as the pool on the floor.
    const { x: aside, up } = look.light;
    this.light(
      "air",
      "pool",
      at.type,
      x + aside,
      y - up,
      96 + 20 * beat,
      look.tint,
      (0.16 + 0.24 * beat) * glow,
      2,
    );
    this.sparks(
      at.type,
      x,
      y,
      SHRINE_SPARKS,
      index + 20,
      t,
      1,
      Math.sqrt(glow),
      look.tint,
      [58, 96],
    );
  }

  /** At a hero's feet: a pool of light, the sign of the boon on the floor, and its particles. */
  private aura(aura: ShrineSight["auras"][number], t: number): void {
    const look = SHRINE_LOOKS[aura.type];
    if (!look) return;
    const at = toScreen(aura.x, aura.y);
    const [x, y] = [at.x, at.y - aura.lift];
    const state = auraState(aura.ebb, t, aura.own, this.lit() ? 1 : 0.5, this.calm.matches);
    const alpha = state.alpha * (look.aura ?? 1);
    const beat = pulse(t + aura.slot * 0.41, look.beat);
    const wide = AURA_REACH * 2 * state.size;
    this.light("shade", "pool", aura.type, x, y, wide * 1.25, SHADE, 0.6 * alpha);
    this.light(
      "floor",
      "pool",
      aura.type,
      x,
      y,
      wide * (1.3 + 0.12 * beat),
      look.tint,
      (0.3 + 0.25 * beat) * alpha,
    );
    this.light(
      "floor",
      signOf(aura.type),
      aura.type,
      x,
      y,
      wide * (0.97 + 0.05 * beat),
      look.tint,
      (0.55 + 0.45 * beat) * alpha,
    );
    this.sparks(aura.type, x, y, state.sparks, aura.slot, t, state.size, alpha, look.tint);
  }

  private light(
    pool: keyof ShrineView["pools"],
    frame: string,
    type: number,
    x: number,
    y: number,
    wide: number,
    tint: number,
    alpha: number,
    tall = 1,
  ): void {
    if (!this.possible && frame === "pool") return;
    const scale = wide / SIGN.width;
    this.pools[pool]
      .next()
      .setTexture(this.possible ? SHRINE_LIGHT : SHRINE_LIGHT + type, frame)
      .setPosition(x, y)
      .setScale(scale, scale * tall)
      .setRotation(0)
      .setTint(tint)
      .setAlpha(Math.min(alpha, 1));
  }

  private sparks(
    type: number,
    x: number,
    y: number,
    count: number,
    seed: number,
    t: number,
    size: number,
    alpha: number,
    tint: number,
    [reach, tall]: readonly [number, number] = [AURA_REACH, 64],
  ): void {
    for (const spark of sparksOf(type, t, count, seed, reach * size, tall * size)) {
      this.pools[spark.front ? "air" : "floor"]
        .next()
        .setTexture(this.possible ? SHRINE_LIGHT : SHRINE_LIGHT + type, spark.frame)
        .setPosition(x + spark.x, y + spark.y)
        .setScale(spark.size / SPARK_CELL)
        .setRotation(spark.turn)
        .setTint(tint)
        .setAlpha(spark.alpha * alpha);
    }
  }
}
