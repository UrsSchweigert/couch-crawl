/**
 * Loads a page of the atlas while the game runs. Phaser's loader leaves the decoding of a picture
 * to the moment it goes to the graphics card, which stops the game for up to a quarter of a second
 * for a large page. Here the browser decodes it beside the game first.
 */
import Phaser from "phaser";
import { COMPRESSED, addCompressedPage, compressedFiles } from "./compressed";
import { halfFrames, halfPicture } from "./halfPages";
import { TOUCH } from "./touch";

interface Picture {
  /** Undecoded: what Phaser keeps, in case the graphics card forgets its textures. */
  image: HTMLImageElement | HTMLCanvasElement;
  /** Decoded, for the upload only. */
  bitmap: ImageBitmap | undefined;
}

export const pageFiles = (key: string) => ({
  textureURL: `assets/atlas/${key}.webp`,
  normalMap: `assets/atlas/${key}_n.webp`,
  atlasURL: `assets/atlas/${key}.json`,
});

async function get(url: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

async function picture(url: string, webgl: boolean, half: boolean): Promise<Picture> {
  const blob = await (await get(url)).blob();
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  await new Promise((loaded, failed) => {
    image.onload = loaded;
    image.onerror = () => failed(new Error(`${url}: not a picture`));
  }).finally(() => URL.revokeObjectURL(image.src));
  if (TOUCH) return { image: halfPicture(image), bitmap: undefined };
  const shown = half ? halfPicture(image) : image;
  // As Phaser would upload the image. An old browser that cannot do it takes the slow way.
  const bitmap = webgl
    ? await createImageBitmap(half ? (shown as HTMLCanvasElement) : blob, {
        imageOrientation: "flipY",
        premultiplyAlpha: "premultiply",
      }).catch(() => undefined)
    : undefined;
  return { image: shown, bitmap };
}

async function binary(url: string): Promise<ArrayBuffer> {
  return (await get(url)).arrayBuffer();
}

async function loadCompressedPage(
  scene: Phaser.Scene,
  key: string,
  wanted: () => boolean,
): Promise<void> {
  const files = compressedFiles(key);
  const [color, normal, frames] = await Promise.all([
    binary(files.color),
    binary(files.normal),
    get(pageFiles(key).atlasURL).then((response) => response.json() as Promise<object>),
  ]);
  if (wanted() && !scene.textures.exists(key)) {
    addCompressedPage(scene.textures, key, color, normal, frames);
  }
}

/**
 * Puts the files of a page into the browser's cache, for loadPage() later: one after the
 * other, behind all else that is loading, and nothing is decoded or goes to the graphics card.
 */
export async function fetchAhead(key: string, signal: AbortSignal): Promise<void> {
  const files = COMPRESSED
    ? [...Object.values(compressedFiles(key)), pageFiles(key).atlasURL]
    : Object.values(pageFiles(key));
  for (const url of files) {
    const { body } = await get(url, { signal, priority: "low" });
    // The cache has it only once it is read to the end.
    await body?.pipeTo(new WritableStream(), { signal });
  }
}

/**
 * Adds the page unless `wanted` says no by the time it is here. Rejects if it cannot be loaded.
 * `half`: the original page at half its size, as every page is on a phone. `anew`: in place of the one
 * that is there.
 */
export async function loadPage(
  scene: Phaser.Scene,
  key: string,
  wanted: () => boolean,
  half = false,
  anew = false,
): Promise<void> {
  if (COMPRESSED) {
    try {
      return await loadCompressedPage(scene, key, wanted);
    } catch (error) {
      // The original page instead.
      console.warn("compressed page not loaded", error);
    }
  }
  const webgl = scene.renderer.type === Phaser.WEBGL;
  const { textureURL, normalMap, atlasURL } = pageFiles(key);
  const [color, normal, frames] = await Promise.all([
    picture(textureURL, webgl, half),
    picture(normalMap, webgl, half),
    get(atlasURL).then((response) => response.json() as Promise<object>),
  ]);
  const pictures = [color, normal];
  const there = scene.textures.exists(key);
  if (wanted() && (anew || !there)) {
    // Both in one go, so that no frame is drawn without it.
    if (there) scene.textures.remove(key);
    const [source, dataSource] = pictures.map(
      ({ image, bitmap }) => (bitmap ?? image) as HTMLImageElement,
    );
    const texture = scene.textures.addAtlas(
      key,
      source!,
      TOUCH || half ? halfFrames(frames) : frames,
      dataSource,
    );
    [texture?.source[0], texture?.dataSource[0]].forEach((part, i) => {
      if (!part) return;
      const { image } = pictures[i]!;
      part.source = image;
      part.image = image;
      if (part.glTexture) part.glTexture.pixels = image;
    });
  }
  for (const { bitmap } of pictures) bitmap?.close();
}
