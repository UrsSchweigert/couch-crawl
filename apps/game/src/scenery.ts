/**
 * The room as the player sees it: floor, walls, fires, their light and embers, and decoration.
 * All of it is on the client only; walls that stop anybody are in the simulation. What stands
 * where is worked out in decor.ts.
 */
import Phaser from "phaser";
import { doorLeaf, type Door, type Point, type Room } from "@couch-crawl/sim";
import { sprite } from "./art";
import { type Fire, decorations, fires, floorFrame, floorShade, wallFrame } from "./decor";
import { DOOR_HALF, WALL_HALF, hidesHero } from "./seeThrough";
import { VIEW_SCALE, toScreen } from "./view";
import { isDrawn } from "./wallShape";

export const FLOOR_DEPTH = -10;
/** On the floor, but under every mark and ring: stains and litter, then soft shadows. */
export const LITTER_DEPTH = FLOOR_DEPTH + 0.2;
const SHADE_DEPTH = FLOOR_DEPTH + 0.4;
/**
 * Halos and embers lie over the whole room, like glare: together they are one draw call, while
 * each one sorted between the walls would split the room into two more.
 */
const GLARE_DEPTH = 40000;
/** Beyond the light radius it is almost dark, and cold; fires make their own warm pools. */
const AMBIENT = 0x11141f;
const AMBIENT_OFF = 0xffffff;
/** How far the own hero sees, on screen. */
const HERO_LIGHT_RADIUS = 620;
const HERO_LIGHT_COLOR = 0xffdcb4;
/** Unlit sprites are flat and bright; the room is toned down so the figures stand out. */
const UNLIT_ROOM_TINT = 0x74748a;
/** The stone is darker than rendered: the dark should feel deep. */
export const STONE_TINT = 0xc8beb6;
/** Doors keep their colour, so they stand out from the stone. */
const DOOR_TINT = 0xffd8b0;
const NO_TINT = 0xffffff;
/** A wall or door in front of the own hero lets them show through. */
const SEE_THROUGH = 0.3;
/** Milliseconds for a piece to turn see-through or solid again. */
const FADE_MS = 140;
/** The door sprites are 15 degrees apart. */
const SWING_STEPS = 6;
const SWING_STEP_MS = 30;
const FLAME_FRAMES = 8;
const FLAME_FRAME_MS = 85;
const FIRES = {
  brazier: { color: 0xff9a4a, radius: 380, intensity: 2.6, height: 80, flame: 1, halo: 1.9 },
  torch: { color: 0xff9440, radius: 260, intensity: 2.2, height: 70, flame: 0.62, halo: 1.3 },
};
/** The floor tile's sprite covers this many cells along each side. */
const TILE_CELLS = 2;
/** Sprites are shown and hidden in square blocks of this many world units. */
const BLOCK = 160;
/** Pixels by which a sprite or halo may reach beyond the block its foot stands in. */
const REACH = 130;
type Thing = Phaser.GameObjects.Image | Phaser.GameObjects.Particles.ParticleEmitter;
const HALO_ALPHA = 0.32;

/** A wall or door with all that hangs on it. */
interface Upright extends Point {
  /** Half its width, see seeThrough.ts. */
  half: number;
  images: Phaser.GameObjects.Image[];
  /** A torch's halo, which is see-through to begin with. */
  halo?: Phaser.GameObjects.Image;
  alpha: number;
}

interface Burning {
  fire: Fire;
  light: Phaser.GameObjects.Light;
  flame: Phaser.GameObjects.Image;
}

interface Swing {
  door: Door;
  image: Phaser.GameObjects.Image;
  upright: Upright;
  /** 0 shut, SWING_STEPS open. */
  step: number;
}

interface Block {
  x: number;
  y: number;
  things: Thing[];
  visible: boolean;
}

