/** The phone page (docs/specs/phone.md) keeps the pages of one floor and of its own party only. */
import type Phaser from "phaser";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HeroClass } from "@couch-crawl/protocol";
import { FIRST_PAGE, floorPages } from "../src/pages";

vi.hoisted(() => {
  vi.stubGlobal("document", {
    querySelector: () => null,
    documentElement: { classList: { contains: (name: string) => name === "playphone" } },
  });
  vi.stubGlobal("window", { location: { search: "?class=ranger&healers=2&floor=3" } });
});
vi.mock("phaser", () => ({ default: { Loader: { Events: {} } } }));
vi.mock("../src/compressed", () => ({
  COMPRESSED: true,
  compressedFiles: (key: string) => ({ color: key, normal: key }),
  loadingScreen: () => undefined,
}));
const there = new Set<string>();
vi.mock("../src/pageLoader", () => ({
  loadPage: (_: unknown, key: string) => Promise.resolve(void there.add(key)),
  fetchAhead: () => Promise.resolve(),
  pageFiles: (key: string) => ({ atlasURL: key }),
}));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("loads whom the party has, and lets go of a floor with the next one", async () => {
  const { loadFloor, preloadArt } = await import("../src/art");
  const first: string[] = [];
  preloadArt(
    {
      on: () => undefined,
      binary: () => undefined,
      json: (key: string) => void first.push(key.replace(".frames", "")),
    } as unknown as Phaser.Loader.LoaderPlugin,
    () => undefined,
  );
  expect(first).toEqual(expect.arrayContaining(["atlas", "living", "ranger", "cleric"]));
  expect(first).not.toContain("warrior");
  expect(first).not.toContain(FIRST_PAGE);

  const scene = {
    textures: {
      exists: (key: string) => there.has(key),
      remove: (key: string) => void there.delete(key),
    },
  } as unknown as Phaser.Scene;
  for (const level of [3, 4]) {
    loadFloor(scene, level, [HeroClass.Ranger, HeroClass.Cleric]);
    // Long enough for the neighbours' pages, which a computer would keep too.
    await vi.advanceTimersByTimeAsync(20_000);
    for (const page of floorPages(level)) expect(there.has(page), page).toBe(true);
  }
  const old = floorPages(3).filter((page) => !floorPages(4).includes(page));
  const next = floorPages(5).filter((page) => !floorPages(4).includes(page));
  for (const page of [...old, ...next]) expect(there.has(page), page).toBe(false);
});
