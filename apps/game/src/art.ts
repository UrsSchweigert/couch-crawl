/** The atlas of the room and its figures (tools/blender/render.py and pack.py). */
import Phaser from "phaser";
import { VIEW_SCALE } from "./view";

export const ATLAS = "atlas";
/** Every sprite is rendered on a square canvas with its ground point at this place. */
const ORIGIN = { x: 0.5, y: 204 / 320 };
/** Tiles were rendered for this view scale. */
const RENDERED_SCALE = 2;
export const SPRITE_SCALE = VIEW_SCALE / RENDERED_SCALE;
/**
 * How dark a figure can get, whatever the lights: heroes must be found beyond the own hero's
 * light, and fiends keep a cold cast that the warm stone does not have. Applied by the patched
 * light shader (scenery.ts) through the second tint, which the normal tint mode leaves unused.
 */
export const HERO_GLOW = 0x77747c;
export const FIEND_GLOW = 0x4c6066;

export function preloadArt(load: Phaser.Loader.LoaderPlugin): void {
  load.atlas({
    key: ATLAS,
    textureURL: "assets/atlas/atlas.webp",
    normalMap: "assets/atlas/atlas_n.webp",
    atlasURL: "assets/atlas/atlas.json",
  });
}

export function sprite(scene: Phaser.Scene, frame: string, x = 0, y = 0): Phaser.GameObjects.Image {
  return scene.add.image(x, y, ATLAS, frame).setOrigin(ORIGIN.x, ORIGIN.y).setScale(SPRITE_SCALE);
}
