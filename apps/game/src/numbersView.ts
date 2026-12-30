/** Draws the numbers over a fight (numbers.ts) from one small picture with the ten digits. */
import Phaser from "phaser";
import type { Shown } from "./numbers";
import { toScreen } from "./view";

const FONT = "numbers";
const CHARS = "0123456789+";
const [WIDE, HIGH] = [17, 28];
/** Of healing, as everywhere in the game; damage is white. */
const GREEN = 0xa6ff6b;
/** Over the head of whom it is about, and so much higher as it goes. */
const LIFT = 62;
const RISE = 34;

export class NumbersView {
  private readonly texts: Phaser.GameObjects.BitmapText[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
  ) {
    if (scene.textures.exists(FONT)) scene.textures.remove(FONT);
    const texture = scene.textures.createCanvas(FONT, WIDE * CHARS.length, HIGH);
    if (!texture) return;
    const c = texture.context;
    c.font = "bold 24px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.lineWidth = 4;
    c.strokeStyle = "#000000";
    c.fillStyle = "#ffffff";
    [...CHARS].forEach((char, i) => {
      const x = (i + 0.5) * WIDE;
      c.strokeText(char, x, HIGH / 2 + 1);
      c.fillText(char, x, HIGH / 2 + 1);
    });
    texture.refresh();
    const look = {
      image: FONT,
      width: WIDE,
      height: HIGH,
      chars: CHARS,
      charsPerRow: CHARS.length,
    };
    const font = { ...look, "offset.x": 0, "offset.y": 0, "spacing.x": 0, "spacing.y": 0 };
    scene.cache.bitmapFont.add(FONT, Phaser.GameObjects.RetroFont.Parse(scene, font as never));
  }

  /** Once per drawn frame. */
  draw(shown: readonly Shown[]): void {
    while (this.texts.length < shown.length) {
      const text = this.scene.add.bitmapText(0, 0, FONT).setOrigin(0.5).setLetterSpacing(-3);
      this.texts.push(text.setDepth(this.depth));
    }
    this.texts.forEach((text, i) => {
      const number = shown[i];
      text.setVisible(number !== undefined);
      if (!number) return;
      const at = toScreen(number.x, number.y);
      if (text.text !== number.text) text.setText(number.text);
      text.setPosition(at.x, at.y - LIFT - RISE * number.age);
      text.setTint(number.heal ? GREEN : 0xffffff);
      // Clear for most of its time, then gone quickly.
      text.setAlpha(Math.min((1 - number.age) * 3, 1));
    });
  }
}