/** Changes to Phaser's light shader, as [original line, replacement]. */
const LIGHT_PATCHES = [
  // Phaser's lights fall off in a circle on the screen. The floor is seen at 30 degrees, so a
  // pool of light on it is an ellipse twice as wide as high: stretch the vertical distance.
  // Pixels out of a light's reach skip it: with torches about, that is most of the cost.
  [
    "vec3 lightNormal = normalize(lightDir);",
    "lightDir.y *= 2.0;\n" +
      "            float reach = light.radius / res.x * uCamera.w;\n" +
      "            if (dot(lightDir, lightDir) >= reach * reach) continue;\n" +
      "            vec3 lightNormal = normalize(lightDir);",
  ],
  // Light reaches a little round the edges, as if thrown back by the room.
  [
    "float diffuseFactor = max(dot(normal, lightNormal), 0.0);",
    "float diffuseFactor = max((dot(normal, lightNormal) + 0.25) / 1.25, 0.0);",
  ],
  // The rim of a pool is redder than its middle.
  [
    "finalColor += (attenuation * diffuse) * light.intensity;",
    "finalColor += attenuation * mix(vec3(1.0, 0.76, 0.5), vec3(1.0), attenuation) * diffuse * light.intensity;",
  ],
  // Strong light bends towards a limit instead of washing the colours out. Figures also have a
  // floor under their light, carried in the second tint (art.ts); it is black on all else.
  [
    "vec4 colorOutput = vec4(uAmbientLightColor + finalColor, 1.0);",
    "vec4 colorOutput = vec4(max(uAmbientLightColor + finalColor / (1.0 + 0.3 * finalColor), outTintEffect.bgr), 1.0);",
  ],
] as const;

/** Must run before anything lit is first drawn. False if a line is no longer there. */
function patchLights(renderer: Phaser.Renderer.WebGL.WebGLRenderer): boolean {
  const node = renderer.renderNodes.getNode("BatchHandlerQuad") as unknown as {
    programManager: { getAddition(name: string): { additions: { fragmentHeader: string } } };
  };
  const additions = node.programManager.getAddition("DefineLights").additions;
  let all = true;
  for (const [line, replacement] of LIGHT_PATCHES) {
    if (additions.fragmentHeader.includes(replacement)) continue;
    if (additions.fragmentHeader.includes(line)) {
      additions.fragmentHeader = additions.fragmentHeader.replace(line, replacement);
    } else all = false;
  }
  return all;
}

/** A colour at a part of its brightness. */
export function dim(color: number, by: number): number {
  const part = (shift: number): number => Math.round(((color >> shift) & 255) * by) << shift;
  return part(16) | part(8) | part(0);
}

export class Scenery {
  lit = false;
  private room: Room | undefined;
  /** Every sprite of the room and its tint while lighting is on. */
  private readonly tiles: { image: Phaser.GameObjects.Image; tint: number }[] = [];
  /** Walls and doors by cell. */
  private upright = new Map<number, Upright>();
  /** Those that are see-through, or on their way back. */
  private faded = new Set<Upright>();
  private fadedAt = 0;
  /** By index of the room's doors. */
  private doors: Swing[] = [];
  private swungAt = 0;
  private blocks = new Map<string, Block>();
  /** The figures, each with the soft shadow at its feet and that shadow's size. */
  private readonly figures = new Map<
    Phaser.GameObjects.Image,
    { shadow: Phaser.GameObjects.Image; wide: number }
  >();
  /** The cloth in the player's colour that lies over each hero. */
  private readonly cloths: Phaser.GameObjects.Image[] = [];
  private burning: Burning[] = [];
  private heroLight: Phaser.GameObjects.Light | undefined;
  /** False without WebGL: no lighting and no tint. */
  readonly possible: boolean;

