/**
 * The shadows figures cast: the figure's own picture, black and laid flat on the floor from its
 * feet, away from the nearest fires or, on floor 0, from the sun. Which way, how long and how dark
 * is worked out by plain functions; CastShadows at the end draws them with pooled images. Phaser is
 * imported for its types only, so the rest is tested in Node.
 */
import type Phaser from "phaser";
import type { Point, Room } from "@couch-crawl/sim";
import { VIEW_SCALE } from "./view";

/** At most this many shadows per figure. */
export const MOST_CASTS = 2;
/** Pixels along the floor per world unit. Seen at 30 degrees, across the screen they stay true. */
const FLOOR_PIXELS = VIEW_SCALE * Math.SQRT2;
/** An upright pixel on screen is this much of its true height: the cosine of 30 degrees. */
const UPRIGHT = Math.cos(Math.PI / 6);
/** Closer than this to a fire, in world units, its direction swings about: the shadow is faint. */
const TOO_NEAR = 8;
const FIRE_ALPHA = 0.95;
/** Lengths are along the floor, per unit of the figure's height. */
const SHORTEST = 0.9;
const LONGEST = 2;
/** With no fire near. It gives way as the light of a fire grows. */
const DIM = { length: 0.6, alpha: 0.45 };
/** The way shadows fall without a fire, on the floor as seen: the scenery's (pack.py, cast()). */
const SUN_WAY = { x: 44, y: 60 };
const SUN = { length: 1.5, alpha: 0.45 };
/** Milliseconds for a shadow to come or go for the most part. */
const EASE_MS = 110;
/** World units in one frame that nobody walks: it is another figure, or it was moved. */
const JUMP = 24;
/** The edge-on shadow would turn over here; it does so only once it is past by this much. */
const TURN = 0.15;
const GONE = 0.01;
/** The far end of a shadow is this much of its foot's darkness, as its edge would be softer. */
const FAR_END = 0.5;

/** A shadow on the floor. */
export interface Cast {
  /** Unit direction it falls in, in pixels along the floor: x across the screen, y towards the viewer. */
  x: number;
  y: number;
  /** Per unit of the figure's height. */
  length: number;
  alpha: number;
}

/** A flame, in world units; `reach` is how far it throws shadows. */
export interface Flame extends Point {
  reach: number;
}

/** The parts of a room that matter to shadows. */
export type Ground = Pick<Room, "columns" | "rows" | "tile" | "solid" | "slag">;

const sunWay = Math.hypot(SUN_WAY.x, SUN_WAY.y);
const WAY = { x: SUN_WAY.x / sunWay, y: SUN_WAY.y / sunWay };

/** The one long shadow of floor 0. */
export const sunCast = (): Cast => ({ ...WAY, ...SUN });

/** The short soft one where no fire is near; `brightest` is the alpha of the darkest other. */
export const dimCast = (brightest: number): Cast => ({
  ...WAY,
  length: DIM.length,
  alpha: DIM.alpha * Math.max(0, 1 - brightest / DIM.alpha),
});

/** The shadow a fire throws from a figure's feet: longer and fainter with distance, then none. */
export function fireCast(feet: Point, fire: Flame): Cast {
  const [dx, dy] = [feet.x - fire.x, feet.y - fire.y];
  const away = Math.hypot(dx, dy);
  if (away === 0) return { ...WAY, length: SHORTEST, alpha: 0 };
  const part = Math.min(away / fire.reach, 1);
  return {
    x: (dx - dy) / Math.SQRT2 / away,
    y: (dx + dy) / Math.SQRT2 / away,
    length: SHORTEST + (LONGEST - SHORTEST) * part,
    alpha: FIRE_ALPHA * (1 - part * part) * Math.min(away / TOO_NEAR, 1),
  };
}

function isSolid(ground: Ground, x: number, y: number): boolean {
  const column = Math.floor(x / ground.tile);
  const row = Math.floor(y / ground.tile);
  if (column < 0 || row < 0 || column >= ground.columns || row >= ground.rows) return false;
  const cell = row * ground.columns + column;
  // Melt lies as low as the floor.
  return !!ground.solid[cell] && !ground.slag?.[cell];
}

