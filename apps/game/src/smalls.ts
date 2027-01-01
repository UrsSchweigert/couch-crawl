/**
 * The small things that fly, stick to somebody or lie about: rendered (tools/blender/smalls.py) and all
 * on one page, so that they go into the same draw call as the figures (oneBatch.ts). Each view that
 * shows some has a `Smalls` of its own; until the page is there it draws them in code as before.
 */
import type Phaser from "phaser";
import { FINAL_FLOOR, placeOf } from "@couch-crawl/sim";
import { fit, smallsPage, sprite } from "./art";
import { Pool } from "./imagePool";

/** They are small, and most are to be noticed: never darker than this in the dark. */
const LEAST_LIGHT = 0xa8a29c;

/** What fiends spit, by the place (`EffectFrame.place`): a spore, moss and peat, ice, and that as hot slag. */
const SPAT = ["Crypt", "Moss", "Ice", "Ice"] as const;
const SPAT_TINTS: Readonly<Partial<Record<number, number>>> = { 3: 0xff9a34 };
export const spatTint = (place: number): number => SPAT_TINTS[place] ?? 0xffffff;
/** Pictures of each as it tumbles, how many of them it shows in a flight, and how large it is. */
const SPAT_FRAMES = 4;
export const SPAT_TURNS = 9;
export const SPAT_SIZE = 1.15;

export const spatFrame = (place: number, step: number): string =>
  `spat${SPAT[place] ?? SPAT[0]}${step % SPAT_FRAMES}`;

/** The chest with gear as it has stood in the place: bare, overgrown or under snow; bare below the King. */
const CHESTS = ["strongbox", "strongboxMoss", "strongboxIce"] as const;

export const chestFrame = (level = 1): string =>
  (level < FINAL_FLOOR && CHESTS[placeOf(level)]) || CHESTS[0];

export interface SmallLook {
  depth: number;
  /** Radians, clockwise. */
  turn?: number;
  size?: number;
  /** Another size along the picture's own x, for what is seen from its end. */
  long?: number;
  alpha?: number;
  tint?: number;
}

export class Smalls {
  private pool: Pool | undefined;
  private page: string | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    /** The least light on them; none for what lies on the floor like anything else. */
    private readonly least = LEAST_LIGHT,
    /** Is told of every image once, as it is made; they are used again and hidden, never destroyed. */
    private readonly made?: (image: Phaser.GameObjects.Image) => void,
  ) {}

  /** Whether the pictures are there. Asks for them if not. */
  get ready(): boolean {
    this.page ??= smallsPage(this.scene);
    return this.page !== undefined;
  }

  /** Shows one until `done`. `x` and `y` on the screen are where its ground point goes. */
  put(frame: string, x: number, y: number, look: SmallLook): void {
    const page = this.page;
    if (!page) return;
    this.pool ??= new Pool(() => {
      const image = sprite(this.scene, frame, 0, 0, page);
      this.made?.(image);
      return image;
    });
    const { depth, turn = 0, size = 1, long = size, alpha = 1, tint = 0xffffff } = look;
    const image = fit(this.pool.next().setTexture(page, frame), size);
    image.scaleX *= long / size;
    image
      .setPosition(x, y)
      .setRotation(turn)
      .setDepth(depth)
      .setAlpha(alpha)
      .setTint(tint)
      .setTint2(this.least)
      .setLighting(this.lit());
  }

  /** After the last one of a frame. */
  done(): void {
    this.pool?.done();
  }
}
