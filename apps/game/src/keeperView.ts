/**
 * The floorkeeper by the stairs down: his figure, the name over his head, and the panel above the
 * game with what he knows and his maps. The panel stays the same elements, so that a vote coming in
 * does not swallow a click.
 */
import Phaser from "phaser";
import type { ShopAct } from "@couch-crawl/protocol";
import { Ware, type Point } from "@couch-crawl/sim";
import { fit, keeperPage, sprite } from "./art";
import { FONT } from "./fonts";
import { keeperPanel, keeperWords, type KeeperOffer, type KeeperSight } from "./keeperText";
import { keyMap } from "./keymap";
import { fill } from "./language";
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
/**
 * Nothing is bought before the price could be read: the key is also how one walks up to somebody, and
 * the button can come up under the pointer of who is in a fight far away.
 */
const READ_MS = 1000;
/** So long the button waits for the second press of the key. */
const ARMED_MS = 5000;

/** The elements for one of his maps: what he says of it, and the buttons. */
interface Part {
  box: HTMLElement;
  lines: HTMLElement[];
  buttons: HTMLElement;
  main: HTMLButtonElement;
  back: HTMLButtonElement;
}

export class KeeperView {
  private readonly box = document.querySelector<HTMLElement>("#keeper")!;
  private readonly name = this.box.querySelector<HTMLElement>("b")!;
  private readonly left = this.box.querySelector<HTMLElement>("p")!;
  private readonly parts = [...this.box.querySelectorAll<HTMLElement>(".offer")].map(
    (box): Part => ({
      box,
      lines: [...box.querySelectorAll<HTMLElement>("p")],
      buttons: box.querySelector<HTMLElement>("div")!,
      main: box.querySelector<HTMLButtonElement>(".main")!,
      back: box.querySelector<HTMLButtonElement>(".takeback")!,
    }),
  );
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly tag: Phaser.GameObjects.Text;
  private body: Phaser.GameObjects.Image | undefined;
  private offers: readonly KeeperOffer[] = [];
  private near = false;
  private meaning = "";
  private changed = 0;
  private pressed = false;
  /** When the key was pressed for the first time; the next press means it. */
  private armed: number | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    private readonly stand: (image: Phaser.GameObjects.Image, on: boolean) => void,
    depth: number,
    private readonly act: (act: ShopAct, ware: number) => void,
  ) {
    this.parts.forEach(({ main, back }, i) => {
      main.onclick = () => {
        // Or the space bar would press it again.
        main.blur();
        this.use(this.offers[i]);
      };
      back.onclick = () => {
        back.blur();
        const offer = this.offers[i];
        if (offer?.back && this.settled(SETTLE_MS)) this.act("no", offer.ware);
      };
    });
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

  /** The own hero stands by him, and his panel is there. */
  get talking(): boolean {
    return this.near && !this.box.hidden;
  }

  /** The map that the key and the button with words of a phone are for: this floor's goes first. */
  get useful(): "map" | "nextMap" | undefined {
    const offer = this.near ? this.first() : undefined;
    return offer && (offer.ware === Ware.NextMap ? "nextMap" : "map");
  }

  /**
   * Every tick. The key and a click on him are for the stairs and doors too, so the first press only
   * arms the button, which says so, and the second is the yes. The button with words of a phone says
   * what it does before it is pressed: there one is enough.
   */
  press(down: boolean): void {
    const fresh = down && !this.pressed;
    this.pressed = down;
    if (!fresh || !this.useful || !this.settled(READ_MS)) return;
    if (TOUCH) this.use(this.first());
    else if (!this.isArmed()) this.armed = performance.now();
    // Pressed twice in a hurry is still the first press.
    else if (performance.now() - this.armed! >= SETTLE_MS) this.use(this.first());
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
    this.offers = panel?.offers ?? [];
    const arrived = !!sight?.near && !this.near;
    this.near = !!sight?.near;
    hide(this.box, !panel);
    const meaning = this.offers.map((o) => `${o.ware} ${o.press} ${o.back}`).join();
    // For who walks up while a vote is open the button is there already, but not the key.
    if (meaning !== this.meaning || arrived) {
      this.meaning = meaning;
      this.changed = performance.now();
      this.armed = undefined;
    }
    if (!this.near) this.armed = undefined;
    if (!panel) return;
    write(this.name, panel.name);
    hide(this.left, panel.left === "");
    write(this.left, panel.left);
    this.parts.forEach((part, i) => this.show(part, this.offers[i]));
  }

  private show(part: Part, offer: KeeperOffer | undefined): void {
    hide(part.box, !offer);
    if (!offer) return;
    part.lines.forEach((line, i) => {
      hide(line, offer.lines[i] === undefined);
      write(line, offer.lines[i] ?? "");
    });
    const keyed = this.near && offer === this.first();
    // For who stands by him the button with words of a phone does the same.
    const main = !!offer.press && !(TOUCH && keyed);
    hide(part.buttons, !main && !offer.back);
    hide(part.main, !main);
    hide(part.back, !offer.back);
    write(part.main, offer.label + (keyed && !TOUCH ? ` (${this.keyWords()})` : ""));
    write(part.back, keeperWords().buttons.takeBack);
  }

  private first(): KeeperOffer | undefined {
    return this.offers.find(({ press }) => press !== undefined);
  }

  private settled(ms: number): boolean {
    return performance.now() - this.changed >= ms;
  }

  private isArmed(): boolean {
    return this.armed !== undefined && performance.now() - this.armed < ARMED_MS;
  }

  private keyWords(): string {
    const key = keyMap.name("use");
    return this.isArmed() ? fill(keeperWords().again, { key }) : key;
  }

  private use(offer: KeeperOffer | undefined): void {
    if (!offer?.press || !this.settled(READ_MS)) return;
    this.armed = undefined;
    this.act(offer.press, offer.ware);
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
