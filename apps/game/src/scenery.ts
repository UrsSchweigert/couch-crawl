/**
 * The room as the player sees it: floor, walls, braziers, their light and embers. All of it is
 * decoration on the client; walls that stop anybody are in the simulation.
 */
import Phaser from "phaser";
import { doorLeaf, type Door, type Room } from "@couch-crawl/sim";
import { sprite } from "./art";
import { toScreen } from "./view";
import { isDrawn, wallMask } from "./wallShape";

export const FLOOR_DEPTH = -10;
/** Beyond the light radius it is almost dark; braziers make their own small pools. */
const AMBIENT = 0x1a1a26;
/** How far the own hero sees, on screen. */
const HERO_LIGHT_RADIUS = 620;
const AMBIENT_OFF = 0xffffff;
/** Unlit sprites are flat and bright; the room is toned down so the figures stand out. */
const UNLIT_ROOM_TINT = 0x74748a;
/** The stone is darker than rendered: the dark should feel deep. */
const FLOOR_TINT = 0xb4aaa6;
/** Doors keep their colour, so they stand out from the stone. */
const DOOR_TINT = 0xffd0a0;
/** A wall or door in front of the own hero lets them show through. */
const SEE_THROUGH = 0.3;
/** The door sprites are 30 degrees apart. */
const SWING_STEPS = 3;
const SWING_STEP_MS = 60;
const TORCH_COLOR = 0xff9a45;
const TORCH_RADIUS = 400;
const TORCH_HEIGHT = 70;
/** Where the flame sits above the foot of a brazier, in pixels. */
const FLAME_RISE = 66;
/** The floor tile's sprite covers this many cells along each side. */
const TILE_CELLS = 2;
/** Sprites are shown and hidden in square blocks of this many world units. */
const BLOCK = 320;
/** World units from the camera's centre within which a block can be on screen. */
const SIGHT = 520 + BLOCK;
type Thing = Phaser.GameObjects.Image | Phaser.GameObjects.Particles.ParticleEmitter;

interface Swing {
  door: Door;
  image: Phaser.GameObjects.Image;
  /** 0 shut, SWING_STEPS open. */
  step: number;
}

interface Block {
  x: number;
  y: number;
  things: Thing[];
  visible: boolean;
}

/**
 * Where braziers stand: in two opposite corners of most chambers. Taken from the walls, so
 * that everybody sees them in the same places.
 */
function braziers(room: Room): { x: number; y: number }[] {
  const found: { x: number; y: number }[] = [];
  const solid = (c: number, r: number): boolean => room.walls[r * room.columns + c]!;
  const taken = (x: number, y: number): boolean =>
    found.some((b) => Math.hypot(b.x - x, b.y - y) < room.tile * 9);
  for (let r = 2; r < room.rows - 2; r++) {
    for (let c = 2; c < room.columns - 2; c++) {
      if (solid(c, r)) continue;
      const corner =
        (solid(c - 1, r) && solid(c, r - 1) && !solid(c + 4, r) && !solid(c, r + 4)) ||
        (solid(c + 1, r) && solid(c, r + 1) && !solid(c - 4, r) && !solid(c, r - 4));
      if (!corner) continue;
      // A step out of the corner, or the walls would hide its foot.
      const inward = solid(c - 1, r) ? 1.5 : -0.5;
      const x = (c + inward) * room.tile;
      const y = (r + inward) * room.tile;
      // Not in front of a door.
      const byDoor = room.doors.some((d) => Math.hypot(d.x - x, d.y - y) < room.tile * 4);
      if (!byDoor && !taken(x, y)) found.push({ x, y });
    }
  }
  return found;
}

/**
 * Phaser's lights fall off in a circle on the screen. The floor is seen at 30 degrees, so a
 * pool of light on it is an ellipse twice as wide as high: stretch the vertical distance in
 * the light shader. Must run before anything lit is first drawn.
 */
function makeLightsElliptical(renderer: Phaser.Renderer.WebGL.WebGLRenderer): boolean {
  const node = renderer.renderNodes.getNode("BatchHandlerQuad") as unknown as {
    programManager: { getAddition(name: string): { additions: { fragmentHeader: string } } };
  };
  const additions = node.programManager.getAddition("DefineLights").additions;
  const line = "vec3 lightNormal = normalize(lightDir);";
  if (!additions.fragmentHeader.includes(line)) return false;
  additions.fragmentHeader = additions.fragmentHeader.replace(
    line,
    `lightDir.y *= 2.0;\n            ${line}`,
  );
  return true;
}

export class Scenery {
  lit = false;
  private room: Room | undefined;
  private readonly tiles: Phaser.GameObjects.Image[] = [];
  /** Walls and doors by cell. */
  private upright = new Map<number, Phaser.GameObjects.Image>();
  private faded: Phaser.GameObjects.Image[] = [];
  /** By index of the room's doors. */
  private doors: Swing[] = [];
  private swungAt = 0;
  private blocks = new Map<string, Block>();
  private readonly figures = new Set<Phaser.GameObjects.Image>();
  private torches: Phaser.GameObjects.Light[] = [];
  private embers: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private heroLight: Phaser.GameObjects.Light | undefined;
  /** False without WebGL: no lighting and no tint. */
  readonly possible: boolean;

