/**
 * Compressed copies of the atlas pages (BC7, tools/art/compress.py): a quarter of the graphics
 * memory for a larger download. The default wherever the page says it has them (vite.config.ts) and
 * the computer can show them; `?original` takes the original pages, `?stats` says how long a floor
 * took to load and what the art takes of the graphics memory.
 */
import Phaser from "phaser";

/** COMPRESSED_RGBA_BPTC_UNORM: BC7. */
const BC7 = 0x8e8c;
/** A floor that is there within this time is not covered at all. */
const PATIENCE_MS = 300;
const NOTE_MS = 8000;
/** The server goes on: after this the game shows through, with a note that it is still loading. */
const COVER_MS = 8000;

const params = new URLSearchParams(window.location.search);

/** Without it the figures would be black, so such a computer gets the original pages. */
const canShowBC7 = (): boolean =>
  !!document
    .createElement("canvas")
    // The kind of context Phaser draws with.
    .getContext("webgl")
    ?.getExtension("EXT_texture_compression_bptc");

export const COMPRESSED =
  !!document.querySelector('meta[name="compressed-art"]') &&
  !params.has("original") &&
  canShowBC7();

export const compressedFiles = (key: string) => ({
  color: `assets/bc7/${key}.bc7`,
  normal: `assets/bc7/${key}_n.bc7`,
});

/** A file of compress.py as Phaser takes a compressed texture; throws if it is not one. */
function texture(file: ArrayBuffer): Phaser.Types.Textures.CompressedTextureData {
  const [width, height] = new Uint32Array(file, 0, 2) as unknown as [number, number];
  // Cut short, or something else under its name: better the original page than a black one.
  if (!width || !height || file.byteLength !== 8 + width * height) {
    throw new Error("not a compressed page");
  }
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
  // Both are checked before anything is added.
  const [colors, normals] = [texture(color), texture(normal)];
  const page = textures.addCompressedTexture(key, colors, frames);
  page?.setDataSource(normals as unknown as HTMLImageElement);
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

/** Starts over with the original pages, when a compressed one needed at the start is not there. */
export function takeOriginals(): void {
  const url = new URL(window.location.href);
  url.searchParams.set("original", "");
  window.location.replace(url);
}

/**
 * Covers the page while a floor is not `ready` in time, which is on a slow connection. It takes no
 * clicks, and gives way to a note after a while, since the game goes on behind it.
 */
export function loadingScreen(scene: Phaser.Scene, level: number, ready: () => boolean): void {
  if (!screen) {
    screen = document.createElement("div");
    screen.id = "loading-floor";
    screen.setAttribute("role", "status");
    document.body.append(screen);
  }
  const node = screen;
  const full =
    "position:fixed;inset:0;z-index:1000;pointer-events:none;display:flex;align-items:center;" +
    "justify-content:center;background:#0d0b10;color:#e8dcc0;font:28px serif";
  const note =
    "position:fixed;left:8px;bottom:8px;z-index:1000;pointer-events:none;" +
    "background:#0d0b10cc;color:#e8dcc0;font:14px sans-serif;padding:4px 8px";
  clearInterval(timer);
  clearTimeout(hide);
  node.style.cssText = "display:none";
  const from = performance.now();
  timer = setInterval(() => {
    const took = performance.now() - from;
    if (!ready()) {
      if (took < PATIENCE_MS) return;
      node.style.cssText = took < COVER_MS ? full : note;
      node.textContent = `Loading floor ${level}…`;
      return;
    }
    clearInterval(timer);
    node.style.cssText = params.has("stats") ? note : "display:none";
    if (!params.has("stats")) return;
    node.textContent =
      `Floor ${level} loaded in ${(took / 1000).toFixed(1)} s, ` +
      `art in graphics memory ${memory(scene.textures)} MiB`;
    hide = setTimeout(() => (node.style.cssText = "display:none"), NOTE_MS);
  }, 50);
}
