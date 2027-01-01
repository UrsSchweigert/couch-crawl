/**
 * The room as the player sees it: floor, walls, fires, their light and embers, and decoration.
 * All of it is on the client only; walls that stop anybody are in the simulation. What stands
 * where is worked out in decor.ts.
 */
import { isCalm } from "./calm";
import Phaser from "phaser";
import type { HeroClassValue, Holiday } from "@couch-crawl/protocol";
import { doorLeaf, isVillager, type Door, type Point, type Room } from "@couch-crawl/sim";
import { ATLAS, LIVING, fit, hasPage, loadFloor, pageOf, sprite } from "./art";
import { CAST_DEPTH, FLOOR_DEPTH, SHADE_DEPTH } from "./depths";
import { type Fire, decorations, fires, floorFrame, floorShade, wallFrame } from "./decor";
import { HolidayView } from "./holidayView";
import { landmarkSize } from "./landmarks";
import { LIGHT_PATCHES } from "./lightShader";
import { type Sprout, living } from "./living";
import { type Breather, LivingView } from "./livingView";
import { FIRST_PAGE, VILLAGE_PAGE } from "./pages";
import { GLOWS, type Glow, type PlaceLook, placeLook } from "./places";
import { type SlagLayer, slagLights, slagPieces } from "./slag";
import { DOOR_HALF, WALL_HALF, hidesHero } from "./seeThrough";
import { CastShadows } from "./shadows";
import { OUTSIDE, isTree, meadowFrame, surfaceDecorations } from "./surface";
import { VIEW_SCALE, nearest, toScreen, toWorld } from "./view";
import {
  HUT_REACH,
  breath,
  isHut,
  outlying,
  villageDepth,
  villageFrame,
  villageSize,
} from "./village";
import { isDrawn, landmarkCells } from "./wallShape";

export { FLOOR_DEPTH };
/** On the floor, but under every mark and ring: stains and litter, then soft shadows. */
export const LITTER_DEPTH = FLOOR_DEPTH + 0.2;
/** The slag of the Foundry, its kerbs and plates: over the floor, under all that lies on it. */
const SLAG_DEPTHS: Readonly<Record<SlagLayer, number>> = {
  ...{ melt: FLOOR_DEPTH + 0.02, kerb: FLOOR_DEPTH + 0.06 },
  ...{ post: FLOOR_DEPTH + 0.08, plate: FLOOR_DEPTH + 0.1 },
};
/** The least brightness of the melt: it is a light itself. */
const MELT_LIGHT = 0xe8dccc;
/** Steps lie under every figure and mark; only the archway of the stairs up stands. */
export const STAIRS_DEPTH = FLOOR_DEPTH + 0.3;
/** Small plants, then critters and fog: over all shadows, under every mark. */
const LIVING_DEPTH = FLOOR_DEPTH + 0.5;
/** With a cast shadow the soft one at the feet is only where they touch the floor. */
const CONTACT = 0.8;
/** Fires throw shadows a little beyond the light they shed. */
const CAST_REACH = 1.35;
/** How strong the shadows of things on floor 0 are. */
const SUN_SHADE = 0.6;
/**
 * Halos and embers lie over the whole room, like glare: together they are one draw call, while
 * each one sorted between the walls would split the room into two more.
 */
const GLARE_DEPTH = 40000;
const AMBIENT_OFF = 0xffffff;
/** By the Lantern shrine: a third further and a fifth brighter. */
const LANTERN_FURTHER = 4 / 3;
const LANTERN_BRIGHTER = 1.2;
/** With the lamp blown out: 200 of 465 world units. */
const SNUFFED_NEARER = 200 / 465;
/** Of the light the own hero carries; the rest is the place's (places.ts). */
const HERO_LIGHT_HEIGHT = 180;
/**
 * Floor 0 lies in a warm late afternoon: a bright sky, and instead of the hero's light a sun that
 * stands at the top left of whatever is in view.
 */
const SKY = 0xa8a8ac;
const SUN = { x: -1500, y: -500, radius: 5200, color: 0xffdca4, intensity: 1.35, height: 1500 };
const UNLIT_SURFACE_TINT = 0xfff0dc;
/** A light over the open stairs down, and daylight from the archway of the stairs up. */
const WAY_DOWN = { color: 0xc6ff6a, radius: 230, intensity: 1.0, height: 60 };
const WAY_UP = { color: 0xffdc9a, radius: 250, intensity: 1.15, height: 70 };
/**
 * The pool an elite fiend carries: cold, unlike any fire, so it is told from afar. Only the
 * nearest few are lit, since every light costs frame time.
 */
