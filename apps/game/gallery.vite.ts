import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const ID = "virtual:gallery-files";
const ASSETS = fileURLToPath(new URL("./public/assets/", import.meta.url));

/** The asset files there are, for the gallery page: a new one shows without a change to the page. */
export function galleryFiles(): Plugin {
  const list = (folder: string, ending: string) =>
    readdirSync(`${ASSETS}${folder}`)
      .filter((file) => file.endsWith(ending))
      .map((file) => file.slice(0, -ending.length))
      .sort();
  return {
    name: "gallery-files",
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load: (id) =>
      id === `\0${ID}`
        ? `export default ${JSON.stringify({
            atlas: list("atlas", ".json"),
            sfx: list("sfx", ".mp3"),
            music: list("music", ".m4a"),
          })};`
        : undefined,
  };
}
