/**
 * The floorkeeper by the stairs down: his figure, the name over his head, and the panel above the
 * game with what he knows and his map. The panel stays the same elements, so that a vote coming in
 * does not swallow a click.
 */
import Phaser from "phaser";
import type { ShopAct } from "@couch-crawl/protocol";
import type { Point } from "@couch-crawl/sim";
import { fit, keeperPage, sprite } from "./art";
import { FONT } from "./fonts";
import { keeperPanel, keeperWords, type KeeperPanel, type KeeperSight } from "./keeperText";
import { keyMap } from "./keymap";
import { hide, write } from "./onPage";
import { hidesHero } from "./seeThrough";
import { TOUCH } from "./touch";
import { toScreen } from "./view";
import { breath } from "./village";

/** Pixels over the feet, for the name. */
const NAME_UP = 106;
/** World units from which the name shows, and from the middle of the view beyond which he is not drawn. */
const SEEN = 330;
const IN_VIEW = 480;
/** Never quite dark: he has to be found. */
const LEAST_LIGHT = 0x5a5650;
const HIDING_ALPHA = 0.5;
const HALF = 12;
const TALL = 70;
/** After the button has come to mean something else, a click was still meant for what it was before. */
const SETTLE_MS = 400;
/** The key is also how one walks up to somebody: nothing is bought before the price could be read. */
const READ_MS = 1000;

export class KeeperView {
  private readonly box = document.querySelector<HTMLElement>("#keeper")!;
  private readonly name = this.box.querySelector<HTMLElement>("b")!;
  private readonly lines = [...this.box.querySelectorAll<HTMLElement>("p")];
  private readonly buttons = this.box.querySelector<HTMLElement>("div")!;
  private readonly main = this.box.querySelector<HTMLButtonElement>(".main")!;
  private readonly back = this.box.querySelector<HTMLButtonElement>(".back")!;
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly tag: Phaser.GameObjects.Text;
  private body: Phaser.GameObjects.Image | undefined;
  private panel: KeeperPanel | undefined;
  private near = false;
  private meaning = "";
  private changed = 0;
  private pressed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    private readonly stand: (image: Phaser.GameObjects.Image, on: boolean) => void,
    depth: number,
    private readonly act: (act: ShopAct) => void,
  ) {
    this.main.onclick = () => {
      // Or the space bar would press it again.
      this.main.blur();
      this.use(SETTLE_MS);
    };
    this.back.onclick = () => {
      this.back.blur();
      if (this.panel?.back && this.settled(SETTLE_MS)) this.act("no");
    };
    this.tag = scene.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "17px",
        color: "#ffe2a8",
        align: "center",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(depth)
      .setVisible(false);
  }

  /** Something can be done by the key or the button with words of a phone. */
  get useful(): boolean {
    return this.near && this.panel?.press !== undefined;
  }

  /** Every tick: one press of the key or a click on him is one yes. */
  press(down: boolean): void {
    const fresh = down && !this.pressed;
    this.pressed = down;
    if (fresh && this.useful) this.use(READ_MS);
  }

  /** Once per drawn frame. `at`: where he stands, undefined while there is nobody. */
  draw(
    at: Point | undefined,
    own: Point | undefined,
    middle: Point,
    sight: KeeperSight | undefined,
    covered: boolean,
    time: number,
  ): void {
    this.figure(at, own, middle, time);
    const away = at && own ? Math.hypot(at.x - own.x, at.y - own.y) : Infinity;
    const panel = sight && !covered ? keeperPanel(sight) : undefined;
    // The panel has the name as well, and may lie over it.
    this.tag.setVisible(!!at && away <= SEEN && !covered && !panel);
    if (at) {
      const { x, y } = toScreen(at.x, at.y);
      this.tag.setText(keeperWords().name).setPosition(x, y - NAME_UP);
    }
    this.panel = panel;
    this.near = !!sight?.near;
    hide(this.box, !panel);
    const meaning = `${panel?.press} ${panel?.back}`;
    if (meaning !== this.meaning) {
      this.meaning = meaning;
      this.changed = performance.now();
    }
    if (!panel) return;
    write(this.name, panel.name);
    this.lines.forEach((line, i) => {
      hide(line, panel.lines[i] === undefined);
      write(line, panel.lines[i] ?? "");
    });
    // For who stands by him the button with words of a phone does the same.
    const main = !!panel.press && !(TOUCH && this.near);
    hide(this.buttons, !main && !panel.back);
    hide(this.main, !main);
    hide(this.back, !panel.back);
    write(this.main, panel.label + (this.near && !TOUCH ? ` (${keyMap.name("use")})` : ""));
    write(this.back, keeperWords().buttons.takeBack);
  }

  private settled(ms: number): boolean {
    return performance.now() - this.changed >= ms;
  }

  private use(after: number): void {
    const act = this.panel?.press;
    if (act && this.settled(after)) this.act(act);
  }

  private figure(at: Point | undefined, own: Point | undefined, middle: Point, time: number): void {
    const inView =
      !!at && Math.abs(at.x - middle.x) < IN_VIEW && Math.abs(at.y - middle.y) < IN_VIEW;
    const page = inView ? keeperPage(this.scene) : undefined;
    if (!at || !page) {
      if (!this.body) return;
      this.body.setVisible(false);
      this.stand(this.body, false);
      return;
    }
    const body = (this.body ??= sprite(this.scene, "keeper0", 0, 0, page));
    const { x, y } = toScreen(at.x, at.y);
    fit(body.setTexture(page, breath("keeper", 0, this.calm.matches ? 0 : time)))
      .setPosition(x, y)
      .setDepth(at.x + at.y)
      .setAlpha(own && hidesHero(at, HALF, own, TALL) ? HIDING_ALPHA : 1)
      .setTint2(LEAST_LIGHT)
      .setLighting(this.lit())
      .setVisible(true);
    this.stand(body, true);
  }
}