const ELITE_LIGHT = { color: 0x7898ff, radius: 330, intensity: 3.4, height: 80 };
export const MAX_ELITE_LIGHTS = 3;
/** World units from the middle of the stairs up to their archway, and half its width. */
const ARCH_BACK = 25;
const ARCH_HALF = 24;
/** Unlit sprites are flat and bright; the room is toned down so the figures stand out. */
export const UNLIT_ROOM_TINT = 0x74748a;
const UNLIT_STONE = 0.65;
/** The stone is darker than rendered: the dark should feel deep. */
export const STONE_TINT = 0xc8beb6;
/** Doors keep their colour, so they stand out from the stone. */
const DOOR_TINT = 0xffd8b0;
const NO_TINT = 0xffffff;
/** A wall or door in front of the own hero lets them show through. */
const SEE_THROUGH = 0.3;
/** How far down the screen a wall still hides the chest of a secret, in world units. */
const CHEST_BEHIND = 115;
/** Those are nearly gone, or the chest would seem to stand on them. */
const SEE_CHEST = 0.1;
/** Milliseconds for a piece to turn see-through or solid again. */
const FADE_MS = 140;
/** The door sprites are 15 degrees apart. */
const SWING_STEPS = 6;
const SWING_STEP_MS = 30;
const FLAME_FRAMES = 8;
const FLAME_FRAME_MS = 85;
const FIRES = {
  brazier: { color: 0xff9a4a, radius: 266, intensity: 2.6, height: 80, flame: 1, halo: 1.9 },
  torch: { color: 0xff9440, radius: 182, intensity: 2.2, height: 70, flame: 0.62, halo: 1.3 },
  slag: { color: 0xff9236, radius: 210, intensity: 1.9, height: 36, flame: 0, halo: 2.2 },
};
/** The floor tile's sprite covers this many cells along each side. */
const TILE_CELLS = 2;
/** Sprites are shown and hidden in square blocks of this many world units. */
const BLOCK = 160;
/** Pixels by which a sprite or halo may reach beyond the block its foot stands in. */
const REACH = 130;
type Thing = Phaser.GameObjects.Image | Phaser.GameObjects.Particles.ParticleEmitter;
const HALO_ALPHA = 0.32;
const GLOW_ALPHA = 0.5;
/** Lamps burn steadily: this share of a fire's flicker. */
const LAMP_FLICKER = 0.3;
const SPANNING = /^(cobweb|flags|wallLamps|furnaceMouth)/;
/** These shine by themselves, also when nothing else is lit. */
const SHINING = /^(flame|lamp[A-Z]|lantern|finalBrazier|wallLamps|slag\d|castFontLit|furnaceMouth)/;

/** A wall or door with all that hangs on it. */
interface Upright extends Point {
  /** Half its width, see seeThrough.ts. */
  half: number;
  /** How far up the screen it reaches, if it is a landmark. */
  tall?: number | undefined;
  images: Phaser.GameObjects.Image[];
  /** A torch's halo, which is see-through to begin with. */
  halo?: Phaser.GameObjects.Image;
  alpha: number;
}

interface Burning {
  fire: Fire;
  light: Phaser.GameObjects.Light;
  /** Lamps have none. */
  flame?: Phaser.GameObjects.Image;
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
  /** Pixels by which its things reach beyond it. */
  reach: number;
  things: Thing[];
  visible: boolean;
}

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

export function multiply(a: number, b: number): number {
  const part = (shift: number): number =>
    Math.round((((a >> shift) & 255) * ((b >> shift) & 255)) / 255) << shift;
  return part(16) | part(8) | part(0);
}

export class Scenery {
  lit = false;
  /** Whether the pictures of this place were there when it was laid out. */
  private dressed = true;
  /** The same of the village on floor 0, which comes later. */
  private housed = true;
  /** Its people, who breathe. */
  private villagers: { image: Phaser.GameObjects.Image; kind: string }[] = [];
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
  /** The figures, each with the soft shadow at its feet, that shadow's size and what it wears. */
  private readonly figures = new Map<
    Phaser.GameObjects.Image,
    {
      shadow: Phaser.GameObjects.Image;
      wide: number;
      layers?: readonly Phaser.GameObjects.Image[];
    }
  >();
  private readonly casts: CastShadows | undefined;
  /** The cloth in the player's colour that lies over each hero. */
  private readonly cloths: Phaser.GameObjects.Image[] = [];
  private burning: Burning[] = [];
  private heroLight: Phaser.GameObjects.Light | undefined;
  /** Made as needed, and used again for other elites. */
  private readonly eliteLights: Phaser.GameObjects.Light[] = [];
  /** The stairs down of this floor, with what shows that they are open. */
  private wayDown:
    | {
        image: Phaser.GameObjects.Image;
        light: Phaser.GameObjects.Light;
        halo: Phaser.GameObjects.Image;
        motes: Phaser.GameObjects.Particles.ParticleEmitter;
        open: boolean;
      }
    | undefined;
  private wayUp: Phaser.GameObjects.Light | undefined;
  private trees: Phaser.GameObjects.Image[] = [];
  private readonly living: LivingView;
  private readonly holiday: HolidayView;
  /** False without WebGL: no lighting and no tint. */
  readonly possible: boolean;

