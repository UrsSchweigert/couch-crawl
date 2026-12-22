/**
 * The room as the player sees it: floor, walls, braziers, their light and embers. All of it is
 * decoration on the client; walls that stop anybody are in the simulation.
 */
import Phaser from "phaser";
import { FIRST_ROOM, TILE_SIZE, isSolidTile } from "@couch-crawl/sim";
import { sprite } from "./art";
import { toScreen } from "./view";

export const FLOOR_DEPTH = -10;
const AMBIENT = 0x72728e;
const AMBIENT_OFF = 0xffffff;
/** Unlit sprites are flat and bright; the room is toned down so the figures stand out. */
const UNLIT_ROOM_TINT = 0x8c8ca0;
const TORCH_COLOR = 0xff9a45;
const TORCH_RADIUS = 440;
const TORCH_HEIGHT = 70;
const HERO_LIGHT_RADIUS = 260;
/** Where the flame sits above the foot of a brazier, in pixels. */
const FLAME_RISE = 66;
/** Braziers by tile, along the walls of the first room. */
const TORCHES: ReadonlyArray<readonly [number, number]> = [
  [2, 27],
  [12, 24],
  [1, 17],
  [12, 14],
  [2, 2],
  [12, 3],
  [17, 16],
  [28, 16],
  [22, 2],
  [42, 2],
  [32, 11],
  [42, 11],
  [32, 28],
  [42, 20],
];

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
  private readonly tiles: Phaser.GameObjects.Image[] = [];
  private readonly figures = new Set<Phaser.GameObjects.Image>();
  private readonly torches: Phaser.GameObjects.Light[] = [];
  private readonly embers: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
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
    this.floor();
    this.walls();
    this.braziers();
  }

  private floor(): void {
    for (let row = 0; row < FIRST_ROOM.rows; row++) {
      for (let column = 0; column < FIRST_ROOM.columns; column++) {
        if (isSolidTile(FIRST_ROOM, column, row)) continue;
        const at = toScreen((column + 0.5) * TILE_SIZE, (row + 0.5) * TILE_SIZE);
        const variant = (column * 7 + row * 13) % 4;
        this.tiles.push(sprite(this.scene, `floor${variant}`, at.x, at.y).setDepth(FLOOR_DEPTH));
      }
    }
  }

  private walls(): void {
    for (let row = 0; row < FIRST_ROOM.rows; row++) {
      for (let column = 0; column < FIRST_ROOM.columns; column++) {
        if (!isSolidTile(FIRST_ROOM, column, row)) continue;
        const at = toScreen((column + 0.5) * TILE_SIZE, (row + 0.5) * TILE_SIZE);
        // Sorted against the figures by distance down the screen.
        const depth = (column + row + 1) * TILE_SIZE;
        this.tiles.push(sprite(this.scene, "wall", at.x, at.y).setDepth(depth));
      }
    }
  }

  private braziers(): void {
    this.spark();
    for (const [column, row] of TORCHES) {
      const x = (column + 0.5) * TILE_SIZE;
      const y = (row + 0.5) * TILE_SIZE;
      const at = toScreen(x, y);
      this.tiles.push(sprite(this.scene, "brazier", at.x, at.y).setDepth(x + y));
      this.torches.push(
        this.scene.lights.addLight(at.x, at.y, TORCH_RADIUS, TORCH_COLOR, 2, TORCH_HEIGHT),
      );
      this.embers.push(
        this.scene.add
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
          .setDepth(x + y + 0.5),
      );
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
      tile.setLighting(this.lit).setTint(this.lit ? 0xffffff : UNLIT_ROOM_TINT);
    }
    for (const figure of this.figures) figure.setLighting(this.lit);
    for (const emitter of this.embers) {
      emitter.setVisible(this.lit);
      emitter.emitting = this.lit;
    }
  }

  /** Flicker, and a soft light that goes with the own hero. */
  update(time: number, hero: { x: number; y: number } | undefined): void {
    if (!this.lit) return;
    const t = time / 1000;
    this.torches.forEach((light, i) => {
      light.intensity = 2 + 0.2 * Math.sin(t * 13 + i * 2) + 0.12 * Math.sin(t * 31 + i * 5);
    });
    if (!hero) return;
    this.heroLight ??= this.scene.lights.addLight(0, 0, HERO_LIGHT_RADIUS, 0xaabbff, 1, 80);
    const at = toScreen(hero.x, hero.y);
    this.heroLight.setPosition(at.x, at.y);
  }
}
