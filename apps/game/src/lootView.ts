/** Barrels, crates, what lay in them and the traps, on top of the scenery. */
import Phaser from "phaser";
import { TrapPhase, TRAP_HALF, type Room } from "@couch-crawl/sim";
import { RARITY_COLORS } from "./gearText";
import { ATLAS, fit, hasPage, pageOf, secretPage, sprite } from "./art";
import { floorShade } from "./decor";
import { placeLook } from "./places";
import { leastLight, secretFrame } from "./secretLooks";
import { LITTER_DEPTH, STONE_TINT, dim } from "./scenery";
import { Smalls, chestFrame } from "./smalls";
import { toScreen } from "./view";

export interface LootState {
  broken: ReadonlySet<number>;
  /** Phase by trap index; armed ones are left out. */
  traps: ReadonlyMap<number, number>;
  /** Those of others are left out. */
  drops: readonly { x: number; y: number; kind: number; rarity?: number }[];
}

const DROP_FRAMES = ["dropPotion", "dropGold", "dropItem"];
/**
 * The chest with gear in it: how large it is, and the least light on it, which is that of the floor.
 * What shines out of it has the colour of the rarity and needs no light.
 */
const CHEST_SIZE = 1.2;
const CHEST_LIGHT = 0x8c867e;
const SHINING = 0xffffff;

