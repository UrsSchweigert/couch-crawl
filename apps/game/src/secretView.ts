/** The stones, lamps and chalk marks of a floor's secret, and the lines about them. */
import Phaser from "phaser";
import { STONE_RADIUS, type Point, type Room } from "@couch-crawl/sim";
import { type SecretProgress } from "@couch-crawl/protocol";
import { FONT } from "./fonts";
import { CHEST_LINE, SecretNews, secretLine } from "./secretText";
import { toScreen } from "./view";
import { Wisp } from "./wisp";

/** With the quest rings, under the figures. */
const FLOOR_DEPTH = -4.75;
const SIGN_DEPTH = 99990;
const GOLD = 0xf0c766;
const CHALK = 0xf4ecd8;
const STONE = 0x3c3831;
const DARK = 0x17110f;
/** From a lamp's foot to its light, in screen pixels. */
const LAMP_HIGH = 46;
const LINE_DOWN = 70;

export interface SecretSight {
  room: Room;
  progress: SecretProgress;
  broken: ReadonlySet<number>;
  own: Point | undefined;
  heroes: readonly Point[];
}

/** From the floor to the guide light, in screen pixels. */
const WISP_HIGH = 34;

export class SecretView {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly near: Phaser.GameObjects.Text;
  private readonly lamps: Phaser.GameObjects.Graphics[] = [];
  private hollow: Phaser.GameObjects.Graphics | undefined;
  private readonly news = new SecretNews();
  private readonly wisp = new Wisp();
  private readonly light: Phaser.GameObjects.Graphics;
  private last = 0;
  private readonly panel = document.querySelector<HTMLElement>("#secrets")!;

