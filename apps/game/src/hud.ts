/** The own hero's health, class resource, skills and potion along the bottom of the game window. */
import Phaser from "phaser";
import { RESOURCE_MAX } from "@couch-crawl/sim";
import { LOOKS, hudSlots, type SlotState } from "./hudState";

const SLOT = 72;
const GAP = 8;
const BAR_WIDTH = 5 * SLOT + 4 * GAP;
const BAR_HEIGHT = 18;

export interface OwnState extends SlotState {
  health: number;
  most: number;
  /** The skill on the right mouse button, 0 to 2. */
  right: number;
}

export class Hud {
  private readonly shapes: Phaser.GameObjects.Graphics;
  private readonly health: Phaser.GameObjects.Text;
  private readonly resource: Phaser.GameObjects.Text;
  private readonly slots: Array<{
    label: Phaser.GameObjects.Text;
    time: Phaser.GameObjects.Text;
  }> = [];
  /** Beside the slots: what F switches. */
  private readonly auto: Phaser.GameObjects.Text;
  private readonly left: number;
  private readonly top: number;

  constructor(scene: Phaser.Scene, width: number, height: number, depth: number) {
    this.left = (width - BAR_WIDTH) / 2;
    this.top = height - SLOT - 2 * BAR_HEIGHT - 3 * GAP;
    this.shapes = scene.add.graphics().setScrollFactor(0).setDepth(depth);
    const text = (x: number, y: number, size: number): Phaser.GameObjects.Text =>
      scene.add
        .text(x, y, "", {
          fontFamily: "monospace",
          fontSize: `${size}px`,
          color: "#ffffff",
          stroke: "#000000",
          strokeThickness: 3,
          align: "center",
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(depth + 1);
    this.health = text(width / 2, this.top + BAR_HEIGHT / 2, 13);
    this.resource = text(width / 2, this.top + BAR_HEIGHT * 1.5 + GAP, 13);
    this.auto = text(this.left + BAR_WIDTH + GAP + SLOT / 2, height - GAP - SLOT / 2, 12);
    for (let i = 0; i < 5; i++) {
      const x = this.left + i * (SLOT + GAP) + SLOT / 2;
      const y = this.top + 2 * BAR_HEIGHT + 2 * GAP + SLOT / 2;
      this.slots.push({ label: text(x, y + 16, 12), time: text(x, y - 12, 22) });
    }
  }

  /** Whether this place on the screen belongs to the HUD, so a click there walks nowhere. */
  covers(x: number, y: number): boolean {
    return y >= this.top && x >= this.left && x <= this.left + BAR_WIDTH;
  }

  /** The button for auto-attack. */
  coversAuto(x: number, y: number): boolean {
    const left = this.left + BAR_WIDTH + GAP;
    return y >= this.top + 2 * (BAR_HEIGHT + GAP) && x >= left && x <= left + SLOT;
  }

  draw(state: OwnState | undefined, auto: boolean): void {
    const g = this.shapes;
    g.clear();
    const texts = [
      this.auto,
      this.health,
      this.resource,
      ...this.slots.flatMap((s) => [s.label, s.time]),
    ];
    for (const t of texts) t.setVisible(state !== undefined);
    if (!state) return;
    const bar = (y: number, share: number, color: number): void => {
      g.fillStyle(0x000000, 0.7);
      g.fillRect(this.left - 2, y - 2, BAR_WIDTH + 4, BAR_HEIGHT + 4);
      g.fillStyle(color, 1);
      g.fillRect(this.left, y, BAR_WIDTH * Math.min(Math.max(share, 0), 1), BAR_HEIGHT);
    };
    const { most } = state;
    const { name, color } = LOOKS[state.heroClass];
    const low = state.health <= most / 3;
    bar(this.top, state.health / most, low ? 0xc23b3b : 0x3f9b3a);
    bar(this.top + BAR_HEIGHT + GAP, state.resource / RESOURCE_MAX, color);
    this.health.setText(`${name}  health ${state.health} / ${most}`);
    this.resource.setText(`${LOOKS[state.heroClass].resource} ${state.resource}`);

    const top = this.top + 2 * (BAR_HEIGHT + GAP);
    const beside = this.left + BAR_WIDTH + GAP;
    g.fillStyle(0x1a1a28, 0.9);
    g.fillRect(beside, top, SLOT, SLOT);
    g.lineStyle(2, auto ? 0xffd45a : 0x55557a, 1);
    g.strokeRect(beside, top, SLOT, SLOT);
    this.auto.setText(`F\nauto-\nattack\n${auto ? "on" : "off"}`);
    hudSlots(state).forEach((slot, i) => {
      const x = this.left + i * (SLOT + GAP);
      g.fillStyle(slot.starved ? 0x3a2020 : 0x1a1a28, 0.9);
      g.fillRect(x, top, SLOT, SLOT);
      // The shade drains from the top as the cooldown runs.
      g.fillStyle(0x6a6a8a, 0.55);
      g.fillRect(x, top + SLOT * (1 - slot.cooling), SLOT, SLOT * slot.cooling);
      // And what is going on runs out the same way, in the colour of the class.
      if (slot.active > 0) {
        g.fillStyle(color, 0.6);
        g.fillRect(x, top + SLOT * (1 - slot.active), SLOT, SLOT * slot.active);
      }
      const usable = slot.cooling === 0 && !slot.starved;
      g.lineStyle(2, usable ? 0xffffff : 0x55557a, 1);
      g.strokeRect(x, top, SLOT, SLOT);
      const view = this.slots[i]!;
      view.label.setText(`${slot.key}${i === state.right ? " / RMB" : ""}\n${slot.name}`);
      view.time.setText(slot.seconds > 0 ? String(slot.seconds) : "");
    });
  }
}
