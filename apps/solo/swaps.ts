/**
 * What the app has another file for than the game: modules that only a session needs become empty ones
 * (src/instead/), so that nothing of a server, a chat or a voice is in it at all. Everything not
 * named here is the game's own.
 */
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const SWAPPED = [
  // Not empty: the constant that says that this is the app.
  "soloApp",
  // Not empty either: what has to be bought, and Apple's store.
  "fullGame",
  // To a server and back.
  "connect",
  "join",
  "failures",
  "trouble",
  "troubleView",
  "mercyView",
  "standInView",
  // The others.
  "partyList",
  "partyRows",
  "chatView",
  "signalButtons",
  "signalView",
  "ghostView",
  "pictures",
  "voice",
  "voiceView",
  "voiceLink",
  // The surface, where a team waits and chooses.
  "guideView",
  "heroPanel",
  // What is on the screen of a team, and how its classes work together.
  "briefingView",
  // Measuring, asked for in the address.
  "machine",
  "measureView",
  "whyProbe",
  // By the device instead of the browser.
  "knock",
  // What the app ships of others.
  "licences",
  // Other words: no browser, no connection.
  "loadingWords",
] as const;

const at = (path: string): string =>
  fileURLToPath(new URL(path, import.meta.url)).replaceAll("\\", "/");

/** The game's file of each, and the app's. */
export const SWAPS: ReadonlyMap<string, string> = new Map(
  SWAPPED.map((name) => [at(`../game/src/${name}.ts`), at(`./src/instead/${name}.ts`)]),
);

/** A swap that nothing asks for is a module with a new name, whose old self would get through. */
export function swapped(): Plugin {
  const missing = new Set(SWAPS.keys());
  let build = false;
  return {
    name: "swapped",
    enforce: "pre",
    configResolved: ({ command }) => void (build = command === "build"),
    async resolveId(source, importer, options) {
      if (!importer || !source.startsWith(".")) return null;
      const found = await this.resolve(source, importer, { ...options, skipSelf: true });
      const instead = found && SWAPS.get(found.id.split("?")[0]!);
      if (!instead) return found;
      missing.delete(found.id.split("?")[0]!);
      return instead;
    },
    buildEnd(error) {
      if (build && !error && missing.size > 0)
        this.error(`swaps.ts: nothing asks for ${[...missing].join(", ")}`);
    },
  };
}