/** World units from a place, in a unit direction, to the first wall or shut door; at most `most`. */
export function clearWay(ground: Ground, from: Point, way: Point, most: number): number {
  const step = ground.tile / 10;
  // Nothing about the cell the figure itself stands in: a door may shut on it.
  for (let at = step; at < most; at += step) {
    if (isSolid(ground, from.x + way.x * at, from.y + way.y * at)) return at - step;
  }
  return most;
}

/** Whether a fire shines on a place. A torch's own wall does not count. */
export function shinesOn(ground: Ground, fire: Point, at: Point): boolean {
  const [dx, dy] = [fire.x - at.x, fire.y - at.y];
  const away = Math.hypot(dx, dy);
  const most = away - ground.tile;
  if (most <= 0) return true;
  return clearWay(ground, at, { x: dx / away, y: dy / away }, most) >= most;
}

/** The longest a shadow may be before it would come out on the far side of a wall. */
export function lengthWithin(ground: Ground, feet: Point, cast: Cast, height: number): number {
  // Height in world units; as far as the middle of the wall, whose picture covers the rest.
  const full = height * cast.length;
  const way = { x: (cast.x + cast.y) / Math.SQRT2, y: (cast.y - cast.x) / Math.SQRT2 };
  const clear = clearWay(ground, feet, way, full);
  return clear >= full ? cast.length : Math.min(full, clear + ground.tile / 2) / height;
}

/**
 * Where a pixel of the picture lands on screen, as two vectors from the feet: for one pixel to its
 * right, and for one up. The picture lies on the floor at right angles to the light. `turned` keeps
 * right and left as they are while the shadow falls away from the viewer.
 */
export function lay(cast: Cast, turned: boolean): { right: Point; up: Point } {
  const side = turned ? -1 : 1;
  const long = cast.length / UPRIGHT;
  return {
    right: { x: side * cast.y, y: (side * -cast.x) / 2 },
    up: { x: cast.x * long, y: (cast.y * long) / 2 },
  };
}

const DIM_SOURCE = -1;
const NONE = -2;

/** One of a figure's shadows over time. */
export interface Slot {
  /** Index of the fire, or one of the above. */
  source: number;
  turned: boolean;
  cast: Cast;
}

export const newSlots = (): Slot[] =>
  Array.from({ length: MOST_CASTS }, () => ({
    source: NONE,
    turned: false,
    cast: { ...WAY, length: 0, alpha: 0 },
  }));

/**
 * Moves a figure's shadows on by `ms`: they follow their fires, and fade out before they change to
 * another. With `at once` they are where they belong right away. `flames` undefined: under the sun.
 */
