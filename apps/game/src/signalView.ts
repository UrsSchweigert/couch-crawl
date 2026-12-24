/** A call in the room: a word over whoever sent it, or an arrow at the border towards them. */
import type Phaser from "phaser";
import { callText, type Plight } from "./plight";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./sharpness";
import { colorOf } from "./playerColors";
import { edgePoint, freeHeight, oneEach, type Call } from "./signals";
import { toScreen } from "./view";

/** From the border of the screen, and above a hero's name. */
const MARGIN = 56;
const ABOVE = 156;
/** And above the picture of what is wrong with them. */
const ABOVE_PLIGHT = 204;

export class SignalView {
  private readonly arrows: Phaser.GameObjects.Graphics;
  private readonly words: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
  ) {
    this.arrows = scene.add.graphics().setDepth(depth);
  }

  /** Once per frame. `focus` is the world position in the middle of the screen. */
  draw(
    calls: readonly Call[],
    heroes: readonly { slot: number; x: number; y: number }[],
    focus: { x: number; y: number },
    nameOf: (slot: number) => string,
    plightOf: (slot: number) => Plight | undefined = () => undefined,
    /** Whether the reader can do something about a call of this one for healing. */
    healing: (slot: number) => boolean = () => false,
  ): void {
    this.arrows.clear();
    const centre = toScreen(focus.x, focus.y);
    const placed: { x: number; y: number }[] = [];
    let used = 0;
    for (const call of oneEach(calls)) {
      const hero = heroes.find((h) => h.slot === call.slot);
      if (!hero) continue;
      const at = toScreen(hero.x, hero.y);
      const edge = edgePoint(
        at.x - centre.x,
        at.y - centre.y,
        SCREEN_WIDTH / 2 - MARGIN,
        SCREEN_HEIGHT / 2 - MARGIN,
      );
      const x = edge ? centre.x + edge.x : at.x;
      const y = edge ? centre.y + edge.y : at.y;
      if (edge) {
        const point = (turn: number, length: number): [number, number] => [
          x + Math.cos(edge.angle + turn) * length,
          y + Math.sin(edge.angle + turn) * length,
        ];
        this.arrows.fillStyle(colorOf(call.slot), 1);
        this.arrows.fillTriangle(...point(0, 30), ...point(2.4, 18), ...point(-2.4, 18));
      }
      const word = this.word(used++);
      const plight = plightOf(call.slot);
      const what = call.signal === "help" ? callText(plight, healing(call.slot)) : "To me!";
      word.setText(`${nameOf(call.slot)}: ${what}`).setVisible(true);
      word.setColor(call.signal === "help" ? "#ff9a8a" : "#ffe2a8");
      // Beside an arrow, towards the middle; else over the hero, but never past the top.
      const wordX = edge ? x - Math.cos(edge.angle) * 60 : x;
      const wordY = edge ? y - Math.sin(edge.angle) * 40 : y - (plight ? ABOVE_PLIGHT : ABOVE);
      const top = centre.y - SCREEN_HEIGHT / 2 + 24;
      const free = freeHeight(wordX, Math.max(wordY, top), placed);
      placed.push({ x: wordX, y: free });
      word.setPosition(wordX, free);
    }
    for (const word of this.words.slice(used)) word.setVisible(false);
  }

  private word(index: number): Phaser.GameObjects.Text {
    return (this.words[index] ??= this.scene.add
      .text(0, 0, "", {
        fontFamily: "sans-serif",
        fontStyle: "bold",
        fontSize: "18px",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(this.depth));
  }
}