  constructor(private readonly scene: Phaser.Scene) {
    const renderer = scene.renderer;
    // Without WebGL there is no lighting at all.
    this.possible = renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer;
    if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      if (!makeLightsElliptical(renderer)) console.warn("light shader changed: round lights");
    }
    this.spark();
  }

  /** Throws the last floor away and lays out this one. */
  build(room: Room): void {
    for (const block of this.blocks.values()) for (const thing of block.things) thing.destroy();
    for (const light of this.torches) this.scene.lights.removeLight(light);
    this.blocks = new Map();
    this.tiles.length = 0;
    this.torches = [];
    this.embers = [];
    this.doors = [];
    this.upright.clear();
    this.faded = [];
    this.room = room;
    this.floor(room);
    this.walls(room);
    this.fires(room);
    this.setLit(this.lit);
  }

  private keep(x: number, y: number, thing: Thing): void {
    const column = Math.floor(x / BLOCK);
    const row = Math.floor(y / BLOCK);
    const key = `${column}:${row}`;
    let block = this.blocks.get(key);
    if (!block) {
      block = { x: (column + 0.5) * BLOCK, y: (row + 0.5) * BLOCK, things: [], visible: true };
      this.blocks.set(key, block);
    }
    block.things.push(thing);
  }

  private tile(frame: string, x: number, y: number, depth: number): Phaser.GameObjects.Image {
    const at = toScreen(x, y);
    const image = sprite(this.scene, frame, at.x, at.y).setDepth(depth);
    this.tiles.push(image);
    this.keep(x, y, image);
    return image;
  }

  private floor(room: Room): void {
    const step = TILE_CELLS * room.tile;
    for (let row = 0; row < room.rows; row += TILE_CELLS) {
      for (let column = 0; column < room.columns; column += TILE_CELLS) {
        // Also under walls that stand beside a floor: they are thinner than their cell.
        const open = [0, 1].some((dx) =>
          [0, 1].some(
            (dy) =>
              isDrawn(room, column + dx, row + dy) || this.isFloor(room, column + dx, row + dy),
          ),
        );
        if (!open) continue;
        const x = (column / TILE_CELLS + 0.5) * step;
        const y = (row / TILE_CELLS + 0.5) * step;
        const variant = (column * 7 + row * 13) % 4;
        this.tile(`floor${variant}`, x, y, FLOOR_DEPTH);
      }
    }
  }

  private isFloor(room: Room, column: number, row: number): boolean {
    if (column >= room.columns || row >= room.rows) return false;
    return !room.walls[row * room.columns + column];
  }

  /** Only walls that face a floor; what lies behind them stays black. */
  private walls(room: Room): void {
    const doorCells = new Set(room.doors.flatMap((door) => door.cells));
    const place = (frame: string, column: number, row: number): Phaser.GameObjects.Image => {
      const x = (column + 0.5) * room.tile;
      const y = (row + 0.5) * room.tile;
      // Sorted against the figures by distance down the screen.
      const image = this.tile(frame, x, y, x + y);
      this.upright.set(row * room.columns + column, image);
      return image;
    };
    for (let row = 0; row < room.rows; row++) {
      for (let column = 0; column < room.columns; column++) {
        if (!isDrawn(room, column, row)) continue;
        const mask = wallMask(room, column, row, doorCells);
        place(mask === 0 ? "pillar" : `wall${mask}`, column, row);
      }
    }
    this.doors = room.doors.map((door) => {
      const { hinge } = doorLeaf(room, door, false);
      const open = !room.solid[door.cells[0]!];
      const image = this.tile("door0", hinge.x, hinge.y, 0);
      // Faded like the walls, by the cell it closes.
      this.upright.set(door.cells[0]!, image);
      const swing = { door, image, step: open ? SWING_STEPS : 0 };
      this.pose(room, swing);
      return swing;
    });
  }

  /** The leaf at its step of the swing: sorted by where its middle then is. */
  private pose(room: Room, swing: Swing): void {
    const turn = (swing.step / SWING_STEPS) * 90;
    const alongX = swing.door.cells[1]! - swing.door.cells[0]! === 1;
    // Degrees from +x towards +y: a door across x swings 0 to 90, one across y back to 0.
    const angle = alongX ? turn : 90 - turn;
    swing.image.setFrame(`door${Math.round(angle / 30) * 30}`);
    const { hinge } = doorLeaf(room, swing.door, false);
    const radians = (angle * Math.PI) / 180;
    const half = (swing.door.cells.length * room.tile) / 2;
    swing.image.setDepth(hinge.x + hinge.y + half * (Math.cos(radians) + Math.sin(radians)));
  }

  /** One step per few frames towards open or shut. */
  private swingDoors(room: Room, time: number): void {
    if (time - this.swungAt < SWING_STEP_MS) return;
    this.swungAt = time;
    for (const swing of this.doors) {
      const to = room.solid[swing.door.cells[0]!] ? 0 : SWING_STEPS;
      if (swing.step === to) continue;
      swing.step += Math.sign(to - swing.step);
      this.pose(room, swing);
    }
  }

  /** Walls and doors that would hide the own hero turn see-through. */
  private fade(room: Room, hero: { x: number; y: number }): void {
    for (const image of this.faded) image.setAlpha(1);
    this.faded = [];
    const column = Math.floor(hero.x / room.tile);
    const row = Math.floor(hero.y / room.tile);
    for (let dr = -2; dr <= 6; dr++) {
      for (let dc = -2; dc <= 6; dc++) {
        const image = this.upright.get((row + dr) * room.columns + column + dc);
        if (!image) continue;
        const x = (column + dc + 0.5) * room.tile;
        const y = (row + dr + 0.5) * room.tile;
        const nearer = x + y - hero.x - hero.y;
        const aside = Math.abs(x - y - (hero.x - hero.y));
        if (nearer > 0 && nearer < 130 && aside < 55) {
          this.faded.push(image.setAlpha(SEE_THROUGH));
        }
      }
    }
  }

  private fires(room: Room): void {
    for (const { x, y } of braziers(room)) {
      const at = toScreen(x, y);
      this.tile("brazier", x, y, x + y);
      this.torches.push(
        this.scene.lights.addLight(at.x, at.y, TORCH_RADIUS, TORCH_COLOR, 2, TORCH_HEIGHT),
      );
      const emitter = this.scene.add
        .particles(at.x, at.y - FLAME_RISE, "spark", {
          lifespan: { min: 500, max: 1100 },
          speedY: { min: -50, max: -20 },
          speedX: { min: -12, max: 12 },
          scale: { start: 1, end: 0 },
          alpha: { start: 0.9, end: 0 },
          tint: [0xffd060, 0xff7a20],
          frequency: 120,
          blendMode: "ADD",
        })
        .setDepth(x + y + 0.5);
      this.embers.push(emitter);
      this.keep(x, y, emitter);
    }
  }

  /** A soft dot for the embers, drawn in code. */
  private spark(): void {
    if (this.scene.textures.exists("spark")) return;
    const g = this.scene.make.graphics({}, false);
    g.fillStyle(0xffffff, 0.4);
    g.fillCircle(4, 4, 4);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(4, 4, 2);
    g.generateTexture("spark", 8, 8);
    g.destroy();
  }

  /** A figure that is lit like the room. Characters stay a little brighter than the floor. */
  figure(frame: string): Phaser.GameObjects.Image {
    const image = sprite(this.scene, frame).setLighting(this.lit);
    this.figures.add(image);
    return image;
  }

  setLit(on: boolean): void {
    this.lit = on && this.possible;
    if (this.lit) this.scene.lights.enable();
    else this.scene.lights.disable();
    this.scene.lights.setAmbientColor(this.lit ? AMBIENT : AMBIENT_OFF);
    for (const tile of this.tiles) {
      const tint = tile.frame.name.startsWith("door") ? DOOR_TINT : FLOOR_TINT;
      tile.setLighting(this.lit).setTint(this.lit ? tint : UNLIT_ROOM_TINT);
    }
    for (const figure of this.figures) figure.setLighting(this.lit);
    for (const block of this.blocks.values()) this.show(block, block.visible);
  }

  private show(block: Block, visible: boolean): void {
    block.visible = visible;
    for (const thing of block.things) {
      thing.setVisible(visible);
      if (thing instanceof Phaser.GameObjects.Particles.ParticleEmitter) {
        thing.setVisible(visible && this.lit);
        thing.emitting = visible && this.lit;
      }
    }
  }

  /** Once per frame: what is near, which doors are open, flicker and the hero's light. */
  view(centre: { x: number; y: number }, time: number): void {
    if (this.room) this.swingDoors(this.room, time);
    for (const block of this.blocks.values()) {
      const near = Math.hypot(block.x - centre.x, block.y - centre.y) <= SIGHT;
      if (near !== block.visible) this.show(block, near);
    }
    const room = this.room;
    if (!room) return;
    this.fade(room, centre);
  }

  /** Flicker, and a soft light that goes with the own hero. */
  update(time: number, hero: { x: number; y: number } | undefined): void {
    if (!this.lit) return;
    const t = time / 1000;
    this.torches.forEach((light, i) => {
      light.intensity = 2 + 0.2 * Math.sin(t * 13 + i * 2) + 0.12 * Math.sin(t * 31 + i * 5);
    });
    if (!hero) return;
    this.heroLight ??= this.scene.lights.addLight(0, 0, HERO_LIGHT_RADIUS, 0xffe2c0, 1.6, 180);
    const at = toScreen(hero.x, hero.y);
    this.heroLight.setPosition(at.x, at.y);
  }
}
