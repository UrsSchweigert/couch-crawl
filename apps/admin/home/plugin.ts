/// <reference types="node" />
/**
 * Lets the team lead put the pages on a phone's home screen, where they open full screen and upright.
 * `account.html` and `index.html` say where, with `<!-- home screen -->`; the operator panel does not.
 *
 * The icon always opens the manifest's `start_url`, the bookings, whatever address was open when it
 * was added: so no booking and no code of a link is saved with it.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILES = ["manifest.json", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];

// `vite-ignore`: the manifest names its files itself, so they keep their names and their folder.
const TAGS = `<link rel="manifest" href="./home/manifest.json" vite-ignore />
    <meta name="theme-color" content="#0c0a0d" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Wickwardens" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />`;

/** `accounts`: whether this build has the page that the icon opens. Without it there is no icon. */
export const homeScreen = (accounts: boolean) => ({
  name: "home-screen",
  transformIndexHtml: {
    order: "pre" as const,
    handler: (html: string): string => html.replace("<!-- home screen -->", accounts ? TAGS : ""),
  },
  generateBundle(this: {
    emitFile(file: { type: "asset"; fileName: string; source: Uint8Array }): unknown;
  }): void {
    if (!accounts) return;
    for (const name of FILES) {
      const source = readFileSync(fileURLToPath(new URL(name, import.meta.url)));
      this.emitFile({ type: "asset", fileName: `home/${name}`, source });
    }
  },
});
