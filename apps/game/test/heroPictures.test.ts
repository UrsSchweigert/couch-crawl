import type Phaser from "phaser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { HERO_FIGURES } from "../src/pages";

const address = vi.hoisted(() => {
  const at = { search: "" };
  vi.stubGlobal("document", { querySelector: () => null });
  vi.stubGlobal("window", { location: at });
  return at;
});
vi.mock("phaser", () => ({ default: { Loader: { Events: {} } } }));
vi.mock("../src/compressed", () => ({ COMPRESSED: false, loadingScreen: () => undefined }));

/** What was asked for: the page, whether at half its size, and whether in place of the one there. */
let asked: [page: string, half: boolean, anew: boolean][] = [];
const arrive: (() => void)[] = [];
const there = new Set<string>();
vi.mock("../src/pageLoader", () => ({
  loadPage: (_: unknown, key: string, wanted: () => boolean, half: boolean, anew: boolean) =>
    new Promise<void>((done) => {
      asked.push([key, half, anew]);
      arrive.push(() => {
        if (wanted()) there.add(key);
        done();
      });
    }),
  fetchAhead: () => new Promise(() => undefined),
  pageFiles: () => ({}),
}));
const scene = {
  textures: {
    exists: (key: string) => there.has(key),
    remove: (key: string) => void there.delete(key),
  },
} as unknown as Phaser.Scene;
const { Warrior, Cleric, Ranger, Battlemage, Rogue } = HeroClass;
const isHero = (page: string): boolean => HERO_FIGURES.some((figure) => page.startsWith(figure));
const arrived = async (): Promise<void> => {
  for (const come of arrive.splice(0)) come();
  await vi.advanceTimersByTimeAsync(0);
};
const heroesThere = (): string[] => [...there].filter(isHero).sort();

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  asked = [];
  arrive.length = 0;
  there.clear();
  address.search = "?code=ABCDEF";
});
afterEach(() => void vi.useRealTimers());

describe("the pictures of the heroes", () => {
  it("are loaded at the start only for who is there", async () => {
    const start = async (search: string): Promise<string[]> => {
      vi.resetModules();
      address.search = search;
      const { preloadArt } = await import("../src/art");
      const loaded: string[] = [];
      const load = { on: () => undefined, atlas: ({ key }: { key: string }) => loaded.push(key) };
      vi.stubGlobal("document", {
        querySelector: (what: string) =>
          what.includes("atlas-pages")
            ? { content: HERO_FIGURES.flatMap((hero) => [hero, `${hero}_w0`]).join(" ") }
            : null,
      });
      preloadArt(load as unknown as Phaser.Loader.LoaderPlugin, () => undefined);
      return loaded.filter(isHero);
    };
    // Online the server says who plays.
    expect(await start("?code=ABCDEF")).toEqual([]);
    // Alone one's own class, and the Clerics who come along.
    expect(await start("?class=rogue")).toEqual(["rogue", "rogue_w0"]);
    expect(await start("?class=battlemage&healers=1")).toEqual([
      ...["cleric", "cleric_w0"],
      ...["battlemage", "battlemage_w0"],
    ]);
  });

  it("come with the floor for those who play, also on the surface", async () => {
    const { loadFloor } = await import("../src/art");
    loadFloor(scene, 0, [Warrior, Warrior, Battlemage]);
    const pages = asked.map(([page]) => page).filter(isHero);
    expect(pages.sort()).toEqual(["battlemage", "warrior"]);
  });

  it("are of half the size on original pages once the party has too many classes for them", async () => {
    const { heroArt, keepParty, loadFloor } = await import("../src/art");
    const three: HeroClassValue[] = [Warrior, Cleric, Ranger];
    loadFloor(scene, 3, three);
    await arrived();
    expect(heroesThere()).toEqual(["cleric", "ranger", "warrior"]);
    expect(asked.filter(([page, half]) => isHero(page) && half)).toEqual([]);

    asked = [];
    keepParty(scene, [...three, Rogue]);
    // Those there stay until the smaller ones have come.
    expect(heroesThere()).toEqual(["cleric", "ranger", "warrior"]);
    expect(heroArt(scene, Rogue)!.figure).toBe("warrior");
    expect(asked.sort()).toEqual([
      ["cleric", true, true],
      ["ranger", true, true],
      ["rogue", true, false],
      ["warrior", true, true],
    ]);
    await arrived();
    expect(heroArt(scene, Rogue)).toMatchObject({ figure: "rogue", canvas: 640 });

    // And in full again when one class less is there.
    asked = [];
    keepParty(scene, three);
    keepParty(scene, three);
    expect(asked.filter(([page]) => isHero(page)).sort()).toEqual([
      ["cleric", false, true],
      ["ranger", false, true],
      ["warrior", false, true],
    ]);
  });

  it("are asked for again when they came while nobody wanted them", async () => {
    const { heroArt, keepParty, loadFloor } = await import("../src/art");
    const three: HeroClassValue[] = [Warrior, Cleric, Ranger];
    loadFloor(scene, 3, [...three, Rogue]);
    // Somebody tries another class while the picture is on its way, and comes back to this one.
    keepParty(scene, three);
    await arrived();
    expect(heroesThere()).toEqual(["cleric", "ranger", "warrior"]);
    asked = [];
    keepParty(scene, [...three, Rogue]);
    expect(heroArt(scene, Rogue)!.figure).toBe("warrior");
    expect(asked.filter(([page]) => page === "rogue")).toEqual([["rogue", true, false]]);
    await arrived();
    expect(heroArt(scene, Rogue)!.figure).toBe("rogue");
  });

  it("are known by the size that is there, not by one that came for nobody", async () => {
    const { keepParty, loadFloor } = await import("../src/art");
    const four: HeroClassValue[] = [Warrior, Cleric, Ranger, Rogue];
    loadFloor(scene, 3, four.slice(0, 3));
    await arrived();
    // The small Ranger is on its way as the Ranger leaves, so the large one stays.
    keepParty(scene, four);
    keepParty(scene, [Warrior, Cleric]);
    await arrived();
    asked = [];
    keepParty(scene, four);
    expect(asked.filter(([page]) => page === "ranger")).toEqual([["ranger", true, true]]);
  });

  it("give their memory back a while after nobody plays them any more", async () => {
    const { heroArt, keepParty, loadFloor } = await import("../src/art");
    loadFloor(scene, 3, [Cleric, Ranger]);
    await arrived();
    vi.setSystemTime(Date.now());
    heroArt(scene, Ranger);
    keepParty(scene, [Cleric]);
    await vi.advanceTimersByTimeAsync(6000);
    expect(heroesThere()).toEqual(["cleric", "ranger"]);
    await vi.advanceTimersByTimeAsync(6000);
    expect(heroesThere()).toEqual(["cleric"]);
  });

  it("leave nothing to show while none is there", async () => {
    const { heroArt } = await import("../src/art");
    expect(heroArt(scene, Battlemage)).toBeUndefined();
    expect(asked).toEqual([["battlemage", false, false]]);
  });
});