export function moveSlots(
  slots: readonly Slot[],
  feet: Point,
  height: number,
  ground: Ground,
  flames: readonly Flame[] | undefined,
  ms: number,
  atOnce: boolean,
): void {
  const wanted: { source: number; cast: Cast }[] = [];
  if (flames) {
    flames.forEach((flame, source) => {
      if (Math.abs(flame.x - feet.x) > flame.reach || Math.abs(flame.y - feet.y) > flame.reach)
        return;
      const cast = fireCast(feet, flame);
      if (cast.alpha > GONE && shinesOn(ground, flame, feet)) wanted.push({ source, cast });
    });
    wanted.sort((a, b) => b.cast.alpha - a.cast.alpha);
    const dim = dimCast(wanted[0]?.cast.alpha ?? 0);
    // Last: it never takes the place of a second fire.
    if (dim.alpha > GONE) wanted.push({ source: DIM_SOURCE, cast: dim });
    wanted.length = Math.min(wanted.length, MOST_CASTS);
  } else wanted.push({ source: DIM_SOURCE, cast: sunCast() });

  if (atOnce) for (const slot of slots) slot.source = NONE;
  const part = atOnce ? 1 : 1 - Math.exp(-ms / EASE_MS);
  const isTurned = (cast: Cast): boolean => cast.y < 0;
  for (const slot of slots) {
    const { cast } = slot;
    let want = wanted.find(({ source }) => source === slot.source)?.cast;
    if (!want && (slot.source === NONE || cast.alpha < GONE)) {
      const free = wanted.find(({ source }) => slots.every((other) => other.source !== source));
      slot.source = free?.source ?? NONE;
      cast.alpha = 0;
      if (!free) continue;
      want = free.cast;
      slot.turned = isTurned(want);
      cast.length = lengthWithin(ground, feet, want, height);
    }
    // Where its fire is now, even while it fades because of a wall or a nearer fire.
    const flame = flames?.[slot.source];
    const now = want ?? (flame ? fireCast(feet, flame) : cast);
    cast.x = now.x;
    cast.y = now.y;
    let alpha = want?.alpha ?? 0;
    if (Math.abs(now.y) > TURN && isTurned(now) !== slot.turned) {
      // Out before it turns over.
      if (cast.alpha < GONE) slot.turned = isTurned(now);
      else alpha = 0;
    }
    cast.alpha += (alpha - cast.alpha) * part;
    cast.length += (lengthWithin(ground, feet, now, height) - cast.length) * part;
  }
}

type Matrix = ReturnType<typeof lay>;

/** What is used of Phaser's node that works out the corners of an image. */
interface Transformer {
  quad: Float32Array;
  run(
    context: unknown,
    image: Phaser.GameObjects.Image,
    texturer: { uvSource: Point; frameWidth: number; frameHeight: number },
    ...rest: unknown[]
  ): void;
}

/**
 * Lays a picture flat. Images can turn and stretch but not slant, so this moves the corners that
 * Phaser has worked out; everything else, and the batch it is drawn in, stays the same.
 */
class Slant {
  readonly name = "SlantedShadow";
  readonly quad = new Float32Array(8);
  readonly laid = new WeakMap<Phaser.GameObjects.Image, Matrix>();

  constructor(private readonly plain: Transformer) {}

  run(...args: Parameters<Transformer["run"]>): void {
    this.plain.run(...args);
    const [, image, { uvSource, frameWidth, frameHeight }] = args;
    const from = this.plain.quad;
    const laid = this.laid.get(image);
    if (!laid || !frameWidth || !frameHeight) return void this.quad.set(from);
    // Corners: top left, bottom left, bottom right, top right.
    const ax = (from[4]! - from[2]!) / frameWidth;
    const ay = (from[5]! - from[3]!) / frameWidth;
    const bx = (from[2]! - from[0]!) / frameHeight;
    const by = (from[3]! - from[1]!) / frameHeight;
    const left = uvSource.x - image.displayOriginX;
    const top = uvSource.y - image.displayOriginY;
    const footX = from[0]! - left * ax - top * bx;
    const footY = from[1]! - left * ay - top * by;
    const { right, up } = laid;
    for (let i = 0; i < 4; i++) {
      const u = left + (i > 1 ? frameWidth : 0);
      const v = -(top + (i === 1 || i === 2 ? frameHeight : 0));
      const x = u * right.x + v * up.x;
      const y = u * right.y + v * up.y;
      this.quad[i * 2] = footX + x * ax + y * bx;
      this.quad[i * 2 + 1] = footY + x * ay + y * by;
    }
  }
}

interface Shadowed {
  images: Phaser.GameObjects.Image[];
  slots: Slot[];
  feet: Point;
  shown: boolean;
}

