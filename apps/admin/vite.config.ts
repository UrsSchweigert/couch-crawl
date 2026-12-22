import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  // Next to the game's 5173; the invite link points there.
  server: { port: 5174, strictPort: true },
  build: { outDir: "dist" },
});
