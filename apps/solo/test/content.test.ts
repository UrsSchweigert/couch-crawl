/// <reference types="node" />
/**
 * Whatever the shared game has is in the app (D20: levels, campaigns, characters and the like are
 * usable in both). A new class, floor, fiend, boss, quest, picture or sound that does not reach the
 * app fails here; none of them is listed in apps/solo.
 */
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HeroClass } from "@couch-crawl/protocol";
import { BOSSES, CASTING_HALL, ENEMY_KINDS, FINAL_FLOOR, Shrine } from "@couch-crawl/sim";
import type { Plugin } from "vite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { compressedArt } from "../../game/art.vite";
import { QUESTS_DE } from "../../game/src/german/quests";
import { LOOKS } from "../../game/src/hudState";
import { INTROS } from "../../game/src/intro";
import { bedFor, musicPath, trackFor } from "../../game/src/music";
import {
  FIGURE_PAGES,
  GEAR_PAGES,
  HERO_FIGURES,
  THROWS_PAGES,
  atlasPages,
  floorPages,
  gearPages,
  namedPageOf,
  secretPageOf,
} from "../../game/src/pages";
import { FLOORS, PHONE_CLASSES } from "../../game/src/phoneChoice";
import { QUEST_WORDS } from "../../game/src/questWords";
import { SHRINE_WORDS } from "../../game/src/shrineText";
import { CLIP_FAMILIES, clipPath, type ClipFamily } from "../../game/src/soundClips";
import { SESSION_PAGES, appFiles } from "../files";
import { SHARED, builtApp, type Built } from "./built";

const files = new Set(appFiles(SHARED));
const all = readdirSync(SHARED, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name).slice(SHARED.length + 1));
const atlas = readdirSync(join(SHARED, "assets/atlas"));
/** The two of the Foundry and the Casting Hall below the last one too. */
const PLAYED = Array.from({ length: CASTING_HALL }, (_, i) => i + 1);

/** Pages of the atlas that are not in the app, or not whole. */
const lacking = (pages: readonly (string | undefined)[]): string[] =>
  pages.flatMap((page) =>
    page === undefined
      ? []
      : [".webp", "_n.webp", ".json"]
          .map((end) => `assets/atlas/${page}${end}`)
          .filter((file) => !files.has(file)),
  );
/** Every text in a table of words, however deep. */
const wordsOf = (table: unknown): string[] =>
  typeof table === "string"
    ? [table]
    : typeof table === "object" && table
      ? Object.values(table).flatMap(wordsOf)
      : [];

let app: Built;
beforeAll(async () => void (app = await builtApp()), 120_000);

