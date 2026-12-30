/**
 * The game for one player as an app (docs/specs/solo-app.md): the program and the art of apps/game,
 * without what only a session needs (swaps.ts, files.ts).
 */
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { artSizes, compressedArt, pages } from "../game/art.vite";
import { noGpl } from "../game/noGpl.vite";
import { copyShared } from "./files";
import { swapped } from "./swaps";

const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/** The page may reach the app's own files and nothing else. */
export const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "connect-src 'self'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob: data:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

/** Not while developing, where the page is told of changes over a connection. */
function policy(): Plugin {
  let build = false;
  return {
    name: "policy",
    configResolved: ({ command }) => void (build = command === "build"),
    transformIndexHtml: (html) => {
      const place = /<!-- policy:[\s\S]*?-->/;
      if (!place.test(html)) throw new Error("index.html: no place for the policy");
      const tag = `<meta http-equiv="Content-Security-Policy" content="${POLICY}" />`;
      return html.replace(place, () => (build ? tag : ""));
    },
  };
}

/** The shared files that the app needs, next to what is built. */
function sharedFiles(): Plugin {
  let [from, to] = ["", ""];
  let write = true;
  return {
    name: "shared-files",
    apply: "build",
    configResolved: ({ publicDir, build, root }) => {
      [from, to] = [publicDir, `${root}/${build.outDir}`];
      write = build.write;
    },
    writeBundle: () => {
      if (write) copyShared(from, to);
    },
  };
}

export default defineConfig({
  root: at("."),
  base: "./",
  publicDir: at("../game/public"),
  server: { port: 5176, strictPort: true },
  plugins: [
    noGpl(),
    swapped(),
    policy(),
    pages(),
    artSizes(() => "etc2"),
    compressedArt(() => "etc2"),
    sharedFiles(),
  ],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // Not everything in there: files.ts.
    copyPublicDir: false,
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        // A licence comes without an ending, and would get a name that ends with a dot.
        assetFileNames: ({ names }) =>
          `assets/[name]-[hash]${names[0]?.includes(".") ? "[extname]" : ".txt"}`,
      },
    },
  },
});