  constructor(private readonly scene: Phaser.Scene) {
    const renderer = scene.renderer;
    // Without WebGL there is no lighting at all.
    this.possible = renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer;
    if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      if (!patchLights(renderer)) console.warn("light shader changed: lights look different");
    }
    this.glow();
    // Figures are placed after the room is updated, so their shadows follow last.
    scene.events.on(Phaser.Scenes.Events.PRE_RENDER, () => this.groundFigures());
  }

  /** Throws the last floor away and lays out this one. */
  build(room: Room): void {
    for (const block of this.blocks.values()) for (const thing of block.things) thing.destroy();
    for (const { light } of this.burning) this.scene.lights.removeLight(light);
    this.blocks = new Map();
    this.tiles.length = 0;
    this.burning = [];
    this.doors = [];
    this.upright.clear();
    this.faded.clear();
    this.room = room;
    this.floor(room);
    this.walls(room);
    const lights = fires(room);
    for (const fire of lights) this.light(fire);
    for (const thing of decorations(room, lights)) {
      const { frame, x, y, flat, cell } = thing;
      if (cell !== undefined) this.hang(frame, thing, cell);
      else this.tile(frame, x, y, flat ? LITTER_DEPTH : x + y);
      if (!flat && cell === undefined) this.shade(x, y).setScale(0.6);
    }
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

  private tile(
    frame: string,
    x: number,
    y: number,
    depth: number,
    tint = NO_TINT,
  ): Phaser.GameObjects.Image {
    const at = toScreen(x, y);
    const image = sprite(this.scene, frame, at.x, at.y).setDepth(depth);
    this.tiles.push({ image, tint });
    this.keep(x, y, image);
    return image;
  }

  /** A soft shadow where something meets the floor. */
  private shade(x: number, y: number): Phaser.GameObjects.Image {
    return this.tile("shade", x, y, SHADE_DEPTH);
  }

  /** Something on a wall. A cobweb spans to the cells nearer the viewer. */
  private hang(frame: string, at: Point, cell: number): Phaser.GameObjects.Image {
    const depth = at.x + at.y + (frame === "cobweb" ? 21 : 1);
    const image = this.tile(frame, at.x, at.y, depth);
    this.upright.get(cell)?.images.push(image);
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
        const [c, r] = [column / TILE_CELLS, row / TILE_CELLS];
        const tint = dim(STONE_TINT, floorShade(room, c, r));
        this.tile(floorFrame(c, r), x, y, FLOOR_DEPTH, tint);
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
    for (let row = 0; row < room.rows; row++) {
      for (let column = 0; column < room.columns; column++) {
        if (!isDrawn(room, column, row)) continue;
        const x = (column + 0.5) * room.tile;
        const y = (row + 0.5) * room.tile;
        // Sorted against the figures by distance down the screen.
        const image = this.tile(wallFrame(room, column, row, doorCells), x, y, x + y, STONE_TINT);
        const cell = row * room.columns + column;
        this.upright.set(cell, { x, y, half: WALL_HALF, images: [image], alpha: 1 });
        this.shade(x, y);
      }
    }
    this.doors = room.doors.map((door) => {
      const { hinge } = doorLeaf(room, door, false);
      const open = !room.solid[door.cells[0]!];
      const image = this.tile("door0", hinge.x, hinge.y, 0, DOOR_TINT);
      // Faded like the walls, by where its leaf stands.
      const upright = { x: door.x, y: door.y, half: DOOR_HALF, images: [image], alpha: 1 };
      this.upright.set(door.cells[0]!, upright);
      const swing = { door, image, upright, step: open ? SWING_STEPS : 0 };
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
    swing.image.setFrame(`door${Math.round(angle)}`);
    const { hinge } = doorLeaf(room, swing.door, false);
    const radians = (angle * Math.PI) / 180;
    const half = (swing.door.cells.length * room.tile) / 2;
    swing.upright.x = hinge.x + half * Math.cos(radians);
    swing.upright.y = hinge.y + half * Math.sin(radians);
    swing.image.setDepth(swing.upright.x + swing.upright.y);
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

  /** Walls and doors that hide the own hero turn see-through, with all that hangs on them. */
  private fade(room: Room, hero: Point, time: number): void {
    const step = Math.min((time - this.fadedAt) / FADE_MS, 1);
    this.fadedAt = time;
    const hiding = new Set<Upright>();
    const column = Math.floor(hero.x / room.tile);
    const row = Math.floor(hero.y / room.tile);
    for (let dr = -2; dr <= 6; dr++) {
      for (let dc = -2; dc <= 6; dc++) {
        const piece = this.upright.get((row + dr) * room.columns + column + dc);
        if (piece && hidesHero(piece, piece.half, hero)) hiding.add(piece);
      }
    }
    for (const piece of hiding) this.faded.add(piece);
    for (const piece of this.faded) {
      piece.alpha = hiding.has(piece)
        ? Math.max(SEE_THROUGH, piece.alpha - step)
        : Math.min(1, piece.alpha + step);
      for (const image of piece.images) image.setAlpha(piece.alpha);
      piece.halo?.setAlpha(piece.alpha * HALO_ALPHA);
      if (piece.alpha === 1) this.faded.delete(piece);
    }
  }

  /** A brazier or torch: its flame, light, halo and embers. */
  private light(fire: Fire): void {
    const look = FIRES[fire.kind];
    const { x, y, cell } = fire;
    if (cell === undefined) {
      this.tile("brazier", x, y, x + y);
      this.shade(x, y).setScale(0.7);
    } else this.hang(`torch${fire.axis}`, fire, cell);
    const foot = toScreen(fire.flame.x, fire.flame.y);
    const depth = Math.max(x + y + 1, fire.flame.x + fire.flame.y) + 0.2;
    // Lit like everything else, so it is drawn in the same call; it stands in its own light.
    const flame = this.tile("flame0", fire.flame.x, fire.flame.y, depth)
      .setY(foot.y - fire.rise)
      .setScale(look.flame);
    // A torch's flame and halo fade with the wall they hang on.
    const wall = cell === undefined ? undefined : this.upright.get(cell);
    wall?.images.push(flame);
    const light = this.scene.lights.addLight(
      foot.x,
      foot.y,
      look.radius,
      look.color,
      look.intensity,
      look.height,
    );
    this.burning.push({ fire, light, flame });
    const middle = foot.y - fire.rise - 18 * look.flame;
    const halo = this.scene.add
      .image(foot.x, middle, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xff7a28)
      .setAlpha(HALO_ALPHA)
      .setScale(look.halo)
      .setDepth(GLARE_DEPTH);
    // Without WebGL there is no tint, and the halo would be a white disc.
    if (!this.possible) halo.destroy();
    else {
      this.keep(x, y, halo);
      if (wall) wall.halo = halo;
    }
    const embers = this.scene.add
      .particles(foot.x, middle, "glow", {
        lifespan: { min: 500, max: 1300 },
        speedY: { min: -60, max: -22 },
        speedX: { min: -14, max: 14 },
        scale: { start: 0.075, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xffd060, 0xff7a20],
        frequency: fire.kind === "brazier" ? 130 : 320,
        blendMode: "ADD",
      })
      .setDepth(GLARE_DEPTH);
    this.keep(x, y, embers);
  }

  /** A soft round light for halos and embers, drawn in code. */
  private glow(): void {
    if (this.scene.textures.exists("glow")) return;
    const size = 128;
    const texture = this.scene.textures.createCanvas("glow", size, size);
    if (!texture) return;
    const half = size / 2;
    const fill = texture.context.createRadialGradient(half, half, 0, half, half, half);
    fill.addColorStop(0, "rgba(255,255,255,1)");
    fill.addColorStop(0.25, "rgba(255,255,255,0.5)");
    fill.addColorStop(0.6, "rgba(255,255,255,0.12)");
    fill.addColorStop(1, "rgba(255,255,255,0)");
    texture.context.fillStyle = fill;
    texture.context.fillRect(0, 0, size, size);
    texture.refresh();
  }

  /** A figure that is lit like the room, never darker than `glow`, on a soft shadow. */
  figure(frame: string, glow: number, wide: number): Phaser.GameObjects.Image {
    const image = sprite(this.scene, frame).setLighting(this.lit).setTint2(glow);
    const shadow = sprite(this.scene, "shade").setDepth(SHADE_DEPTH).setLighting(this.lit);
    this.figures.set(image, { shadow: shadow.setVisible(false), wide });
    return image;
  }

  /** For a figure that shows another kind of creature now. */
  widen(image: Phaser.GameObjects.Image, wide: number): void {
    const figure = this.figures.get(image);
    if (figure) figure.wide = wide;
  }

  /** A second picture over a figure, tinted by the caller. */
  cloth(frame: string, glow: number): Phaser.GameObjects.Image {
    const image = sprite(this.scene, frame).setLighting(this.lit).setTint2(glow);
    this.cloths.push(image);
    return image;
  }

  private groundFigures(): void {
    for (const [figure, { shadow, wide }] of this.figures) {
      shadow.setVisible(figure.visible);
      if (!figure.visible) continue;
      shadow.setPosition(figure.x, figure.y).setScale(wide).setAlpha(figure.alpha);
    }
  }

  setLit(on: boolean): void {
    this.lit = on && this.possible;
    if (this.lit) this.scene.lights.enable();
    else this.scene.lights.disable();
    this.scene.lights.setAmbientColor(this.lit ? AMBIENT : AMBIENT_OFF);
    for (const { image, tint } of this.tiles) {
      const unlit = image.frame.name.startsWith("flame") ? NO_TINT : UNLIT_ROOM_TINT;
      image.setLighting(this.lit).setTint(this.lit ? tint : unlit);
    }
    for (const [figure, { shadow }] of this.figures) {
      figure.setLighting(this.lit);
      shadow.setLighting(this.lit);
    }
    for (const image of this.cloths) image.setLighting(this.lit);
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
    // A block is a diamond on screen, twice as wide as high.
    const { width, height } = this.scene.cameras.main;
    const across = width / 2 + BLOCK * VIEW_SCALE + REACH;
    const down = height / 2 + (BLOCK * VIEW_SCALE) / 2 + REACH;
    const middle = toScreen(centre.x, centre.y);
    for (const block of this.blocks.values()) {
      const at = toScreen(block.x, block.y);
      const near = Math.abs(at.x - middle.x) <= across && Math.abs(at.y - middle.y) <= down;
      if (near !== block.visible) this.show(block, near);
    }
    // Phaser counts a light as in view by its full circle; its pool is only half as high.
    for (const { light } of this.burning) {
      light.setVisible(
        Math.abs(light.x - middle.x) < width / 2 + light.radius &&
          Math.abs(light.y - middle.y) < (height + light.radius) / 2,
      );
    }
    const room = this.room;
    if (!room) return;
    this.fade(room, centre, time);
    const beat = Math.floor(time / FLAME_FRAME_MS);
    this.burning.forEach(({ flame }, i) => {
      if (flame.visible) flame.setFrame(`flame${(beat + i * 3) % FLAME_FRAMES}`);
    });
  }

  /** Flicker, and a soft light that goes with the own hero. */
  update(time: number, hero: { x: number; y: number } | undefined): void {
    if (!this.lit) return;
    const t = time / 1000;
    this.burning.forEach(({ fire, light }, i) => {
      const flicker = 1 + 0.08 * Math.sin(t * 13 + i * 2) + 0.05 * Math.sin(t * 31 + i * 5);
      light.intensity = FIRES[fire.kind].intensity * flicker;
    });
    if (!hero) return;
    this.heroLight ??= this.scene.lights.addLight(
      0,
      0,
      HERO_LIGHT_RADIUS,
      HERO_LIGHT_COLOR,
      1.6,
      180,
    );
    const at = toScreen(hero.x, hero.y);
    this.heroLight.setPosition(at.x, at.y);
  }
}
