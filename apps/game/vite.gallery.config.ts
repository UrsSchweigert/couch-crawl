import { defineConfig } from "vite";
import { galleryFiles } from "./gallery.vite";

/**
 * The asset gallery (gallery.html), built on its own after the game so that the game's bundle does
 * not change with it. The assets are in dist/ already.
 */
export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [galleryFiles()],
  build: { outDir: "dist", emptyOutDir: false, rollupOptions: { input: "gallery.html" } },
});
