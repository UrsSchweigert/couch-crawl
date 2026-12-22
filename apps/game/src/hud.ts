/** The own hero's health, Grit, skills and potion along the bottom of the game window. */
import Phaser from "phaser";
import { GRIT_MAX, HERO_MAX_HEALTH } from "@couch-crawl/sim";
import { hudSlots } from "./hudState";

const SLOT = 72;
const GAP = 8;
const BAR_WIDTH = 5 * SLOT + 4 * GAP;
const BAR_HEIGHT = 18;

/** The bar of a class resource (owner, 2026-12-22): Grit is yellow, Mana blue. */
export const RESOURCE_COLORS = { grit: 0xf2c21b, mana: 0x2f7bff } as const;

export interface OwnState {
  health: number;
  grit: number;
  ready: readonly number[];
  /** The skill on the right mouse button, 0 to 2. */
  right: number;
}

export class Hud {
  private readonly shapes: Phaser.GameObjects.Graphics;
  private readonly health: Phaser.GameObjects.Text;
  private readonly grit: Phaser.GameObjects.Text;
  private readonly slots: Array<{
    label: Phaser.GameObjects.Text;
    time: Phaser.GameObjects.Text;
  }> = [];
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
    this.grit = text(width / 2, this.top + BAR_HEIGHT * 1.5 + GAP, 13);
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

  draw(state: OwnState | undefined): void {
    const g = this.shapes;
    g.clear();
    const texts = [this.health, this.grit, ...this.slots.flatMap((s) => [s.label, s.time])];
    for (const t of texts) t.setVisible(state !== undefined);
    if (!state) return;
    const bar = (y: number, share: number, color: number): void => {
      g.fillStyle(0x000000, 0.7);
      g.fillRect(this.left - 2, y - 2, BAR_WIDTH + 4, BAR_HEIGHT + 4);
      g.fillStyle(color, 1);
      g.fillRect(this.left, y, BAR_WIDTH * Math.min(Math.max(share, 0), 1), BAR_HEIGHT);
    };
    const low = state.health <= HERO_MAX_HEALTH / 3;
    bar(this.top, state.health / HERO_MAX_HEALTH, low ? 0xc23b3b : 0x3f9b3a);
    bar(this.top + BAR_HEIGHT + GAP, state.grit / GRIT_MAX, RESOURCE_COLORS.grit);
    this.health.setText(`health ${state.health}`);
    this.grit.setText(`grit ${state.grit}`);

    const top = this.top + 2 * (BAR_HEIGHT + GAP);
    hudSlots(state.grit, state.ready).forEach((slot, i) => {
      const x = this.left + i * (SLOT + GAP);
      g.fillStyle(slot.starved ? 0x3a2020 : 0x1a1a28, 0.9);
      g.fillRect(x, top, SLOT, SLOT);
      // The shade drains from the top as the cooldown runs.
      g.fillStyle(0x6a6a8a, 0.55);
      g.fillRect(x, top + SLOT * (1 - slot.cooling), SLOT, SLOT * slot.cooling);
      const usable = slot.cooling === 0 && !slot.starved;
      g.lineStyle(2, usable ? 0xffffff : 0x55557a, 1);
      g.strokeRect(x, top, SLOT, SLOT);
      const view = this.slots[i]!;
      view.label.setText(`${slot.key}${i === state.right ? " / RMB" : ""}\n${slot.name}`);
      view.time.setText(slot.seconds > 0 ? String(slot.seconds) : "");
    });
  }
}