  constructor(private readonly scene: Phaser.Scene) {
    this.floor = scene.add.graphics().setDepth(FLOOR_DEPTH);
    this.marks = scene.add.graphics().setDepth(SIGN_DEPTH);
    this.light = scene.add.graphics().setDepth(SIGN_DEPTH - 1);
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
  draw(sight: SecretSight | undefined, now: number): void {
    this.floor.clear();
    this.marks.clear();
    this.near.setVisible(false);
    this.light.clear();
    // Long frames would have it jump: a tab that was in the background.
    const ms = Math.min(now - this.last, 100);
    this.last = now;
    for (const lamp of this.lamps) lamp.setVisible(false);
    this.hollow?.setVisible(false);
    const secret = sight?.room.secret;
    const level = sight?.room.level ?? 0;
    const found = sight?.progress.found ?? 0;
    const done = !!secret && (found & (1 << (level - 1))) !== 0;
    const line = sight
      ? this.news.line(
          level,
          found,
          sight.progress.beaten,
          !!secret && !done,
          now,
          sight.progress.hint,
          (sight.room.seed ?? 0) - level,
        )
      : "";
    if (this.panel.textContent !== line) this.panel.textContent = line;
    this.panel.hidden = line === "";
    if (!sight || !secret) return;
    const { progress, broken, room, own } = sight;
    if (secret.kind === "stones") {
      secret.spots.forEach((spot, i) => {
        const dots = secret.order[i]!;
        this.stone(spot, dots, done || dots <= progress.step);
      });
    } else if (secret.kind === "lamps") {
      secret.spots.forEach((spot, i) => this.lamp(i, spot, done ? 10 : progress.lit[i]!));
    }
    const barrels = secret.containers.filter((i) => !broken.has(i)).map((i) => room.containers[i]!);
    for (const barrel of barrels) this.chalk(barrel);
    let parts: readonly Point[] = secret.kind === "barrels" ? barrels : secret.spots;
    const fallen = secret.kind === "wall" && (done || progress.step > 0);
    if (secret.kind === "wall") {
      if (fallen) {
        this.chest(secret.chest!, done);
        parts = [secret.chest!];
      } else {
        this.pale(secret.spots[0]!, now);
        // In front of the wall, where one can stand.
        parts = [{ x: secret.spots[0]!.x + room.tile, y: secret.spots[0]!.y }];
      }
    }
    if (!done && progress.hint) this.guide(room, parts, sight.heroes, ms, now);
    if (done || !own) return;
    const near = secretLine(secret.kind, parts, own);
    if (!near) return;
    const at = toScreen(near.at.x, near.at.y);
    this.near
      .setText(fallen ? CHEST_LINE : near.text)
      .setPosition(at.x, at.y + LINE_DOWN)
      .setVisible(true);
  }

  /** The light that leads there, bobbing as it goes. */
  private guide(
    room: Room,
    parts: readonly Point[],
    heroes: readonly Point[],
    ms: number,
    now: number,
  ): void {
    const at = this.wisp.step(room, parts, heroes, ms);
    if (!at) return;
    const { x, y } = toScreen(at.x, at.y);
    const high = y - WISP_HIGH + Math.sin(now / 260) * 5;
    const g = this.light;
    g.fillStyle(GOLD, 0.14).fillCircle(x, high, 22);
    g.fillStyle(GOLD, 0.35).fillCircle(x, high, 11);
    g.fillStyle(CHALK, 1).fillCircle(x, high, 4.5);
    g.fillStyle(GOLD, 0.2).fillEllipse(x, y, 26, 13);
  }

  /** A round stone in the floor with its dots. */
  private stone(spot: Point, dots: number, lit: boolean): void {
    const { x, y } = toScreen(spot.x, spot.y);
    const wide = toScreen(STONE_RADIUS, -STONE_RADIUS).x;
    const g = this.floor;
    g.fillStyle(STONE, 0.85).fillEllipse(x, y, wide * 2, wide);
    g.lineStyle(3, lit ? GOLD : DARK, 1).strokeEllipse(x, y, wide * 2, wide);
    for (let i = 0; i < dots; i++) {
      g.fillStyle(lit ? GOLD : CHALK, 1).fillEllipse(x + (i - (dots - 1) / 2) * 13, y, 9, 6);
    }
  }

  /** A post with a lantern on it; lit, it glows, and a ring runs down with its light. */
  private lamp(index: number, spot: Point, tenths: number): void {
    const g = (this.lamps[index] ??= this.scene.add.graphics());
    const { x, y } = toScreen(spot.x, spot.y);
    g.clear()
      .setVisible(true)
      .setDepth(spot.x + spot.y);
    const top = y - LAMP_HIGH;
    g.fillStyle(DARK, 1)
      .fillRect(x - 3, top, 6, LAMP_HIGH)
      .fillEllipse(x, y, 22, 11);
    const lit = tenths > 0;
    if (lit) g.fillStyle(GOLD, 0.25).fillCircle(x, top - 8, 26);
    g.fillStyle(lit ? GOLD : 0x3b4b63, 1).fillCircle(x, top - 8, 11);
    g.lineStyle(2, DARK, 1).strokeCircle(x, top - 8, 11);
    if (!lit) return;
    this.floor.lineStyle(4, GOLD, 0.9).beginPath();
    this.floor.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * tenths) / 10).strokePath();
  }

  /** The paler stretch of a hollow wall, with dust trickling from it. */
  private pale(at: Point, now: number): void {
    const from = toScreen(at.x, at.y - 20);
    const to = toScreen(at.x, at.y + 20);
    const g = (this.hollow ??= this.scene.add.graphics());
    g.clear()
      .setVisible(true)
      .setDepth(at.x + at.y + 20);
    const quad = [
      new Phaser.Math.Vector2(from.x, from.y - 14),
      new Phaser.Math.Vector2(to.x, to.y - 14),
      new Phaser.Math.Vector2(to.x, to.y - 52),
      new Phaser.Math.Vector2(from.x, from.y - 52),
    ];
    g.fillStyle(CHALK, 0.28).fillPoints(quad, true);
    g.lineStyle(2, CHALK, 0.5).strokePoints(quad, true);
    for (let i = 0; i < 6; i++) {
      const fall = (now / 900 + i / 6) % 1;
      const along = ((i * 37) % 10) / 10;
      const x = from.x + (to.x - from.x) * along;
      const y = from.y + (to.y - from.y) * along - 40 + fall * 44;
      g.fillStyle(CHALK, 0.8 * (1 - fall)).fillCircle(x, y, 2);
    }
  }

  /** A chest on the floor; opened, it shines. */
  private chest(at: Point, open: boolean): void {
    const { x, y } = toScreen(at.x, at.y);
    // Among the walls by where it stands, so that what is left of them hides it.
    const g = (this.hollow ??= this.scene.add.graphics());
    g.clear()
      .setVisible(true)
      .setDepth(at.x + at.y);
    g.fillStyle(DARK, 0.7).fillEllipse(x, y + 4, 52, 22);
    g.fillStyle(0x6b4423, 1).fillRect(x - 18, y - 20, 36, 22);
    g.fillStyle(open ? GOLD : 0x8a5a2e, 1).fillRect(x - 18, y - (open ? 34 : 28), 36, 9);
    g.lineStyle(2, DARK, 1).strokeRect(x - 18, y - 20, 36, 22);
    g.fillStyle(GOLD, 1).fillRect(x - 3, y - 18, 6, 8);
    if (open) g.fillStyle(GOLD, 0.3).fillCircle(x, y - 24, 24);
  }

  /** A chalk lantern over a barrel. */
  private chalk(barrel: Point): void {
    const { x, y } = toScreen(barrel.x, barrel.y);
    const g = this.marks;
    g.lineStyle(3, CHALK, 0.95).strokeCircle(x, y - 62, 9);
    g.lineBetween(x - 6, y - 74, x + 6, y - 74).lineBetween(x, y - 74, x, y - 71);
    g.fillStyle(CHALK, 0.95).fillCircle(x, y - 62, 3);
  }
}
