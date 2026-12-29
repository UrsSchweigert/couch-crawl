/**
 * What a page is told of the art, for every build of the game: apps/game's two pages and the app for
 * gamers (apps/solo). It goes by the files there are, so new ones need no change here.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import type { Plugin } from "vite";
import { FIRST_PAGE, atlasPages, gearPages } from "./src/pages";

/** Which compressed copies a page takes (tools/art/compress.py), by its file name. */
type KindFor = (page: string) => "etc2" | "bc7";

/**
 * Tells the page which atlas pages there are, so that figures can move to new ones without a change
 * in the game. Read anew with every load of the page in development.
 */
export function pages(): Plugin {
  let dir = "";
  return {
    name: "atlas-pages",
    configResolved: ({ publicDir }) => void (dir = `${publicDir}/assets/atlas`),
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { name: "atlas-pages", content: atlasPages(readdirSync(dir)).join(" ") },
        injectTo: "head",
      },
      {
        tag: "meta",
        attrs: { name: "gear-pages", content: gearPages(readdirSync(dir)).join(" ") },
        injectTo: "head",
      },
    ],
  };
}

/**
 * Tells the page how large the files of the start are, for its loading screen: from a server that
 * packs them the browser does not get to know.
 */
export function artSizes(kindFor: KindFor): Plugin {
  let dir = "";
  return {
    name: "art-sizes",
    configResolved: ({ publicDir }) => void (dir = `${publicDir}/assets`),
    transformIndexHtml: (_, { filename }) => {
      const kind = kindFor(filename);
      const files = [...atlasPages(readdirSync(`${dir}/atlas`)), FIRST_PAGE].flatMap((page) => [
        ...[".webp", "_n.webp", ".json"].map((end) => `atlas/${page}${end}`),
        ...["", "_n"].map((end) => `${kind}/${page}${end}.${kind}`),
      ]);
      const sizes = files
        .filter((file) => existsSync(`${dir}/${file}`))
        .map((file) => `${file}:${statSync(`${dir}/${file}`).size}`);
      return [
        { tag: "meta", attrs: { name: "art-sizes", content: sizes.join(" ") }, injectTo: "head" },
      ];
    },
  };
}

/**
 * Says so in the page when there is a compressed copy of every atlas page, no older than the page
 * (tools/art/compress.py). A build takes them only with `VITE_COMPRESSED=1`: they are large, and
 * only a server that packs them should hand them out (infra/aws/publish.sh).
 */
export function compressedArt(kindFor: KindFor): Plugin {
  let dir = "";
  let build = false;
  const fresh = (file: string, kind: string): boolean => {
    const copy = `${dir}/${kind}/${file.replace(".webp", `.${kind}`)}`;
    return existsSync(copy) && statSync(copy).mtimeMs >= statSync(`${dir}/atlas/${file}`).mtimeMs;
  };
  return {
    name: "compressed-art",
    configResolved: ({ publicDir, command }) => {
      dir = `${publicDir}/assets`;
      build = command === "build";
    },
    transformIndexHtml: (_, { filename }) => {
      if (build && process.env.VITE_COMPRESSED !== "1") return [];
      const all = readdirSync(`${dir}/atlas`)
        .filter((file) => file.endsWith(".webp"))
        .every((file) => fresh(file, kindFor(filename)));
      if (build && !all) throw new Error("VITE_COMPRESSED=1: run tools/art/compress.py first");
      return all ? [{ tag: "meta", attrs: { name: "compressed-art" }, injectTo: "head" }] : [];
    },
  };
}