/** Draws the shadows of all figures. Without WebGL there are none. */
export class CastShadows {
  private readonly figures = new Map<Phaser.GameObjects.Image, Shadowed>();
  private ground: Ground | undefined;
  private flames: readonly Flame[] | undefined;
  private slant: Slant | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
    /** A page that is always there, and a picture on it: other pages may go while nothing shows. */
    private readonly rest: { page: string; frame: string },
  ) {}

  /** Another floor. Without `flames` it lies under the sun. */
  enter(ground: Ground, flames: readonly Flame[] | undefined): void {
    this.ground = ground;
    this.flames = flames;
    for (const shadowed of this.figures.values()) this.hide(shadowed);
  }

  /** Once per frame for each figure, after it has been placed. */
  follow(
    figure: Phaser.GameObjects.Image,
    lit: boolean,
    /** Drawn over the figure, on the same canvas and at the same place. */
    layers: readonly Phaser.GameObjects.Image[] = [],
  ): void {
    let shadowed = this.figures.get(figure);
    const view = this.scene.cameras.main.worldView;
    const inView =
      figure.x > view.x - 200 &&
      figure.x < view.right + 200 &&
      figure.y > view.y - 200 &&
      figure.y < view.bottom + 200;
    if (!figure.visible || !inView || !this.ground) {
      if (shadowed?.shown) this.hide(shadowed);
      return;
    }
    if (!shadowed) {
      shadowed = { images: [], slots: newSlots(), feet: { x: 0, y: 0 }, shown: false };
      this.figures.set(figure, shadowed);
    }
    const { frame, scaleX: scale } = figure;
    const x = figure.y / VIEW_SCALE + figure.x / VIEW_SCALE / 2;
    const y = figure.y / VIEW_SCALE - figure.x / VIEW_SCALE / 2;
    const jumped = Math.hypot(x - shadowed.feet.x, y - shadowed.feet.y) > JUMP;
    const atOnce = !shadowed.shown || jumped;
    shadowed.feet = { x, y };
    shadowed.shown = true;
    const tall = Math.max(8, (figure.displayOriginY - frame.y) * scale);
    const height = tall / UPRIGHT / FLOOR_PIXELS;
    const ms = this.scene.game.loop.delta;
    moveSlots(shadowed.slots, shadowed.feet, height, this.ground, this.flames, ms, atOnce);
    shadowed.slots.forEach(({ cast, turned }, i) => {
      const alpha = cast.alpha * figure.alpha;
      [figure, ...layers].forEach((part, n) => {
        const at = n * MOST_CASTS + i;
        if (!part.visible) return void this.rests(shadowed.images[at]);
        if (alpha < GONE) return void shadowed.images[at]?.setVisible(false);
        const image = (shadowed.images[at] ??= this.image());
        if (image.frame !== part.frame) image.setTexture(part.texture.key, part.frame.name);
        image
          .setOrigin(figure.originX, figure.originY)
          .setPosition(figure.x, figure.y)
          .setScale(part.scaleX)
          .setLighting(lit)
          .setAlpha(alpha * FAR_END, alpha * FAR_END, alpha, alpha)
          .setVisible(true);
        this.slant?.laid.set(image, lay(cast, turned));
      });
    });
  }

  /** For a picture that is gone, or casts none any longer. */
  forget(figure: Phaser.GameObjects.Image): void {
    // Not for ... of here and in hide(): the second shadow may be there without the first.
    this.figures.get(figure)?.images.forEach((image) => image.destroy());
    this.figures.delete(figure);
  }

  private hide(shadowed: Shadowed): void {
    shadowed.shown = false;
    shadowed.images.forEach((image) => this.rests(image));
  }

  /** Hides a shadow, and lets go of its picture, whose page may be thrown away. */
  private rests(image: Phaser.GameObjects.Image | undefined): void {
    image?.setVisible(false).setTexture(this.rest.page, this.rest.frame);
  }

  private image(): Phaser.GameObjects.Image {
    const image = this.scene.add
      .image(0, 0, this.rest.page, this.rest.frame)
      .setDepth(this.depth)
      .setTint(0x000000);
    const nodes = image.defaultRenderNodes as Record<string, unknown>;
    this.slant ??= new Slant(nodes["Transformer"] as Transformer);
    return image.setRenderNodeRole(
      "Transformer",
      this.slant as unknown as Phaser.Renderer.WebGL.RenderNodes.RenderNode,
    );
  }
}
