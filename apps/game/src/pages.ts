/** Which pages of the atlas there are. Shared with the build (vite.config.ts), so nothing else in here. */

/** Loaded when the party gets there, one at a time; every other page is loaded at the start. */
export const PLACE_PAGES: readonly string[] = ["surface", "crypt", "moss", "ice", "final"];

/** Of these, the one every run begins with: loaded at the start as well. */
export const FIRST_PAGE = "surface";

/** The pages to load at the start, from the names of the files. */
export const atlasPages = (files: readonly string[]): string[] =>
  files
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .filter((page) => !PLACE_PAGES.includes(page))
    .sort();
