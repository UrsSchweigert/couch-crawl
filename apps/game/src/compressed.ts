/**
 * Compressed copies of the atlas pages (BC7, tools/art/compress.py): a quarter of the graphics
 * memory for a larger download. The default wherever the page says it has them (vite.config.ts) and
 * the computer can show them; `?original` takes the original pages, `?stats` says how long a floor
 * took to load and what the art takes of the graphics memory.
 *
 * The phone page takes copies at half the size, as ETC2, which phones know instead.
 */
import Phaser from "phaser";
import { brazier } from "@couch-crawl/admin/loading";
import { coverFor } from "./cover";
import { halfFrames } from "./halfPages";
import { TOUCH } from "./touch";

/** As WebGL knows them: COMPRESSED_RGBA_BPTC_UNORM and COMPRESSED_RGBA8_ETC2_EAC. */
const KIND = TOUCH
  ? { name: "etc2", format: 0x9278, extension: "WEBGL_compressed_texture_etc" }
  : { name: "bc7", format: 0x8e8c, extension: "EXT_texture_compression_bptc" };
const NOTE_MS = 8000;

const params = new URLSearchParams(window.location.search);

/** Without it the figures would be black, so such a computer gets the original pages. */
const canShow = (): boolean =>
  !!document
    .createElement("canvas")
    // The kind of context Phaser draws with.
    .getContext("webgl")
    ?.getExtension(KIND.extension);

export const COMPRESSED =
  !!document.querySelector('meta[name="compressed-art"]') && !params.has("original") && canShow();

export const compressedFiles = (key: string) => ({
  color: `assets/${KIND.name}/${key}.${KIND.name}`,
  normal: `assets/${KIND.name}/${key}_n.${KIND.name}`,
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
    internalFormat: KIND.format,
    format: KIND.format,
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
  const page = textures.addCompressedTexture(key, colors, TOUCH ? halfFrames(frames) : frames);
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

/** On the full cover that is there already. */
function offerReload(node: HTMLElement, level: number): void {
  const button = document.createElement("button");
  button.textContent = "Reload";
  button.style.cssText =
    "pointer-events:auto;padding:8px 20px;cursor:pointer;" +
    "background:#2a1f1a;color:#e8dcc0;border:1px solid #d9a85a;font:20px serif";
  button.onclick = () => window.location.reload();
  node.replaceChildren(`Floor ${level} is not loading.`, button);
}

/**
 * Covers the page while a floor is not `ready` in time, which is on a slow connection. It takes no
 * clicks but on its button to reload, shown when the floor does not come, and gives way to a note after a while, since the game goes on behind it; but not before
 * there is a floor to stand on (`stone`).
 */
export function loadingScreen(
  scene: Phaser.Scene,
  level: number,
  ready: () => boolean,
  stone: () => boolean,
): void {
  if (!screen) {
    screen = document.createElement("div");
    screen.id = "loading-floor";
    screen.setAttribute("role", "status");
    document.body.append(screen);
  }
  const node = screen;
  const full =
    "position:fixed;inset:0;z-index:1000;pointer-events:none;display:flex;align-items:center;" +
    "flex-direction:column;gap:16px;justify-content:center;background:#0d0b10;color:#e8dcc0;font:28px var(--body)";
  const note =
    "position:fixed;left:8px;bottom:8px;z-index:1000;pointer-events:none;" +
    "background:#0d0b10cc;color:#e8dcc0;font:14px sans-serif;padding:4px 8px";
  clearInterval(timer);
  clearTimeout(hide);
  node.style.cssText = "display:none";
  const from = performance.now();
  let offered = false;
  timer = setInterval(() => {
    const took = performance.now() - from;
    if (!ready()) {
      const cover = coverFor(took, stone());
      if (cover === "none") return;
      if (cover === "reload") {
        // Once: a button made anew all the time cannot be clicked.
        if (!offered) offerReload(node, level);
        offered = true;
        return;
      }
      offered = false;
      node.style.cssText = cover === "full" ? full : note;
      const words = `Loading floor ${level}…`;
      // Once, so that the fire burns on.
      if (node.textContent !== words) node.replaceChildren(words);
      const fire = node.querySelector(".brazier");
      if (cover === "full" && !fire) node.prepend(brazier());
      else if (cover !== "full") fire?.remove();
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
