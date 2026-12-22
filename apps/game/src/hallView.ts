/** The Lantern King's hall: plates, embers and his shield. None of it is warning red. */
import Phaser from "phaser";
import { HeroClass, type HallState } from "@couch-crawl/protocol";
import { PLATE_RADIUS, PlateLook, plateAt, type Point, type Room } from "@couch-crawl/sim";
import { toScreen } from "./view";

/** Over the floor, under the healing circle and every warning. */
const PLATE_DEPTH = -4.75;
const AIR_DEPTH = 40000;
const LOOKS = {
  [PlateLook.Dark]: { fill: 0x8890a8, alpha: 0.25, line: 0x9aa4c0 },
  [PlateLook.Glowing]: { fill: 0xffd45a, alpha: 0.55, line: 0xfff0b0 },
  [PlateLook.Done]: { fill: 0x5aa9ff, alpha: 0.4, line: 0xd8ecff },
} as const;
const CLASS_NAMES = Object.fromEntries(
  Object.entries(HeroClass).map(([name, id]) => [id, name]),
) as Record<number, string>;
const EMBER = 0xffa030;
const SHIELD = 0xa8d8ff;

export class HallRenderer {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    this.floor = scene.add.graphics().setDepth(PLATE_DEPTH);
    this.air = scene.add.graphics().setDepth(AIR_DEPTH);
  }

  draw(
    room: Room,
    hall: HallState | undefined,
    heroes: readonly (Point & { slot: number })[],
    king: Point | undefined,
    time: number,
  ): void {
    this.floor.clear();
    this.air.clear();
    for (const label of this.labels) label.setVisible(false);
    if (!hall || !room.arena) return;
    hall.plates.forEach(([spot, look, wants], i) => {
      const at = plateAt(room, spot);
      const { fill, alpha, line } = LOOKS[look as keyof typeof LOOKS] ?? LOOKS[PlateLook.Dark];
      const pulse = look === PlateLook.Glowing ? 0.85 + 0.15 * Math.sin(time / 180) : 1;
      this.floor.fillStyle(fill, alpha * pulse);
      this.floor.fillPoints(ring(at, PLATE_RADIUS), true);
      this.floor.lineStyle(4, line, 0.9);
      this.floor.strokePoints(ring(at, PLATE_RADIUS), true, true);
      const text =
        look === PlateLook.Done
          ? "✓"
          : look === PlateLook.Glowing && wants >= 0
            ? (CLASS_NAMES[wants] ?? "")
            : "";
      if (!text) return;
      const label = (this.labels[i] ??= this.scene.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "18px",
          color: "#ffffff",
          stroke: "#000000",
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(AIR_DEPTH));
      const middle = toScreen(at.x, at.y);
      label.setText(text).setPosition(middle.x, middle.y).setVisible(true);
    });
    for (const [, x, y] of hall.embers) this.ember(toScreen(x, y), time);
    for (const hero of heroes) {
      if (!hall.hands.includes(hero.slot)) continue;
      const at = toScreen(hero.x, hero.y);
      this.ember({ x: at.x, y: at.y - 118 }, time);
    }
    if (hall.until === 0 && king) {
      const at = toScreen(king.x, king.y);
      this.air.fillStyle(SHIELD, 0.12);
      this.air.fillEllipse(at.x, at.y - 80, 190, 230);
      this.air.lineStyle(4, SHIELD, 0.6 + 0.2 * Math.sin(time / 250));
      this.air.strokeEllipse(at.x, at.y - 80, 190, 230);
    }
  }

  private ember({ x, y }: Point, time: number): void {
    const flicker = 1 + 0.15 * Math.sin(time / 70 + x);
    this.air.fillStyle(EMBER, 0.3);
    this.air.fillCircle(x, y - 10, 18 * flicker);
    this.air.fillStyle(EMBER, 1);
    this.air.fillCircle(x, y - 10, 9);
    this.air.fillStyle(0xfff0c0, 1);
    this.air.fillCircle(x, y - 11, 4);
  }
}

/** The same plates for the minimap. */
export const plateMarks = (
  room: Room,
  hall: HallState | undefined,
): (Point & { color: number })[] =>
  (room.arena ? (hall?.plates ?? []) : []).map(([spot, look]) => ({
    ...plateAt(room, spot),
    color: (LOOKS[look as keyof typeof LOOKS] ?? LOOKS[PlateLook.Dark]).line,
  }));

function ring({ x, y }: Point, radius: number): Phaser.Math.Vector2[] {
  return Array.from({ length: 32 }, (_, i) => {
    const angle = (i / 32) * Math.PI * 2;
    const at = toScreen(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    return new Phaser.Math.Vector2(at.x, at.y);
  });
}
