/** Everybody's name, class and health in the upper left, under the info line. */
import Phaser from "phaser";
import { MAX_PLAYERS } from "@couch-crawl/protocol";
import { colorOf } from "./playerColors";
import type { PartyLine } from "./partyRows";

const LEFT = 8;
const TOP = 44;
const ROW = 20;
const WIDTH = 300;
const NAME_X = LEFT + 20;
const ROLE_X = LEFT + 142;
const BAR_X = LEFT + 200;
const BAR_WIDTH = 96;
const BAR_HEIGHT = 14;

export class PartyList {
  private readonly shapes: Phaser.GameObjects.Graphics;
  private readonly rows: Record<"name" | "role" | "health", Phaser.GameObjects.Text>[];
  private lines: readonly PartyLine[] = [];

  constructor(scene: Phaser.Scene, depth: number) {
    this.shapes = scene.add.graphics().setScrollFactor(0).setDepth(depth);
    const text = (x: number, i: number, size = 12): Phaser.GameObjects.Text =>
      scene.add
        .text(x, TOP + i * ROW + ROW / 2, "", {
          fontFamily: "monospace",
          fontSize: `${size}px`,
          color: "#ffffff",
          stroke: "#000000",
          strokeThickness: 3,
        })
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(depth + 1);
    this.rows = Array.from({ length: MAX_PLAYERS }, (_, i) => ({
      name: text(NAME_X, i),
      role: text(ROLE_X, i, 11),
      health: text(BAR_X + BAR_WIDTH / 2, i, 11).setOrigin(0.5),
    }));
  }

  /** The slot of the player whose row is there. */
  at(x: number, y: number): number | undefined {
    if (x < LEFT || x > LEFT + WIDTH || y < TOP) return undefined;
    return this.lines[Math.floor((y - TOP) / ROW)]?.slot;
  }

  draw(lines: readonly PartyLine[]): void {
    this.lines = lines;
    const g = this.shapes;
    g.clear();
    this.rows.forEach((row, i) => {
      const line = lines[i];
      for (const t of Object.values(row)) t.setVisible(line !== undefined);
      if (!line) return;
      const y = TOP + i * ROW;
      const faded = line.away ? 0.5 : 1;
      g.fillStyle(0x0b0b12, line.own ? 0.75 : 0.45);
      g.fillRect(LEFT, y + 1, WIDTH, ROW - 2);
      if (line.own) {
        g.lineStyle(1, 0xffffff, 0.9);
        g.strokeRect(LEFT, y + 1, WIDTH, ROW - 2);
      }
      g.fillStyle(colorOf(line.slot), faded);
      g.fillRect(LEFT + 4, y + 5, 10, 10);
      g.fillStyle(line.down ? 0x7a1f1f : 0x000000, 0.8);
      g.fillRect(BAR_X, y + 3, BAR_WIDTH, BAR_HEIGHT);
      g.fillStyle(line.share <= 1 / 3 ? 0xc23b3b : 0x3f9b3a, faded);
      g.fillRect(BAR_X, y + 3, BAR_WIDTH * line.share, BAR_HEIGHT);
      row.name.setText(line.name).setAlpha(faded);
      row.role.setText(line.role).setAlpha(faded);
      row.health.setText(line.text);
    });
  }
}
