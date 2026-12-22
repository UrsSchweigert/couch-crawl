import { readdirSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { galleryFiles } from "./gallery.vite";
import { atlasPages } from "./src/pages";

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
    ],
  };
}

// Relative base so the build works on GitHub Pages under /<repo>/ and on any static host.
export default defineConfig({
  base: "./",
  // The gallery's plugin is for the development server; its build is vite.gallery.config.ts.
  plugins: [pages(), galleryFiles()],
  build: { outDir: "dist", chunkSizeWarningLimit: 2500 },
});
