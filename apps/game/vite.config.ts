import { existsSync, readdirSync, statSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { galleryFiles } from "./gallery.vite";
import { FIRST_PAGE, atlasPages, gearPages } from "./src/pages";

/**
 * Tells the page which atlas pages there are, so that figures can move to new ones without a change
 * in the game. Read anew with every load of the page in development.
 */
function pages(): Plugin {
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
function artSizes(): Plugin {
  let dir = "";
  return {
    name: "art-sizes",
    configResolved: ({ publicDir }) => void (dir = `${publicDir}/assets`),
    transformIndexHtml: () => {
      const files = [...atlasPages(readdirSync(`${dir}/atlas`)), FIRST_PAGE].flatMap((page) => [
        ...[".webp", "_n.webp", ".json"].map((end) => `atlas/${page}${end}`),
        ...[".bc7", "_n.bc7"].map((end) => `bc7/${page}${end}`),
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
function compressedArt(): Plugin {
  let dir = "";
  let build = false;
  const fresh = (file: string): boolean => {
    const copy = `${dir}/bc7/${file.replace(".webp", ".bc7")}`;
    return existsSync(copy) && statSync(copy).mtimeMs >= statSync(`${dir}/atlas/${file}`).mtimeMs;
  };
  return {
    name: "compressed-art",
    configResolved: ({ publicDir, command }) => {
      dir = `${publicDir}/assets`;
      build = command === "build";
    },
    transformIndexHtml: () => {
      if (build && process.env.VITE_COMPRESSED !== "1") return [];
      const all = readdirSync(`${dir}/atlas`)
        .filter((file) => file.endsWith(".webp"))
        .every(fresh);
      if (build && !all) throw new Error("VITE_COMPRESSED=1: run tools/art/compress.py first");
      return all ? [{ tag: "meta", attrs: { name: "compressed-art" }, injectTo: "head" }] : [];
    },
  };
}

// Relative base so the build works on GitHub Pages under /<repo>/ and on any static host.
export default defineConfig({
  base: "./",
  // The gallery's plugin is for the development server; its build is vite.gallery.config.ts.
  plugins: [pages(), artSizes(), compressedArt(), galleryFiles()],
  build: { outDir: "dist", chunkSizeWarningLimit: 2500 },
});
