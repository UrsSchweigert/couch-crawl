/** The host of a kick-off: a see-through figure in the clothes of the village, that floats a little. */
import type Phaser from "phaser";
import type { Point } from "@couch-crawl/sim";
import { facing } from "./anim";
import { fit, hostPage } from "./art";
import type { Scenery } from "./scenery";
import { toScreen } from "./view";

const ALPHA = 0.66;
/** Pale, and lighter than any hero: a ghost can be seen in the dark, and cannot be taken for one. */
const GLOW = 0xb4a894;
const FLOAT = 7;
const FRAMES = 4;
const FRAME_MS = 210;
/** Further than this in a frame is a jump, not a walk. */
const JUMP = 60;

export class GhostView {
  private body: Phaser.GameObjects.Image | undefined;
  private direction = 0;
  private last: Point | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly scenery: Scenery,
  ) {}

  /** Once per frame. Returns where its name goes; undefined while it cannot be seen. */
  draw(at: Point | undefined, lift: number, time: number): Point | undefined {
    const page = at && hostPage(this.scene);
    if (!at || !page) {
      this.body?.setVisible(false);
      this.last = undefined;
      return undefined;
    }
    const moved = this.last ? toScreen(at.x - this.last.x, at.y - this.last.y) : { x: 0, y: 0 };
    const step = Math.hypot(moved.x, moved.y);
    if (step > 0.3 && step < JUMP) this.direction = facing(moved.x, moved.y);
    this.last = { x: at.x, y: at.y };
    const frame = `ghost_${this.direction}_0${Math.floor(time / FRAME_MS) % FRAMES}`;
    this.body ??= this.scenery.cloth(frame, GLOW, page);
    const feet = toScreen(at.x, at.y);
    feet.y -= lift + FLOAT + 3 * Math.sin(time / 520);
    fit(this.body.setTexture(page, frame))
      .setPosition(feet.x, feet.y)
      .setDepth(at.x + at.y)
      .setAlpha(ALPHA)
      .setVisible(true);
    return { x: feet.x, y: feet.y - 108 };
  }
}
