/** Weapon and added armour of the heroes, each a layer over the figure in the same pose. */
import type Phaser from "phaser";
import { layerFrame, type Pose } from "./anim";
import { ATLAS, HERO_GLOW, fit, wornPage } from "./art";
import type { HeroFigure } from "./pages";
import type { Scenery } from "./scenery";

/** What pack.py adds to a weapon's frame: the armour that hides it in this pose. */
interface WeaponFrame {
  under?: readonly string[];
}

/** Above the figure (0) and its cloth (0.0001), below the next hero. */
const LOWER = 0.0002;
const UPPER = 0.0003;

export class HeroGear {
  private readonly images: Record<"w" | "a", Phaser.GameObjects.Image>[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly scenery: Scenery,
  ) {}

  /** For the next slot, whose figure this is. */
  add(body: Phaser.GameObjects.Image): void {
    const layer = (): Phaser.GameObjects.Image =>
      this.scenery.cloth("shade", HERO_GLOW, ATLAS).setVisible(false);
    const images = { w: layer(), a: layer() };
    this.images.push(images);
    this.scenery.dress(body, [images.w, images.a]);
  }

  hide(slot: number): void {
    const images = this.images[slot];
    images?.w.setVisible(false);
    images?.a.setVisible(false);
  }

  /** Once per frame, after the figure has been placed. */
  show(
    slot: number,
    figure: HeroFigure,
    [weapon, armour]: readonly [number, number],
    pose: Pose,
    { x, y, depth, alpha }: Phaser.GameObjects.Image,
  ): void {
    const images = this.images[slot];
    if (!images) return;
    const pages = {
      w: wornPage(this.scene, figure, "w", weapon),
      a: wornPage(this.scene, figure, "a", armour),
    };
    for (const part of ["w", "a"] as const) {
      const [image, page] = [images[part], pages[part]];
      // Without a page it lets go of the last one, which may be thrown away.
      if (!page) image.setTexture(ATLAS, "shade").setVisible(false);
      else {
        fit(image.setTexture(page, layerFrame(page, pose)))
          .setPosition(x, y)
          .setAlpha(alpha)
          .setVisible(true);
      }
    }
    const { under } = images.w.frame.customData as WeaponFrame;
    const hidden = !!pages.a && !!under?.includes(pages.a.slice(-2));
    images.w.setDepth(depth + (hidden ? LOWER : UPPER));
    images.a.setDepth(depth + (hidden ? UPPER : LOWER));
  }
}
