/** Barrels, crates, what lay in them and the traps, on top of the scenery. */
import Phaser from "phaser";
import { TrapPhase, TRAP_HALF, type Room } from "@couch-crawl/sim";
import { MISSILE_FLOOR_DEPTH } from "./depths";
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
/** The chest with gear in it: how large it is, and the least light on it, that of the floor. */
const CHEST_SIZE = 1.2;
/** How wide the soft shadows are; a chest is low, so its own has to come out from under it. */
const BARREL_SHADE = 0.55;
const CHEST_SHADE = 1.1;
const CHEST_LIGHT = 0x8c867e;
/**
 * How good the gear is: one to five pips under it, all of the same gold, with a dark rim for snow. Over
 * the plates of the last hall, under the warnings.
 */
const PIP = { color: 0xffc83d, rim: 0x1c120a, size: 3.2, apart: 10, down: 15 };
const PIP_DEPTH = MISSILE_FLOOR_DEPTH + 0.05;

export class LootView {
  private containers: Phaser.GameObjects.Image[] = [];
  private traps: Phaser.GameObjects.Image[] = [];
  private drops: Phaser.GameObjects.Image[] = [];
  private readonly chests: Smalls;
  private readonly pips: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Graphics;
  private laid: Room | undefined;
  private wasBroken = new Set<number>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lit: () => boolean,
    /** The scout's eye: armed traps are marked. */
    private readonly seesTraps: boolean,
    /** Barrels and crates cast shadows while they stand, and so do chests while they are shown. */
    private readonly stand: (
      image: Phaser.GameObjects.Image,
      on: boolean,
      /** Of the soft shadow at its foot. */
      wide: number,
    ) => void,
  ) {
    this.chests = new Smalls(scene, lit, CHEST_LIGHT, (image) => stand(image, true, CHEST_SHADE));
    this.pips = scene.add.graphics().setDepth(PIP_DEPTH);
    this.marks = scene.add.graphics().setDepth(LITTER_DEPTH + 0.5);
  }

  private image(frame: string, x: number, y: number, depth: number): Phaser.GameObjects.Image {
    const at = toScreen(x, y);
    return sprite(this.scene, frame, at.x, at.y).setDepth(depth);
  }

  private lay(room: Room): void {
    for (const image of this.containers) this.stand(image, false, BARREL_SHADE);
    for (const image of [...this.containers, ...this.traps]) image.destroy();
    this.laid = room;
    this.wasBroken = new Set();
    this.containers = room.containers.map((c) => this.image(c.kind, c.x, c.y, c.x + c.y));
    for (const image of this.containers) this.stand(image, true, BARREL_SHADE);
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
        this.stand(image, !broken, BARREL_SHADE);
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
    this.pips.clear();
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
      const depth = drop.x + drop.y;
      const chest = DROP_FRAMES[drop.kind] === "dropItem" && this.chests.ready;
      if (chest) this.chests.put(chestFrame(room.level), at.x, at.y, { depth, size: CHEST_SIZE });
      image
        .setFrame(DROP_FRAMES[drop.kind]!)
        .setPosition(at.x, at.y - 3 + Math.sin(time / 200 + drop.x) * 2)
        .setDepth(depth)
        .setVisible(!chest);
      this.pip(at.x, at.y + PIP.down, drop.rarity ?? 0);
    });
    this.chests.done();
    for (let i = state.drops.length; i < this.drops.length; i++) this.drops[i]!.setVisible(false);
  }

  private pip(x: number, y: number, count: number): void {
    for (const [color, size] of [
      [PIP.rim, PIP.size + 1.6],
      [PIP.color, PIP.size],
    ] as const) {
      this.pips.fillStyle(color, 1);
      for (let i = 0; i < count; i++)
        this.pips.fillCircle(x + (i - (count - 1) / 2) * PIP.apart, y, size);
    }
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