export class LootView {
  private containers: Phaser.GameObjects.Image[] = [];
  private traps: Phaser.GameObjects.Image[] = [];
  private drops: Phaser.GameObjects.Image[] = [];
  private readonly chests: Smalls;
  private readonly marks: Phaser.GameObjects.Graphics;
  private laid: Room | undefined;
  private wasBroken = new Set<number>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    /** The scout's eye: armed traps are marked. */
    private readonly seesTraps: boolean,
    /** Barrels and crates cast shadows while they stand. */
    private readonly stand: (image: Phaser.GameObjects.Image, on: boolean) => void,
  ) {
    this.chests = new Smalls(scene, lit, CHEST_LIGHT);
    this.marks = scene.add.graphics().setDepth(LITTER_DEPTH + 0.5);
  }

  private image(frame: string, x: number, y: number, depth: number): Phaser.GameObjects.Image {
    const at = toScreen(x, y);
    return sprite(this.scene, frame, at.x, at.y).setDepth(depth);
  }

  private lay(room: Room): void {
    for (const image of this.containers) this.stand(image, false);
    for (const image of [...this.containers, ...this.traps]) image.destroy();
    this.laid = room;
    this.wasBroken = new Set();
    this.containers = room.containers.map((c) => this.image(c.kind, c.x, c.y, c.x + c.y));
    for (const image of this.containers) this.stand(image, true);
    const stone = placeLook(room.level).trap.stone ? STONE_TINT : 0xffffff;
    this.traps = room.traps.map((t) => {
      // Tinted like the floor around it, so that it belongs to it.
      const [column, row] = [Math.floor(t.x / room.tile), Math.floor(t.y / room.tile)];
      return this.image("trapSpikesArmed", t.x, t.y, LITTER_DEPTH)
        .setTint(dim(stone, floorShade(room, column, row)))
        .setVisible(false);
    });
  }

  view(room: Room, state: LootState, time: number): void {
    if (this.laid?.walls !== room.walls) this.lay(room);
    const lit = this.lit();
    const look = placeLook(room.level);
    // The room has the same barrels and crates on its own page.
    const page = (frame: string): string => pageOf(this.scene, [look.page], frame) ?? ATLAS;
    this.containers.forEach((image, i) => {
      const broken = state.broken.has(i);
      if (broken !== this.wasBroken.has(i)) {
        // Both ways: a new run or floor has them whole again.
        const { x, y } = room.containers[i]!;
        image.setDepth(broken ? LITTER_DEPTH : x + y);
        // What is left of a broken one lies flat.
        this.stand(image, !broken);
        if (broken) this.wasBroken.add(i);
        else this.wasBroken.delete(i);
      }
      const { kind, chalk } = room.containers[i]!;
      // Those of the secret have a sign on them, and are found in the dark.
      const marked = chalk && secretPage(this.scene, room.level ?? 0);
      const frame = marked
        ? secretFrame(room.level!, broken ? "BarrelBroken" : "Barrel")
        : broken
          ? `${kind}Broken`
          : kind;
      const home = marked || page(frame);
      if (image.texture.key !== home || image.frame.name !== frame) {
        fit(image.setTexture(home, frame)).setTint2(marked ? leastLight(room.level!) : 0);
      }
      image.setLighting(lit);
    });
    this.marks.clear();
    // Spikes stand in while the page of the place is still loading.
    const trapFrames = hasPage(this.scene, look.page) ? look.trap : placeLook(1).trap;
    this.traps.forEach((image, i) => {
      const trap = room.traps[i]!;
      const phase = state.traps.get(i) ?? TrapPhase.Armed;
      // Unseen while armed, except to the scout; everybody sees it click and strike.
      const frame = phase === TrapPhase.Up ? trapFrames.up : trapFrames.armed;
      fit(image.setTexture(page(frame), frame))
        .setVisible(phase !== TrapPhase.Armed || this.seesTraps)
        // Spikes stand up from the floor, so they sort with the figures.
        // Sorted by the plate's far corner, so it never covers who stands on it.
        .setDepth(phase === TrapPhase.Up ? trap.x + trap.y - TRAP_HALF * 2 : LITTER_DEPTH)
        .setLighting(lit);
      if (phase === TrapPhase.Warning) this.outline(trap, 0xff3b30, time % 160 < 90 ? 0.9 : 0.3);
      else if (phase === TrapPhase.Armed && this.seesTraps) this.outline(trap, 0xffd23b, 0.8);
    });
    // Sprites are kept and reused: many finds can lie about.
    state.drops.forEach((drop, i) => {
      const image = (this.drops[i] ??= this.image(DROP_FRAMES[0]!, 0, 0, 0));
      const at = toScreen(drop.x, drop.y);
      const tint = drop.rarity ? RARITY_COLORS[drop.rarity]! : 0xffffff;
      const depth = drop.x + drop.y;
      const chest = DROP_FRAMES[drop.kind] === "dropItem" && this.chests.ready;
      if (chest) {
        this.chests.put(chestFrame(room.level), at.x, at.y, { depth, size: CHEST_SIZE });
        const look = { depth: depth + 0.0001, size: CHEST_SIZE, tint, least: SHINING };
        this.chests.put("strongboxLight", at.x, at.y, look);
      }
      image
        .setFrame(DROP_FRAMES[drop.kind]!)
        .setPosition(at.x, at.y - 3 + Math.sin(time / 200 + drop.x) * 2)
        .setDepth(depth)
        .setTint(tint)
        .setVisible(!chest);
      // As many pips as the rarity counts, for those who cannot tell the colours apart.
      const rarity = drop.rarity ?? 0;
      this.marks.fillStyle(RARITY_COLORS[rarity] ?? 0xffffff, 1);
      for (let pip = 0; pip < rarity; pip++) {
        this.marks.fillCircle(at.x + (pip - (rarity - 1) / 2) * 9, at.y + 12, 3);
      }
    });
    this.chests.done();
    for (let i = state.drops.length; i < this.drops.length; i++) this.drops[i]!.setVisible(false);
  }

  private outline(trap: { x: number; y: number }, color: number, alpha: number): void {
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([dx, dy]) => {
      const at = toScreen(trap.x + dx! * TRAP_HALF, trap.y + dy! * TRAP_HALF);
      return new Phaser.Math.Vector2(at.x, at.y);
    });
    this.marks.lineStyle(3, color, alpha);
    this.marks.strokePoints(corners, true);
  }
}
