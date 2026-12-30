import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { artSizes, compressedArt, pages } from "./art.vite";
import { galleryFiles } from "./gallery.vite";
import { noGpl } from "./noGpl.vite";

const PHONE = "playphone.html";
/** The compressed copies a page takes (tools/art/compress.py). */
const kindFor = (page: string): "etc2" | "bc7" => (page.endsWith(PHONE) ? "etc2" : "bc7");
const here = (file: string): string => fileURLToPath(new URL(file, import.meta.url));

/** Gives the phone page all that the game expects in a page: the body of index.html. */
function sameBody(): Plugin {
  return {
    name: "same-body",
    transformIndexHtml: {
      order: "pre",
      handler: (html, { filename }) => {
        if (!filename.endsWith(PHONE)) return html;
        const body = /<body>([\s\S]*?)<script/.exec(readFileSync(here("index.html"), "utf8"))![1]!;
        if (!/<!-- the game: .*-->/.test(html)) throw new Error(`${PHONE}: no place for the game`);
        return html.replace(/<!-- the game: .*-->/, () => body);
      },
    },
  };
}

// Relative base so the build works on GitHub Pages under /<repo>/ and on any static host.
export default defineConfig({
  base: "./",
  // The gallery's plugin is for the development server; its build is vite.gallery.config.ts.
  plugins: [
    noGpl(),
    sameBody(),
    pages(),
    artSizes(kindFor),
    compressedArt(kindFor),
    galleryFiles(),
  ],
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 2500,
    rollupOptions: { input: [here("index.html"), here(PHONE)] },
  },
});
