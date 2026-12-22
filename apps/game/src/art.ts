/** The spike's sprites (tools/blender/spike_tiles.py) and how to pick them. */
import Phaser from "phaser";
import { VIEW_SCALE } from "./view";

export const ATLAS = "spike";
/** Every sprite is rendered on a square canvas with its ground point at this place. */
const ORIGIN = { x: 0.5, y: 204 / 320 };
/** Tiles were rendered for this view scale. */
const RENDERED_SCALE = 2;

export function preloadArt(load: Phaser.Loader.LoaderPlugin): void {
  load.atlas({
    key: ATLAS,
    textureURL: "assets/spike/atlas.webp",
    normalMap: "assets/spike/atlas_n.webp",
    atlasURL: "assets/spike/atlas.json",
  });
}

export function sprite(scene: Phaser.Scene, frame: string, x = 0, y = 0): Phaser.GameObjects.Image {
  return scene.add
    .image(x, y, ATLAS, frame)
    .setOrigin(ORIGIN.x, ORIGIN.y)
    .setScale(VIEW_SCALE / RENDERED_SCALE);
}

/**
 * The hero sprite that looks along a screen direction. Sprite 0 faces down the screen and
 * each next one is an eighth of a turn further round through the right.
 */
export function heroFrame(screenX: number, screenY: number): string {
  const eighths = Math.round((Math.PI / 2 - Math.atan2(screenY, screenX)) / (Math.PI / 4));
  return `hero${((eighths % 8) + 8) % 8}`;
}
