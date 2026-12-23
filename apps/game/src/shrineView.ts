/** The shrines of a floor, the auras of those who took one, and the lines about them. */
import Phaser from "phaser";
import { SHRINE_RADIUS, Shrine, type Point, type Room } from "@couch-crawl/sim";
import type { HeroClassValue } from "@couch-crawl/protocol";
import { FONT } from "./fonts";
import { SHRINES, boonLine, nearLine } from "./shrineText";
import { toScreen } from "./view";

/** With the quest rings, under the figures. */
const FLOOR_DEPTH = -4.7;
const SIGN_DEPTH = 99990;
const USED = 0x6e665a;
const STONE = 0x3c3831;
const DARK = 0x17110f;
const NEAR = 120;

export interface ShrineSight {
  room: Room;
  /** How many of the floor's places have one, and one bit for each that has been taken. */
  count: number;
  used: number;
  /** The own hero, if there is one: where it is and what it has. */
  own: (Point & { heroClass: HeroClassValue; shrine: number; ticks: number }) | undefined;
  /** Who shows an aura. */
  auras: readonly (Point & { type: number })[];
}

export class ShrineView {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly near: Phaser.GameObjects.Text;
  private readonly panel = document.querySelector<HTMLElement>("#boon")!;

  constructor(scene: Phaser.Scene) {
    this.floor = scene.add.graphics().setDepth(FLOOR_DEPTH);
    this.near = scene.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "19px",
        color: "#f4ecd8",
        stroke: "#000000",
        strokeThickness: 4,
        align: "center",
        wordWrap: { width: 330 },
      })
      .setOrigin(0.5, 0)
      .setDepth(SIGN_DEPTH + 1)
      .setVisible(false);
  }

  /** Once per drawn frame; undefined while there is nothing to show. */
  draw(sight: ShrineSight | undefined, now: number): void {
    this.floor.clear();
    this.near.setVisible(false);
    const own = sight?.own;
    const line = own ? boonLine(own.shrine, own.heroClass, own.ticks) : "";
    this.panel.hidden = !line;
    if (this.panel.textContent !== line) this.panel.textContent = line;
    if (!sight) return;
    for (const [i, shrine] of (sight.room.shrines ?? []).slice(0, sight.count).entries()) {
      const taken = (sight.used & (1 << i)) !== 0;
      const color = taken ? USED : (SHRINES[shrine.type]?.color ?? USED);
      this.stone(shrine, color, taken, now);
      if (!own || taken || Math.hypot(shrine.x - own.x, shrine.y - own.y) > NEAR) continue;
      const { x, y } = toScreen(shrine.x, shrine.y);
      this.floor.lineStyle(2, color, 0.5);
      this.floor.strokeEllipse(x, y, SHRINE_RADIUS * 2.6, SHRINE_RADIUS * 1.3);
      this.near
        .setText(nearLine(shrine.type, own.heroClass, { type: own.shrine, ticks: own.ticks }))
        .setPosition(x, y + 46)
        .setVisible(true);
    }
    for (const aura of sight.auras) this.aura(aura, aura.type, now);
  }

  /** A waist-high stone with a light in its head, dark once taken. */
  private stone(at: Point, color: number, taken: boolean, now: number): void {
    const { x, y } = toScreen(at.x, at.y);
    const g = this.floor;
    g.fillStyle(DARK, 0.7).fillEllipse(x, y + 4, 46, 20);
    g.fillStyle(STONE, 1).fillEllipse(x, y, 38, 17);
    g.fillRect(x - 10, y - 38, 20, 38).fillEllipse(x, y - 38, 20, 12);
    const beat = taken ? 0 : Math.sin(now / 420) * 0.5 + 0.5;
    if (!taken) g.fillStyle(color, 0.12 + beat * 0.12).fillCircle(x, y - 42, 17);
    g.fillStyle(color, taken ? 0.6 : 1).fillCircle(x, y - 42, 6);
  }

  /** Each boon moves its own way, so that they can be told apart without their colours. */
  private aura(at: Point, type: number, now: number): void {
    const color = SHRINES[type]?.color;
    if (color === undefined) return;
    const { x, y } = toScreen(at.x, at.y);
    const g = this.floor;
    const t = now / 1000;
    const count = type === Shrine.Knack ? 6 : 8;
    g.lineStyle(2, color, 0.35).strokeEllipse(x, y, 56, 28);
    for (let i = 0; i < count; i++) {
      const share = i / count;
      const [turn, high, size] =
        type === Shrine.Hare
          ? [share + t * 0.9, 2, 2.5]
          : type === Shrine.Lantern
            ? [share + t * 0.08, ((t * 0.3 + share) % 1) * 30, 2.5]
            : type === Shrine.Ember
              ? [share + t * 0.15, ((t * 1.1 + share * 3) % 1) * 36, 2]
              : type === Shrine.Tortoise
                ? [share - t * 0.18, 3, 4]
                : [share + Math.floor(t * 3) / 18, 6, 3];
      const angle = turn * Math.PI * 2;
      const px = x + Math.cos(angle) * 28;
      const py = y + Math.sin(angle) * 14 - high;
      g.fillStyle(color, 0.9);
      // Hare streaks, chips square, the rest round.
      if (type === Shrine.Hare) {
        g.lineStyle(2, color, 0.8).lineBetween(
          px,
          py,
          x + Math.cos(angle - 0.45) * 28,
          y + Math.sin(angle - 0.45) * 14 - high,
        );
      } else if (type === Shrine.Tortoise) g.fillRect(px - size / 2, py - size / 2, size, size);
      else g.fillCircle(px, py, size);
    }
  }
}