describe("the app has everything of the shared game", () => {
  it("every class: to choose, with its figure, weapons and armour", () => {
    const classes = Object.keys(HeroClass).map((name) => name.toLowerCase());
    expect([...PHONE_CLASSES]).toEqual(classes);
    expect([...HERO_FIGURES].sort()).toEqual([...classes].sort());
    expect(lacking([...HERO_FIGURES, ...GEAR_PAGES.filter((p) => !p.endsWith("_a0"))])).toEqual([]);
    for (const { name } of Object.values(LOOKS)) expect(app.texts).toContain(name);
  });

  it("every floor: to begin on, with its stones, fiends, secrets and music", () => {
    expect(FLOORS).toBe(FINAL_FLOOR);
    for (const level of PLAYED) {
      expect(floorPages(level).length, `floor ${level}`).toBeGreaterThan(0);
      expect(lacking([...floorPages(level), secretPageOf(level), namedPageOf(level)])).toEqual([]);
      const tracks = [trackFor(level), trackFor(level, "boss"), trackFor(level, "final")];
      for (const track of tracks) expect(files).toContain(musicPath(track));
      const bed = bedFor(level);
      if (bed) expect(files).toContain(`assets/sfx/${bed}.mp3`);
    }
  });

  it("the fight with all four bosses: the way there, its name, and a word of it before one buys", () => {
    const offer = app.texts.find((text) => text.includes("all four of them at once"));
    expect(offer).toContain("in the Casting Hall");
    for (const button of ["Go down", "End here"]) expect(app.texts).toContain(button);
    expect(app.texts).toContain("The Casting Hall");
    const sold = app.texts.find((text) => text.includes("end of the story, then"));
    expect(sold).toContain("the Old Foundry and all four bosses at once.");
  });

  it("every fiend and boss, with its film", () => {
    const types = [...Object.keys(ENEMY_KINDS), ...Object.keys(BOSSES)].map(Number);
    for (const type of new Set(types)) {
      expect(FIGURE_PAGES[type], `fiend ${type}`).toBeDefined();
      expect(lacking([...FIGURE_PAGES[type]!, THROWS_PAGES[type]])).toEqual([]);
    }
    for (const { name } of Object.values(BOSSES)) expect(app.texts).toContain(name);
    for (const { file } of Object.values(INTROS))
      for (const end of ["webp", "webm", "mp4"])
        expect(files).toContain(`assets/intro/${file}.${end}`);
  });

  it("every sound", () => {
    for (const [family, { variants }] of Object.entries(CLIP_FAMILIES))
      for (let i = 0; i < variants; i++) expect(files).toContain(clipPath(family as ClipFamily, i));
  });

  it("every word of the quests, in both languages, and of the shrines", () => {
    for (const text of [...wordsOf(QUEST_WORDS), ...wordsOf(QUESTS_DE), ...wordsOf(SHRINE_WORDS)])
      expect(app.texts).toContain(text);
    const { None, ...shrines } = Shrine;
    expect(Object.keys(SHRINE_WORDS.kinds)).toEqual(Object.values(shrines).map(String));
    expect(None).toBe(0);
  });

  it("tells the page of every page of pictures, as the game's build does", () => {
    const meta = (name: string): string[] =>
      new RegExp(`<meta name="${name}" content="([^"]*)"`).exec(app.html)![1]!.split(" ");
    expect(meta("atlas-pages")).toEqual(atlasPages(atlas));
    expect(meta("gear-pages")).toEqual(gearPages(atlas));
  });
});

describe("what the app leaves out of the shared files", () => {
  it("is the ghost of a session's host, the picture of its screen, notes, and what is for computers", () => {
    const out = all.filter((file) => !files.has(file));
    const known = /\.md$|\.gitkeep$|^able\.js$|^assets\/bc7\//;
    const pages = out.filter((file) => !known.test(file) && !file.startsWith("assets/etc2/"));
    // And the picture of a team's screen, with its chat and its calls.
    expect(pages.sort()).toEqual(
      [
        "screen.webp",
        ...SESSION_PAGES.flatMap((page) =>
          [".json", ".webp", "_n.webp"].map((end) => `assets/atlas/${page}${end}`),
        ),
      ].sort(),
    );
  });
});

describe("the smaller pictures for phones", () => {
  /** What the build's plugin says of an atlas with these files, compressed or not. */
  function built(made: readonly string[], copies: readonly string[]): unknown {
    const dir = mkdtempSync(join(tmpdir(), "solo-art-"));
    try {
      for (const folder of ["atlas", "etc2"])
        mkdirSync(join(dir, "assets", folder), { recursive: true });
      for (const file of made) writeFileSync(join(dir, "assets/atlas", file), "");
      for (const file of copies) writeFileSync(join(dir, "assets/etc2", file), "");
      const plugin = compressedArt(() => "etc2") as Plugin & {
        configResolved(config: object): void;
        transformIndexHtml(html: string, about: object): unknown;
      };
      plugin.configResolved({ publicDir: dir, command: "build" });
      return plugin.transformIndexHtml("", { filename: "index.html" });
    } finally {
      rmSync(dir, { recursive: true });
    }
  }

  it("are asked for by the app's build for every page, or it fails", () => {
    vi.stubEnv("VITE_COMPRESSED", "1");
    try {
      const made = ["old.webp", "old_n.webp", "new.webp", "new_n.webp"];
      const copies = made.map((file) => file.replace(".webp", ".etc2"));
      expect(built(made, copies)).toHaveLength(1);
      expect(() => built(made, copies.slice(0, 3))).toThrow("compress.py");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
