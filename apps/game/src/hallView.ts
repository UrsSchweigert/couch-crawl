/** The Lantern King's hall: plates, embers and his shield. None of it is warning red. */
import { isCalm } from "./calm";
import Phaser from "phaser";
import { HeroClass, type HallState } from "@couch-crawl/protocol";
import { PLATE_RADIUS, PlateLook, Puzzle, plateAt, type Point, type Room } from "@couch-crawl/sim";
import { fit, sprite } from "./art";
import { placeLook } from "./places";
import { FONT } from "./fonts";
import { SHADE_DEPTH } from "./depths";
import { Pool } from "./imagePool";
import { Smalls } from "./smalls";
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
/** World units a plate's picture was painted for. */
const PAINTED_RADIUS = 18.75;
/** Never quite dark: what lies there has to be found. */
const GLOW = 0x707080;
const EMBER = 0xffa030;
const EMBER_CORE = 0xffe08a;
/** A coal is brighter than the hall it lies in, and this large. */
const COAL_LIGHT = 0xd8d0cc;
const COAL_SIZE = 1.45;
/** One that is carried is smaller, and so is its fire: it stays under the chin. */
const HELD = { coal: 1.15, fire: 0.6 };
const COALS = 2;
/** The soft shadow under one that lies on the floor. It is a light itself, so it casts no other. */
const COAL_SHADE = 0.42;
/** Screen pixels over the feet at which a hero holds one: in the hands. */
const HANDS = 32;
const SHIELD = 0xa8d8ff;

/** Of a coal: how far aside in screen pixels, how high, and the colour. */
const FLAMES = [
  [-8, 20, EMBER],
  [7, 23, EMBER],
  [0, 34, EMBER],
  [1, 22, EMBER_CORE],
] as const;

export class HallRenderer {
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly air: Phaser.GameObjects.Graphics;
  /** Whether coals burn in the hall: names and bars are then drawn over them. */
  embersShown = false;
  /** Where the plates and bowls of this hall are. */
  private page = "";
  /** A bowl of this hall, lit; the cold one's name says so. */
  private fire = "";
  private readonly coals: Smalls;
  private readonly shades: Pool;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly plates: Phaser.GameObjects.Image[] = [];
  private readonly bowls: Phaser.GameObjects.Image[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
  ) {
    this.coals = new Smalls(scene, lit, COAL_LIGHT);
    this.shades = new Pool(() => sprite(scene, "shade").setDepth(SHADE_DEPTH + 0.02));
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
    this.embersShown = !!hall && (hall.embers.length > 0 || hall.hands.length > 0);
    // Not `for of`: only plates with something to say have a label, so there are gaps in the list.
    this.labels.forEach((label) => label.setVisible(false));
    for (const image of [...this.plates, ...this.bowls]) image.setVisible(false);
    if (!hall || !room.arena) {
      this.coals.done();
      this.shades.done();
      return;
    }
    const look = placeLook(room.level);
    this.page = look.page;
    this.fire = look.lamp?.frame ?? "";
    const painted = this.scene.textures.exists(this.page);
    hall.plates.forEach(([spot, look, wants], i) => {
      const at = plateAt(room, spot);
      const { fill, alpha, line } = LOOKS[look as keyof typeof LOOKS] ?? LOOKS[PlateLook.Dark];
      const pulse =
        look === PlateLook.Glowing && !isCalm() ? 0.85 + 0.15 * Math.sin(time / 180) : 1;
      if (painted) {
        this.plate(i, at, look);
        // One after the other catches fire as the embers come in.
        if (hall.puzzle === Puzzle.Embers)
          this.bowl(i, at, i * hall.need < hall.done * hall.plates.length);
      }
      this.floor.fillStyle(fill, alpha * pulse * (painted ? 0.4 : 1));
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
          fontFamily: FONT,
          fontStyle: "bold",
          fontSize: "20px",
          color: "#ffffff",
          stroke: "#000000",
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(AIR_DEPTH));
      const middle = toScreen(at.x, at.y);
      label.setText(text).setPosition(middle.x, middle.y).setVisible(true);
    });
    for (const [id, x, y] of hall.embers) {
      const at = toScreen(x, y);
      if (this.coals.ready) fit(this.shades.next(), COAL_SHADE).setPosition(at.x, at.y);
      this.ember(at, id, time);
    }
    for (const hero of heroes) {
      if (!hall.hands.includes(hero.slot)) continue;
      const at = toScreen(hero.x, hero.y);
      this.ember({ x: at.x, y: at.y - HANDS }, hero.slot, time, HELD);
    }
    this.coals.done();
    this.shades.done();
    if (hall.until === 0 && king) {
      const at = toScreen(king.x, king.y);
      this.air.fillStyle(SHIELD, 0.12);
      this.air.fillEllipse(at.x, at.y - 80, 190, 230);
      this.air.lineStyle(4, SHIELD, 0.6 + (isCalm() ? 0 : 0.2 * Math.sin(time / 250)));
      this.air.strokeEllipse(at.x, at.y - 80, 190, 230);
    }
  }

  private image(
    pool: Phaser.GameObjects.Image[],
    index: number,
    at: Point,
  ): Phaser.GameObjects.Image {
    const image = (pool[index] ??= sprite(this.scene, "shade").setTint2(GLOW));
    const middle = toScreen(at.x, at.y);
    return image.setPosition(middle.x, middle.y).setVisible(true);
  }

  private plate(index: number, at: Point, look: number): void {
    const dark = look === PlateLook.Dark;
    const image = this.image(this.plates, index, at);
    fit(
      image.setTexture(this.page, dark ? "finalPlateUnlit" : "finalPlateLit"),
      PLATE_RADIUS / PAINTED_RADIUS,
    )
      .setDepth(PLATE_DEPTH - 0.01)
      // Lit ones shine by themselves.
      .setLighting(dark && this.lit())
      .setTint(look === PlateLook.Done ? LOOKS[look].fill : 0xffffff);
  }

  private bowl(index: number, at: Point, burning: boolean): void {
    fit(
      this.image(this.bowls, index, at).setTexture(
        this.page,
        burning ? this.fire : this.fire.replace(/Lit$/, "Unlit"),
      ),
    )
      .setDepth(at.x + at.y)
      .setLighting(this.lit() && !burning);
  }

  /** A burning coal, on the floor or in somebody's hands. `id` tells its picture. */
  private ember(
    { x, y }: Point,
    id: number,
    time: number,
    { coal, fire } = { coal: COAL_SIZE, fire: 1 },
  ): void {
    const flicker = isCalm() ? 1 : 1 + 0.15 * Math.sin(time / 70 + x);
    this.air.fillStyle(EMBER, 0.3);
    this.air.fillCircle(x, y - 10, (this.coals.ready ? 24 * Math.sqrt(fire) : 18) * flicker);
    if (this.coals.ready) {
      // Tongues of flame behind it, each at its own pace.
      for (const [side, high, color] of FLAMES) {
        const lick = isCalm() ? 1 : 1 + 0.3 * Math.sin(time / 90 + side * 2 + x);
        const lean = isCalm() ? 0 : 3 * Math.sin(time / 130 + side);
        this.air.fillStyle(color, 0.85);
        this.air.fillTriangle(
          x + side - 5,
          y - 13,
          x + side + 5,
          y - 13,
          x + side * 0.7 + lean,
          y - 13 - high * fire * lick,
        );
      }
      const look = { depth: AIR_DEPTH + 0.01, size: coal };
      this.coals.put(`coal${id % COALS}`, x, y, look);
      return;
    }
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
