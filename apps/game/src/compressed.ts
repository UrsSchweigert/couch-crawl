/**
 * A test (M1-33), on the dev server and in a build made with `VITE_COMPRESSED=1`: `?compressed` loads the compressed copies of the atlas
 * pages (tools/art/compress.py), keeps only the present floor's, and covers the loading of a floor
 * with a screen that says how long it took and what the art takes of the graphics memory.
 */
import Phaser from "phaser";

/** Without it the figures would be black, so such a computer gets the original pages. */
const canShowBC7 = (): boolean =>
  !!document
    .createElement("canvas")
    .getContext("webgl2")
    ?.getExtension("EXT_texture_compression_bptc");

export const COMPRESSED =
  (import.meta.env.DEV || import.meta.env.VITE_COMPRESSED === "1") &&
  new URLSearchParams(window.location.search).has("compressed") &&
  canShowBC7();

/** COMPRESSED_RGBA_BPTC_UNORM: BC7. */
const BC7 = 0x8e8c;
/** The screen stays at least this long, to be seen at all; the note after it this long. */
const SHOWN_MS = 800;
const NOTE_MS = 8000;

export const compressedFiles = (key: string) => ({
  color: `assets/bc7/${key}.bc7`,
  normal: `assets/bc7/${key}_n.bc7`,
});

/** A file of compress.py as Phaser takes a compressed texture. */
function texture(file: ArrayBuffer): Phaser.Types.Textures.CompressedTextureData {
  const [width, height] = new Uint32Array(file, 0, 2) as unknown as [number, number];
  return {
    compressed: true,
    generateMipmap: false,
    width,
    height,
    internalFormat: BC7,
    format: BC7,
    mipmaps: [{ data: new Uint8Array(file, 8), width, height }],
  } as Phaser.Types.Textures.CompressedTextureData;
}

export function addCompressedPage(
  textures: Phaser.Textures.TextureManager,
  key: string,
  color: ArrayBuffer,
  normal: ArrayBuffer,
  frames: object,
): void {
  const page = textures.addCompressedTexture(key, texture(color), frames);
  page?.setDataSource(texture(normal) as unknown as HTMLImageElement);
}

/** What these pages take of the graphics memory, in MiB: a byte a pixel compressed, else four. */
function memory(textures: Phaser.Textures.TextureManager): number {
  let bytes = 0;
  for (const key of textures.getTextureKeys()) {
    const page = textures.get(key);
    for (const part of [...page.source, ...page.dataSource]) {
      bytes += part.width * part.height * (part.compressionAlgorithm ? 1 : 4);
    }
  }
  return Math.round(bytes / 2 ** 20);
}

let screen: HTMLElement | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
let hide: ReturnType<typeof setTimeout> | undefined;

/** Covers the page until `ready`. */
export function loadingScreen(scene: Phaser.Scene, level: number, ready: () => boolean): void {
  if (!screen) {
    screen = document.createElement("div");
    screen.id = "loading-floor";
    screen.setAttribute("role", "status");
    document.body.append(screen);
  }
  const node = screen;
  const full =
    "position:fixed;inset:0;z-index:1000;display:flex;align-items:center;" +
    "justify-content:center;background:#0d0b10;color:#e8dcc0;font:28px serif";
  const note =
    "position:fixed;left:8px;bottom:8px;z-index:1000;pointer-events:none;" +
    "background:#0d0b10cc;color:#e8dcc0;font:14px sans-serif;padding:4px 8px";
  clearInterval(timer);
  clearTimeout(hide);
  node.hidden = false;
  node.style.cssText = full;
  node.textContent = `Loading floor ${level}…`;
  const from = performance.now();
  let took: number | undefined;
  timer = setInterval(() => {
    if (took === undefined && ready()) took = performance.now() - from;
    if (took === undefined || performance.now() - from < SHOWN_MS) return;
    clearInterval(timer);
    node.style.cssText = note;
    node.textContent =
      `Compressed test: floor ${level} loaded in ${(took / 1000).toFixed(1)} s, ` +
      `art in graphics memory ${memory(scene.textures)} MiB`;
    hide = setTimeout(() => (node.hidden = true), NOTE_MS);
  }, 50);
}
