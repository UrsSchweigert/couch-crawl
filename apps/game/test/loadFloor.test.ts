import type Phaser from "phaser";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HeroClass } from "@couch-crawl/protocol";
import { SMALLS_PAGE, floorPages } from "../src/pages";

vi.hoisted(() => vi.stubGlobal("document", { querySelector: () => null }));
vi.mock("phaser", () => ({ default: {} }));
vi.mock("../src/compressed", () => ({ COMPRESSED: false, loadingScreen: () => undefined }));

/** The pages that were asked for, in order, and what makes each arrive. */
const asked: string[] = [];
const arrive = new Map<string, () => void>();
const there = new Set<string>();
vi.mock("../src/pageLoader", () => ({
  loadPage: (_: unknown, key: string) =>
    new Promise<void>((done) => {
      asked.push(key);
      arrive.set(key, () => (there.add(key), done()));
    }),
  fetchAhead: () => new Promise(() => undefined),
  pageFiles: () => ({}),
}));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("asks for the small things by itself, once the pages of the floor are in", async () => {
  const { loadFloor } = await import("../src/art");
  const scene = {
    textures: { exists: (key: string) => there.has(key), remove: () => undefined },
  } as unknown as Phaser.Scene;
  loadFloor(scene, 4, [HeroClass.Warrior]);
  const own = [...asked];
  expect(own).toEqual(expect.arrayContaining([...floorPages(4)]));
  await vi.advanceTimersByTimeAsync(5000);
  expect(asked).not.toContain(SMALLS_PAGE);
  for (const page of own) arrive.get(page)!();
  await vi.advanceTimersByTimeAsync(1500);
  expect(asked).toEqual([...own, SMALLS_PAGE]);
  // It stays, and is not asked for again.
  arrive.get(SMALLS_PAGE)!();
  loadFloor(scene, 4, [HeroClass.Warrior]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(asked.filter((page) => page === SMALLS_PAGE)).toHaveLength(1);
});
