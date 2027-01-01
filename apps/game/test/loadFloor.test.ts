import type Phaser from "phaser";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HeroClass } from "@couch-crawl/protocol";
import { SMALLS_PAGE, floorPages } from "../src/pages";

vi.hoisted(() => {
  vi.stubGlobal("document", { querySelector: () => null });
  vi.stubGlobal("window", { location: { search: "" } });
});
vi.mock("phaser", () => ({ default: {} }));
vi.mock("../src/compressed", () => ({ COMPRESSED: false, loadingScreen: () => undefined }));

/** The pages that were asked for, in order, and what makes each arrive. */
const asked: string[] = [];
const arrive = new Map<string, () => void>();
const there = new Set<string>();
/** Whether each came at half its size. */
const sizes = new Map<string, boolean>();
vi.mock("../src/pageLoader", () => ({
  loadPage: (_: unknown, key: string, _wanted: () => boolean, half: boolean) =>
    new Promise<void>((done) => {
      asked.push(key);
      sizes.set(key, half);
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

it("loads the bosses at half size for the hall of all four, also one that is there in full", async () => {
  vi.resetModules();
  asked.length = 0;
  there.clear();
  sizes.clear();
  const { loadFloor } = await import("../src/art");
  const removed: string[] = [];
  const scene = {
    textures: {
      exists: (key: string) => there.has(key),
      remove: (key: string) => void (there.delete(key), removed.push(key)),
    },
  } as unknown as Phaser.Scene;
  const enter = async (level: number): Promise<void> => {
    loadFloor(scene, level, [HeroClass.Warrior]);
    for (const page of asked.splice(0)) arrive.get(page)!();
    await vi.advanceTimersByTimeAsync(0);
  };
  await enter(10);
  expect(sizes.get("finalboss")).toBe(false);
  await enter(13);
  expect(removed).toEqual(expect.arrayContaining(["finalboss", "finalboss2"]));
  // The hall's stone is the same page, and stays.
  expect(removed).not.toContain("final");
  for (const page of floorPages(13)) {
    const boss = /^(clapper|morel|hog|finalboss)/.test(page);
    expect([page, there.has(page), sizes.get(page)]).toEqual([page, true, boss]);
  }
  // Again on the same floor: no page of it is loaded anew.
  loadFloor(scene, 13, [HeroClass.Warrior]);
  expect(asked.filter((page) => page !== SMALLS_PAGE)).toEqual([]);
  // And in full again on a floor of its own.
  await enter(10);
  expect(sizes.get("finalboss")).toBe(false);
});
