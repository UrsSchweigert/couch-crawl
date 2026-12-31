/** The chests with a name on them, from a secret or a boss: shut and open, and the name over each. */
import type Phaser from "phaser";
import type { ChestRow } from "@couch-crawl/protocol";
import type { Point } from "@couch-crawl/sim";
import { chestPage, fit, leaveChests, sprite } from "./art";
import { chestLabel } from "./chestText";
import { FONT } from "./fonts";
import type { MapMark } from "./minimap";
import { namedFrame } from "./secretLooks";
import { hidesHero } from "./seeThrough";
import { toScreen } from "./view";

/** Pixels over the foot, for the name; and how far up the lid of an open one reaches. */
const NAME_UP = 72;
const TALL = 90;
const HALF = 14;
const HIDING_ALPHA = 0.5;
/** World units from the middle of the view beyond which nothing is drawn. */
const IN_VIEW = 480;
/** Brighter than what else stands about: it is a present. */
const LEAST_LIGHT = 0x9c9488;
const OWN = "#ffd76a";
const OTHER = "#f4ecd8";

export class ChestView {
  private readonly shown: { body: Phaser.GameObjects.Image; name: Phaser.GameObjects.Text }[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    private readonly stand: (image: Phaser.GameObjects.Image, on: boolean) => void,
    private readonly depth: number,
    private readonly nameOf: (slot: number) => string,
  ) {}

  /** Once per drawn frame. `middle`: of the view; `covered`: something lies over the game. */
  draw(
    chests: readonly ChestRow[],
    level: number,
    ownSlot: number | undefined,
    own: Point | undefined,
    middle: Point,
    covered: boolean,
  ): void {
    const near = chests.filter(
      ([x, y]) => Math.abs(x - middle.x) < IN_VIEW && Math.abs(y - middle.y) < IN_VIEW,
    );
    const page = near.length > 0 ? chestPage(this.scene, level) : undefined;
    const drawn = page ? near : [];
    drawn.forEach(([x, y, slot, opened], i) => {
      const { body, name } = (this.shown[i] ??= this.make(page!, level));
      const at = toScreen(x, y);
      const hides = own && hidesHero({ x, y }, HALF, own, TALL);
      fit(body.setTexture(page!, namedFrame(level, opened === 1)))
        .setPosition(at.x, at.y)
        .setDepth(x + y)
        .setAlpha(hides ? HIDING_ALPHA : 1)
        .setTint2(LEAST_LIGHT)
        .setLighting(this.lit())
        .setVisible(true);
      this.stand(body, true);
      name
        .setText(chestLabel(this.nameOf(slot), slot === ownSlot))
        .setColor(slot === ownSlot ? OWN : OTHER)
        .setPosition(at.x, at.y - NAME_UP)
        .setVisible(opened === 0 && !covered);
    });
    for (const { body, name } of this.shown.slice(drawn.length)) {
      if (!body.visible) continue;
      body.setVisible(false);
      name.setVisible(false);
      this.stand(body, false);
    }
    // Now that nothing shows them.
    leaveChests(this.scene, level);
  }

  private make(page: string, level: number): (typeof this.shown)[number] {
    const name = this.scene.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "18px",
        align: "center",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(this.depth);
    return { body: sprite(this.scene, namedFrame(level, false), 0, 0, page), name };
  }
}

/** On the maps: what waits for oneself. */
export const chestMarks = (chests: readonly ChestRow[], ownSlot: number | undefined): MapMark[] =>
  chests
    .filter(([, , slot, opened]) => slot === ownSlot && opened === 0)
    .map(([x, y]) => ({ x, y, color: 0xffd76a, lies: true }));
