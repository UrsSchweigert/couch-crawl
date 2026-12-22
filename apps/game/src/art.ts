/** The atlas pages of the room and its figures (tools/blender/render.py and pack.py). */
import Phaser from "phaser";
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { FIRST_PAGE } from "./pages";
import { VIEW_SCALE } from "./view";

/** The room, whose tiles every floor needs, and the fiends of the crypt. */
export const ATLAS = "atlas";
export const FIENDS = "fiends";
/** All that is loaded at the start: the build lists them (vite.config.ts). */
const CORE = (
  document.querySelector<HTMLMetaElement>('meta[name="atlas-pages"]')?.content ??
  "atlas fiends warrior cleric ranger"
).split(" ");
/** Every sprite is rendered on a square canvas with its ground point at this place. */
const ORIGIN = { x: 0.5, y: 204 / 320 };
/** The canvas of the fiends; heroes and tiles are rendered on a larger one, for detail. */
const CANVAS = 320;
/** Tiles were rendered for this view scale. */
const RENDERED_SCALE = 2;
const SPRITE_SCALE = VIEW_SCALE / RENDERED_SCALE;
/**
 * How dark a figure can get, whatever the lights: heroes must be found beyond the own hero's
 * light, and fiends keep a cold cast that the warm stone does not have. Applied by the patched
 * light shader (scenery.ts) through the second tint, which the normal tint mode leaves unused.
 */
export const HERO_GLOW = 0x77747c;
export const FIEND_GLOW = 0x4c6066;

function addPage(load: Phaser.Loader.LoaderPlugin, key: string): void {
  load.atlas({
    key,
    textureURL: `assets/atlas/${key}.webp`,
    normalMap: `assets/atlas/${key}_n.webp`,
    atlasURL: `assets/atlas/${key}.json`,
  });
}

export function preloadArt(load: Phaser.Loader.LoaderPlugin): void {
  for (const key of [...CORE, FIRST_PAGE]) addPage(load, key);
}

const asked = new Set<string>([FIRST_PAGE]);

/**
 * Whether the page of a place is there; the first call for one starts loading it, and gives the
 * graphics memory of the place before back. Nothing may show that one any more.
 */
export function loadPage(scene: Phaser.Scene, key: string): boolean {
  if (scene.textures.exists(key)) return true;
  if (!asked.has(key)) {
    for (const old of asked) if (scene.textures.exists(old)) scene.textures.remove(old);
    asked.clear();
    asked.add(key);
    addPage(scene.load, key);
    scene.load.start();
  }
  return false;
}

const FIGURES = {
  [HeroClass.Warrior]: "warrior",
  [HeroClass.Cleric]: "cleric",
  [HeroClass.Ranger]: "ranger",
} as const;

export interface HeroArt {
  figure: (typeof FIGURES)[HeroClassValue];
  page: string;
  /** Pixels along the canvas its frames were rendered on. */
  canvas: number;
}
const heroes = new Map<HeroClassValue, HeroArt>();

/** The figure of a class and where it is; another one stands in if its page did not load. */
export function heroArt(scene: Phaser.Scene, heroClass: HeroClassValue): HeroArt {
  const known = heroes.get(heroClass);
  if (known) return known;
  const others = Object.values(FIGURES).filter((figure) => figure !== FIGURES[heroClass]);
  for (const figure of [FIGURES[heroClass], ...others]) {
    const frame = `${figure}_idle_0_00`;
    const page = CORE.find(
      (key) => scene.textures.exists(key) && scene.textures.get(key).has(frame),
    );
    if (!page) continue;
    const art = { figure, page, canvas: scene.textures.getFrame(page, frame)!.realWidth };
    heroes.set(heroClass, art);
    return art;
  }
  return { figure: "warrior", page: ATLAS, canvas: CANVAS };
}

/** Draws an image at its size in the room, whatever canvas its present frame was rendered on. */
export function fit(image: Phaser.GameObjects.Image, size = 1): Phaser.GameObjects.Image {
  return image.setScale((SPRITE_SCALE * size * CANVAS) / image.frame.realWidth);
}

export function sprite(
  scene: Phaser.Scene,
  frame: string,
  x = 0,
  y = 0,
  page = ATLAS,
): Phaser.GameObjects.Image {
  return fit(scene.add.image(x, y, page, frame).setOrigin(ORIGIN.x, ORIGIN.y));
}