  constructor(private readonly scene: Phaser.Scene) {
    const renderer = scene.renderer;
    // Without WebGL there is no lighting at all.
    this.possible = renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer;
    if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      if (!patchLights(renderer)) console.warn("light shader changed: lights look different");
    }
    if (this.possible) {
      this.casts = new CastShadows(scene, CAST_DEPTH, { page: ATLAS, frame: "shade" });
    }
    this.glow();
    this.living = new LivingView(scene, LIVING_DEPTH + 0.01, GLARE_DEPTH, this.possible);
    this.holiday = new HolidayView(
      scene,
      { floor: LIVING_DEPTH - 0.01, shade: SHADE_DEPTH, glare: GLARE_DEPTH },
      (cell, image) => this.replace(cell, image),
      this.possible,
    );
    // Figures are placed after the room is updated, so their shadows follow last.
    scene.events.on(Phaser.Scenes.Events.PRE_RENDER, () => this.groundFigures());
  }

  /** Throws the last floor away and lays out this one, for a party of these classes. */
  build(room: Room, classes?: readonly HeroClassValue[]): void {
    this.holiday.leave();
    for (const block of this.blocks.values()) for (const thing of block.things) thing.destroy();
    for (const { light } of this.burning) this.scene.lights.removeLight(light);
    for (const light of [this.wayDown?.light, this.wayUp]) {
      if (light) this.scene.lights.removeLight(light);
    }
    this.wayDown?.halo.destroy();
    this.wayDown?.motes.destroy();
    this.wayDown = undefined;
    this.wayUp = undefined;
    this.trees = [];
    this.villagers = [];
    this.blocks = new Map();
    this.tiles.length = 0;
    this.burning = [];
    this.doors = [];
    this.upright.clear();
    this.faded.clear();
    this.room = room;
    // Only now, since it removes the pages of the floor before.
    // A room without a floor's number only stands in until the server names the floor: going by
    // it would give up the page of the yard that was loaded at the start.
    if (classes && room.level !== undefined) loadFloor(this.scene, room.level, classes);
    this.dressed = hasPage(this.scene, this.page);
    this.housed = !this.outdoors || hasPage(this.scene, VILLAGE_PAGE);
    // Without it there is neither floor nor wall: wait for it (view()).
    if (this.dressed) {
      this.floor(room);
      this.slag(room);
      this.walls(room);
    }
    const lights = fires(room);
    lights.push(...slagLights(room, lights));
    for (const fire of lights) this.light(fire);
    const things = this.outdoors ? surfaceDecorations(room) : decorations(room, lights);
    for (const thing of things) {
      const { frame, x, y, flat, cell } = thing;
      if (!this.pageOf(frame)) continue;
      if (cell !== undefined) this.hang(frame, thing, cell, GLOWS[frame]);
      else {
        const image = this.tile(frame, x, y, flat ? LITTER_DEPTH : x + y);
        if (isTree(frame)) this.trees.push(image);
        const { [frame]: glow } = GLOWS;
        if (glow) this.glowing(image, glow);
      }
      if (!flat && cell === undefined) this.shade(x, y).setScale(isTree(frame) ? 1.7 : 0.6);
    }
    if (this.outdoors && this.housed) this.village(room);
    const life = living(room, lights, things);
    for (const sprout of life.sprouts) this.sprout(sprout);
    this.living.lay(room, life);
    this.holiday.lay(room, lights, things, life.sprouts);
    this.stairs(room);
    this.casts?.enter(
      room,
      this.outdoors
        ? undefined
        : [
            ...lights.map(({ kind, flame }) => ({ ...flame, radius: FIRES[kind].radius })),
            // The lights at the stairs throw shadows too.
            ...(room.exit ? [{ ...room.exit, radius: WAY_DOWN.radius }] : []),
            ...(room.up ? [{ ...room.up, radius: WAY_UP.radius }] : []),
          ].map(({ x, y, radius }) => ({
            x,
            y,
            reach: (radius * CAST_REACH) / (VIEW_SCALE * Math.SQRT2),
          })),
    );
    this.setLit(this.lit);
  }

  private keep(x: number, y: number, thing: Thing, reach = REACH): void {
    const column = Math.floor(x / BLOCK);
    const row = Math.floor(y / BLOCK);
    const key = `${column}:${row}:${reach}`;
    let block = this.blocks.get(key);
    if (!block) {
      const [atX, atY] = [(column + 0.5) * BLOCK, (row + 0.5) * BLOCK];
      block = { x: atX, y: atY, reach, things: [], visible: false };
      this.blocks.set(key, block);
    }
    block.things.push(thing);
    // Off the display list until it comes into view: Phaser sorts and walks the whole list every
    // frame, and a floor has tens of thousands of pieces.
    if (!block.visible) thing.setVisible(false).removeFromDisplayList();
  }

  /** Where a picture is; undefined while the page of the place is still loading. */
  private pageOf(frame: string): string | undefined {
    const own = this.dressed ? [this.page] : [];
    if (this.outdoors && this.housed) own.push(VILLAGE_PAGE);
    return pageOf(this.scene, own, frame);
  }

  private tile(
    frame: string,
    x: number,
    y: number,
    depth: number,
    tint = NO_TINT,
  ): Phaser.GameObjects.Image {
    const at = toScreen(x, y);
    const page = this.pageOf(frame);
    const image = sprite(this.scene, frame, at.x, at.y, page).setDepth(depth);
    if (page === VILLAGE_PAGE) fit(image, villageSize(frame));
    this.tiles.push({ image, tint });
    this.keep(x, y, image, isHut(frame) ? HUT_REACH : REACH);
    return image;
  }

  /** So low that heroes walk over it. */
  private sprout({ frame, x, y, size }: Sprout): void {
    const at = toScreen(x, y);
    const image = fit(sprite(this.scene, frame, at.x, at.y, LIVING), size).setDepth(LIVING_DEPTH);
    this.tiles.push({ image, tint: NO_TINT });
    this.keep(x, y, image);
  }

  /** Of the floor that is laid out. */
  get level(): number | undefined {
    return this.room?.level;
  }

  get look(): PlaceLook {
    return placeLook(this.room?.level);
  }

  /** The page of the atlas that only this place needs. */
  private get page(): string {
    return this.outdoors ? FIRST_PAGE : this.look.page;
  }

  /** Floor 0, under the open sky. */
  private get outdoors(): boolean {
    return this.room?.level === 0;
  }

  /** Under the sun shadows are long. */
  private shadeFrame(): string {
    return this.outdoors ? "cast" : "shade";
  }

  /** Lets a thing shine by itself, with a halo; returns the halo, if there can be one. */
  private glowing(
    image: Phaser.GameObjects.Image,
    { color, own, rise, scale }: Glow,
  ): Phaser.GameObjects.Image | undefined {
    // Without WebGL there is no tint, and it would be a white disc.
    if (!this.possible) return undefined;
    image.setTint2(own);
    const { x, y } = toWorld(image.x, image.y);
    const glow = this.scene.add
      .image(image.x, image.y - rise, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(color)
      .setAlpha(GLOW_ALPHA)
      .setScale(...scale)
      .setDepth(GLARE_DEPTH);
    this.keep(x, y, glow);
    return glow;
  }

  /** A soft shadow where something meets the floor. */
  private shade(x: number, y: number): Phaser.GameObjects.Image {
    const shade = this.tile(this.shadeFrame(), x, y, SHADE_DEPTH);
    // By daylight the long ones weigh too much at full strength.
    return shade.setAlpha(this.outdoors ? SUN_SHADE : 1);
  }

  /** The stage in the yard, and the huts outside its walls. */
  private village(room: Room): void {
    if (room.stage) this.tile("stage", room.stage.x, room.stage.y, STAIRS_DEPTH);
    for (const { frame, column, row } of outlying(room)) {
      const [x, y] = [column * room.tile, row * room.tile];
      this.tile(frame, x, y, x + y);
    }
  }

  /** Both stairs. Those down are barred until openStairs(). */
  private stairs(room: Room): void {
    const { exit, up } = room;
    if (exit) {
      const image = this.tile("stairsShut", exit.x, exit.y, STAIRS_DEPTH);
      const at = toScreen(exit.x, exit.y);
      const { radius, color, intensity, height } = WAY_DOWN;
      const light = this.scene.lights.addLight(at.x, at.y, radius, color, intensity, height);
      const halo = this.scene.add
        .image(at.x, at.y + 6, "glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(color)
        .setAlpha(0.3)
        .setScale(1.7, 0.85)
        .setDepth(STAIRS_DEPTH + 0.05);
      const motes = this.scene.add
        .particles(at.x, at.y, "glow", {
          x: { min: -70, max: 70 },
          y: { min: -22, max: 22 },
          lifespan: { min: 900, max: 1700 },
          speedY: { min: -46, max: -20 },
          scale: { start: 0.07, end: 0 },
          alpha: { start: 0.9, end: 0 },
          tint: [0xe6ffb0, 0xc6ff6a],
          frequency: 110,
          blendMode: "ADD",
        })
        .setDepth(exit.x + exit.y);
      this.wayDown = { image, light, halo, motes, open: true };
      this.openStairs(false);
    }
    if (up) {
      this.tile("stairsUp", up.x, up.y, STAIRS_DEPTH);
      const back = { x: up.x, y: up.y - ARCH_BACK };
      const arch = this.tile("stairsArch", up.x, up.y, back.x + back.y);
      // It fades like a wall when it stands before the own hero.
      const cell = Math.floor(back.y / room.tile) * room.columns + Math.floor(back.x / room.tile);
      const piece: Upright = { ...back, half: ARCH_HALF, images: [arch], alpha: 1 };
      this.upright.set(cell, piece);
      const at = toScreen(up.x, up.y - ARCH_BACK / 2);
      const { radius, color, intensity, height } = WAY_UP;
      this.wayUp = this.scene.lights.addLight(at.x, at.y, radius, color, intensity, height);
      if (!this.possible) return;
      const glow = toScreen(back.x, back.y);
      piece.halo = this.scene.add
        .image(glow.x, glow.y - 86, "glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xffc870)
        .setAlpha(HALO_ALPHA)
        .setScale(1.2, 1.5)
        .setDepth(back.x + back.y + 0.1);
      this.keep(up.x, up.y, piece.halo);
    }
  }

  /** Shows the stairs down open and inviting, or dim behind their grate. */
  openStairs(open: boolean): void {
    const way = this.wayDown;
    if (!way || way.open === open) return;
    way.open = open;
    way.image.setFrame(open ? "stairsDown" : "stairsShut");
    way.light.setVisible(open);
    way.halo.setVisible(open && this.possible);
    this.showMotes(way);
  }

  private showMotes(way: NonNullable<Scenery["wayDown"]>): void {
    way.motes.setVisible(way.open && this.lit);
    way.motes.emitting = way.open && this.lit;
  }

  /** Something on a wall. A cobweb, pennants and lamps span to the cells nearer the viewer. */
  private hang(frame: string, at: Point, cell: number, glow?: Glow): Phaser.GameObjects.Image {
    const depth = at.x + at.y + (SPANNING.test(frame) ? 21 : 1);
    const image = this.tile(frame, at.x, at.y, depth);
    const piece = this.upright.get(cell);
    piece?.images.push(image);
    const halo = glow && this.glowing(image, glow)?.setAlpha(HALO_ALPHA);
    // It fades with the wall.
    if (piece && halo) piece.halo = halo;
    return image;
  }

  /** Hangs a picture in place of the decoration on a wall; returns how to undo that. */
  private replace(cell: number, image: Phaser.GameObjects.Image): () => void {
    const piece = this.upright.get(cell);
    if (!piece) return () => {};
    // The wall itself comes first; a torch or its flame is never on such a wall.
    const old = piece.images.splice(1);
    for (const thing of old) thing.setAlpha(0);
    piece.images.push(image.setAlpha(piece.alpha));
    return () => {
      piece.images.splice(1, piece.images.length, ...old);
      for (const thing of old) thing.setAlpha(piece.alpha);
    };
  }

  private floor(room: Room): void {
    const step = TILE_CELLS * room.tile;
    if (this.outdoors) {
      const [columns, rows] = [room.columns / TILE_CELLS, room.rows / TILE_CELLS];
      const out = OUTSIDE / TILE_CELLS;
      for (let r = -out; r < rows + out; r++) {
        for (let c = -out; c < columns + out; c++) {
          const tint = dim(NO_TINT, floorShade(room, c, r));
          this.tile(meadowFrame(c, r), (c + 0.5) * step, (r + 0.5) * step, FLOOR_DEPTH, tint);
        }
      }
      return;
    }
    for (let row = 0; row < room.rows; row += TILE_CELLS) {
      for (let column = 0; column < room.columns; column += TILE_CELLS) {
        // Also under walls that stand beside a floor: they are thinner than their cell.
        const open = [0, 1].some((dx) =>
          [0, 1].some(
            (dy) =>
              isDrawn(room, column + dx, row + dy) ||
              this.isSlag(room, column + dx, row + dy) ||
              this.isFloor(room, column + dx, row + dy) ||
              landmarkCells(room).has((row + dy) * room.columns + column + dx),
          ),
        );
        if (!open) continue;
        const x = (column / TILE_CELLS + 0.5) * step;
        const y = (row / TILE_CELLS + 0.5) * step;
        const [c, r] = [column / TILE_CELLS, row / TILE_CELLS];
        const tint = dim(this.look.stone ?? STONE_TINT, floorShade(room, c, r));
        this.tile(floorFrame(c, r), x, y, FLOOR_DEPTH, tint);
      }
    }
  }

  /** Melt with its kerbs, and the plates over it (slag.ts). */
  private slag(room: Room): void {
    for (const { frame, layer, x, y } of slagPieces(room)) {
      const melt = layer === "melt";
      const image = this.tile(frame, x, y, SLAG_DEPTHS[layer], melt ? NO_TINT : STONE_TINT);
      if (melt && this.possible) image.setTint2(MELT_LIGHT);
    }
  }

  private isFloor(room: Room, column: number, row: number): boolean {
    if (column >= room.columns || row >= room.rows) return false;
    return !room.walls[row * room.columns + column];
  }

  private isSlag(room: Room, column: number, row: number): boolean {
    return !!room.slag?.[row * room.columns + column];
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
        const tint = this.outdoors ? NO_TINT : (this.look.stone ?? STONE_TINT);
        const frame = wallFrame(room, column, row, doorCells);
        const size = landmarkSize(frame);
        // Landmarks have colours of their own; only stone is darkened.
        const image = this.tile(frame, x, y, x + y, size ? NO_TINT : tint);
        const cell = row * room.columns + column;
        const { half, tall } = size ?? { half: WALL_HALF, tall: undefined };
        this.upright.set(cell, { x, y, half, tall, images: [image], alpha: 1 });
        this.shade(x, y);
      }
    }
    for (const mark of room.landmarks ?? []) {
      const { kind, x, y, cells } = mark;
      const frame = villageFrame(kind);
      if (!frame || !this.pageOf(frame)) continue;
      const flat = kind === "castingBed";
      const image = this.tile(frame, x, y, flat ? LITTER_DEPTH : villageDepth(mark, room));
      const { [frame]: glow } = GLOWS;
      if (glow) this.glowing(image, glow);
      if (flat) continue;
      if (isVillager(kind)) this.villagers.push({ image, kind });
      const size = landmarkSize(kind);
      if (size) {
        const cell = Math.floor(y / room.tile) * room.columns + Math.floor(x / room.tile);
        this.upright.set(cell, { x, y, ...size, images: [image], alpha: 1 });
      }
      for (const each of cells) {
        const column = each % room.columns;
        this.shade((column + 0.5) * room.tile, (Math.floor(each / room.columns) + 0.5) * room.tile);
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
    /** With how much is left of each. */
    const hiding = new Map<Upright, number>();
    // Also the chest of a secret, once the wall before it has fallen in.
    const { chest, cells } = room.secret ?? {};
    const shown = chest && cells && !room.walls[cells[0]!] ? [hero, chest] : [hero];
    for (const at of shown) {
      const column = Math.floor(at.x / room.tile);
      const row = Math.floor(at.y / room.tile);
      for (let dr = -2; dr <= 6; dr++) {
        for (let dc = -2; dc <= 6; dc++) {
          const piece = this.upright.get((row + dr) * room.columns + column + dc);
          // A chest is low: also the corner of its walls is in the way.
          const tall = at === chest ? CHEST_BEHIND : piece?.tall;
          if (piece && hidesHero(piece, piece.half, at, tall)) {
            hiding.set(piece, at === chest ? SEE_CHEST : SEE_THROUGH);
          }
        }
      }
    }
    for (const piece of hiding.keys()) this.faded.add(piece);
    for (const piece of this.faded) {
      piece.alpha = hiding.has(piece)
        ? Math.max(hiding.get(piece)!, piece.alpha - step)
        : Math.min(1, piece.alpha + step);
      for (const image of piece.images) image.setAlpha(piece.alpha);
      piece.halo?.setAlpha(piece.alpha * HALO_ALPHA);
      if (piece.alpha === 1) this.faded.delete(piece);
    }
  }

  /** A brazier or torch: its flame, light, halo and embers. Other places have lamps instead. */
  private light(fire: Fire): void {
    const look = FIRES[fire.kind];
    const { x, y, cell } = fire;
    if (fire.kind === "slag") {
      this.shine(fire);
      return;
    }
    const { lamp } = this.look;
    if (cell === undefined) {
      const frame = lamp?.frame ?? "brazier";
      if (this.pageOf(frame)) {
        const image = this.tile(frame, x, y, x + y);
        const { [frame]: glow } = GLOWS;
        if (glow) this.glowing(image, glow);
      }
      this.shade(x, y).setScale(0.7);
    } else this.hang(`torch${fire.axis}`, fire, cell);
    const foot = toScreen(fire.flame.x, fire.flame.y);
    const depth = Math.max(x + y + 1, fire.flame.x + fire.flame.y) + 0.2;
    // Lit like everything else, so it is drawn in the same call; it stands in its own light.
    const flame = lamp
      ? undefined
      : this.tile("flame0", fire.flame.x, fire.flame.y, depth)
          .setY(foot.y - fire.rise)
          .setScale(look.flame);
    // A torch's flame and halo fade with the wall they hang on.
    const wall = cell === undefined ? undefined : this.upright.get(cell);
    if (flame) wall?.images.push(flame);
    const light = this.scene.lights.addLight(
      foot.x,
      foot.y,
      look.radius,
      lamp?.color ?? look.color,
      look.intensity,
      look.height,
    );
    this.burning.push({ fire, light, ...(flame ? { flame } : {}) });
    const side = lamp && cell === undefined ? lamp.dx : 0;
    const middle =
      lamp && cell === undefined ? foot.y - lamp.rise : foot.y - fire.rise - 18 * look.flame;
    const halo = this.scene.add
      .image(foot.x + side, middle, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint((cell === undefined ? lamp?.halo : lamp?.color) ?? 0xff7a28)
      .setAlpha(HALO_ALPHA)
      .setScale(look.halo)
      .setDepth(GLARE_DEPTH);
    // Without WebGL there is no tint, and the halo would be a white disc.
    if (!this.possible) halo.destroy();
    else {
      this.keep(x, y, halo);
      if (wall) wall.halo = halo;
    }
    if (lamp && !lamp.motes) return;
    const embers = this.scene.add
      .particles(foot.x + side, middle, "glow", {
        lifespan: { min: 500, max: 1300 },
        speedY: { min: -60, max: -22 },
        speedX: { min: -14, max: 14 },
        scale: { start: 0.075, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [...(lamp?.motes ?? [0xffd060, 0xff7a20])],
        frequency: (fire.kind === "brazier" ? 130 : 320) * (lamp ? 3 : 1),
        blendMode: "ADD",
      })
      .setDepth(GLARE_DEPTH);
    this.keep(x, y, embers);
  }

  /** A place where the melt lights the room, with sparks that rise from it now and then. */
  private shine(fire: Fire): void {
    const { x, y } = fire;
    const { color, radius, intensity, height, halo } = FIRES.slag;
    const at = toScreen(x, y);
    const light = this.scene.lights.addLight(at.x, at.y, radius, color, intensity, height);
    this.burning.push({ fire, light });
    if (!this.possible) return;
    const glare = this.scene.add
      .image(at.x, at.y, "glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(color)
      .setAlpha(HALO_ALPHA * 0.8)
      .setScale(halo, halo / 2)
      .setDepth(GLARE_DEPTH);
    this.keep(x, y, glare);
    const sparks = this.scene.add
      .particles(at.x, at.y, "glow", {
        x: { min: -30, max: 30 },
        y: { min: -12, max: 12 },
        lifespan: { min: 700, max: 1600 },
        speedY: { min: -70, max: -25 },
        speedX: { min: -12, max: 12 },
        scale: { start: 0.07, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xffd060, 0xff8a20],
        frequency: 420,
        blendMode: "ADD",
      })
      .setDepth(GLARE_DEPTH);
    this.keep(x, y, sparks);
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
  figure(frame: string, glow: number, wide: number, page?: string): Phaser.GameObjects.Image {
    const image = sprite(this.scene, frame, 0, 0, page).setLighting(this.lit).setTint2(glow);
    const shadow = sprite(this.scene, "shade").setDepth(SHADE_DEPTH).setLighting(this.lit);
    this.figures.set(image, { shadow: shadow.setVisible(false), wide });
    return image;
  }

  /** Gives a thing that is not a figure the same shadows, or takes them away again. */
  stand(image: Phaser.GameObjects.Image, wide: number, on: boolean): void {
    const there = this.figures.get(image);
    if (on === !!there) return;
    if (on) {
      const shadow = sprite(this.scene, "shade").setDepth(SHADE_DEPTH).setLighting(this.lit);
      this.figures.set(image, { shadow: shadow.setVisible(false), wide });
    } else {
      there!.shadow.destroy();
      this.figures.delete(image);
      this.casts?.forget(image);
    }
  }

  /** For a figure that shows another kind of creature now. */
  widen(image: Phaser.GameObjects.Image, wide: number): void {
    const figure = this.figures.get(image);
    if (figure) figure.wide = wide;
  }

  /** A second picture over a figure, tinted by the caller. */
  cloth(frame: string, glow: number, page: string): Phaser.GameObjects.Image {
    const image = sprite(this.scene, frame, 0, 0, page).setLighting(this.lit).setTint2(glow);
    this.cloths.push(image);
    return image;
  }

  /** What a figure wears, drawn over it: its shadow has the same outline. */
  dress(figure: Phaser.GameObjects.Image, layers: readonly Phaser.GameObjects.Image[]): void {
    const there = this.figures.get(figure);
    if (there) there.layers = layers;
  }

  private groundFigures(): void {
    for (const [figure, { shadow, wide, layers }] of this.figures) {
      shadow.setVisible(figure.visible);
      this.casts?.follow(figure, this.lit, layers);
      if (!figure.visible) continue;
      const size = this.casts ? wide * CONTACT : wide;
      shadow.setPosition(figure.x, figure.y).setScale(size).setAlpha(figure.alpha);
    }
  }

  setLit(on: boolean): void {
    this.lit = on && this.possible;
    if (this.lit) this.scene.lights.enable();
    else this.scene.lights.disable();
    const ambient = this.outdoors ? SKY : this.look.light.ambient;
    this.scene.lights.setAmbientColor(this.lit ? ambient : AMBIENT_OFF);
    // Stone with a tint of its own keeps its hue without the lights.
    const { stone } = this.look;
    const inside = stone === undefined ? UNLIT_ROOM_TINT : dim(stone, UNLIT_STONE);
    const flat = this.outdoors ? UNLIT_SURFACE_TINT : inside;
    for (const { image, tint } of this.tiles) {
      const unlit = SHINING.test(image.frame.name) ? NO_TINT : flat;
      image.setLighting(this.lit).setTint(this.lit ? tint : unlit);
    }
    for (const [figure, { shadow }] of this.figures) {
      figure.setLighting(this.lit);
      shadow.setLighting(this.lit);
    }
    for (const image of this.cloths) image.setLighting(this.lit);
    if (this.wayDown) this.showMotes(this.wayDown);
    for (const block of this.blocks.values()) this.show(block, block.visible);
  }

  private show(block: Block, visible: boolean): void {
    block.visible = visible;
    for (const thing of block.things) {
      if (visible) thing.addToDisplayList();
      else thing.removeFromDisplayList();
      thing.setVisible(visible);
      if (thing instanceof Phaser.GameObjects.Particles.ParticleEmitter) {
        thing.setVisible(visible && this.lit);
        thing.emitting = visible && this.lit;
      }
    }
  }

  /** Once per frame: what is near, which doors are open, flicker and the hero's light. */
  view(centre: { x: number; y: number }, time: number): void {
    const late =
      (!this.dressed && hasPage(this.scene, this.page)) ||
      (!this.housed && hasPage(this.scene, VILLAGE_PAGE));
    if (this.room && late) {
      this.build(this.room);
    }
    if (this.room) this.swingDoors(this.room, time);
    // A block is a diamond on screen, twice as wide as high.
    const camera = this.scene.cameras.main;
    const [width, height] = [camera.width / camera.zoom, camera.height / camera.zoom];
    const across = width / 2 + BLOCK * VIEW_SCALE;
    const down = height / 2 + (BLOCK * VIEW_SCALE) / 2;
    const middle = toScreen(centre.x, centre.y);
    for (const block of this.blocks.values()) {
      const at = toScreen(block.x, block.y);
      const near =
        Math.abs(at.x - middle.x) <= across + block.reach &&
        Math.abs(at.y - middle.y) <= down + block.reach;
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
    // Trees sway a little, each in its own time.
    this.trees.forEach((tree, i) => {
      if (tree.visible) tree.setRotation(0.012 * Math.sin(time / 900 + i * 1.7));
    });
    this.villagers.forEach(({ image, kind }, i) => {
      if (image.visible) image.setFrame(breath(kind, i, time));
    });
    this.fade(room, centre, time);
    const beat = Math.floor(time / FLAME_FRAME_MS);
    this.burning.forEach(({ flame }, i) => {
      if (flame?.visible) flame.setFrame(`flame${(beat + i * 3) % FLAME_FRAMES}`);
    });
  }

  /** Flicker, and the lights that go with the own hero and with elite fiends. */
  update(
    time: number,
    hero: Point | undefined,
    elites: readonly Point[] = [],
    lantern = false,
    snuffed = false,
  ): void {
    if (!this.lit) return;
    this.lightElites(time, hero, elites);
    const t = time / 1000;
    const { fires } = this.look.light;
    const calm = isCalm();
    this.burning.forEach(({ fire, light, flame }, i) => {
      const flicker = calm ? 0 : 0.08 * Math.sin(t * 13 + i * 2) + 0.05 * Math.sin(t * 31 + i * 5);
      const strength = FIRES[fire.kind].intensity * fires;
      light.intensity = strength * (1 + flicker * (flame ? 1 : LAMP_FLICKER));
    });
    if (!hero) return;
    this.heroLight ??= this.scene.lights.addLight();
    const at = toScreen(hero.x, hero.y);
    if (this.outdoors) {
      this.heroLight.setPosition(at.x + SUN.x, at.y + SUN.y);
      this.heroLight.setRadius(SUN.radius).setColor(SUN.color).setIntensity(SUN.intensity);
      this.heroLight.z = SUN.height;
      return;
    }
    const { hero: color, radius, power } = this.look.light;
    this.heroLight.setPosition(at.x, at.y).setColor(color);
    this.heroLight
      .setRadius(radius * (snuffed ? SNUFFED_NEARER : lantern ? LANTERN_FURTHER : 1))
      .setIntensity(power * (lantern ? LANTERN_BRIGHTER : 1));
    this.heroLight.z = HERO_LIGHT_HEIGHT;
  }

  /**
   * Critters, fog and moths, once per frame; `heroes` scare what comes in their way. Returns where
   * rats and mice have just been startled.
   */
  live(centre: Point, heroes: readonly Breather[], time: number): Point[] {
    const flat = this.outdoors ? UNLIT_SURFACE_TINT : UNLIT_ROOM_TINT;
    return this.living.draw(centre, heroes, time, this.lit, (tint) =>
      this.lit ? tint : multiply(tint, flat),
    );
  }

  /**
   * The holiday surprise of this floor, once per frame; "" for none. Returns where a hero has just
   * walked up to it.
   */
  celebrate(
    holiday: Holiday | "",
    centre: Point,
    heroes: readonly (Point & { slot: number })[],
    time: number,
  ): Point | undefined {
    this.holiday.show(holiday);
    return this.holiday.draw(centre, heroes, time, this.lit, (tint) =>
      this.lit ? tint : multiply(tint, UNLIT_ROOM_TINT),
    );
  }

  private lightElites(time: number, hero: Point | undefined, elites: readonly Point[]): void {
    const near = nearest(elites, hero, MAX_ELITE_LIGHTS);
    near.forEach((elite, i) => {
      const { color, radius, intensity, height } = ELITE_LIGHT;
      const light = (this.eliteLights[i] ??= this.scene.lights.addLight());
      const at = toScreen(elite.x, elite.y);
      light.setPosition(at.x, at.y).setRadius(radius).setColor(color).setVisible(true);
      const breath = isCalm() ? 0 : 0.08 * Math.sin(time / 260 + i * 2);
      light.setIntensity(intensity * (1 + breath));
      light.z = height;
    });
    for (let i = near.length; i < this.eliteLights.length; i++) {
      this.eliteLights[i]!.setVisible(false);
    }
  }
}
