import { ALL_QUESTS, HeroClass } from "@couch-crawl/protocol";
import { Difficulty, STAFF } from "@couch-crawl/sim";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  startClass,
  startDifficulty,
  startFloor,
  startPuzzle,
  startQuests,
  startSeed,
} from "../src/start";

function gameAt(search: string, dev: boolean): void {
  vi.stubEnv("DEV", dev);
  vi.stubGlobal("window", { location: { search } });
}
const builtGameAt = (search: string): void => gameAt(search, false);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("what the address says to the built game", () => {
  it("lets local play start on a floor with a class", () => {
    builtGameAt("?floor=7&class=cleric&healers=2");
    expect(startFloor()).toBe(7);
    expect(startClass()).toBe(HeroClass.Cleric);
  });

  it("is relaxed unless it is asked to be hard, and a session is not asked", () => {
    for (const [search, difficulty] of [
      ["", Difficulty.Relaxed],
      ["?hard=0", Difficulty.Relaxed],
      ["?hard=1", Difficulty.Normal],
      ["?online&hard=1", Difficulty.Relaxed],
      ["?code=AB12&hard=1", Difficulty.Relaxed],
    ] as const) {
      builtGameAt(search);
      expect(startDifficulty(), search).toBe(difficulty);
    }
  });

  it("keeps the floors below the King to the dev server: whoever is there has won", () => {
    for (const floor of [11, 12, 13]) {
      builtGameAt(`?floor=${floor}`);
      expect(startFloor()).toBe(0);
      gameAt(`?floor=${floor}`, true);
      expect(startFloor()).toBe(floor);
    }
  });

  it("says nothing about floor or class in a session", () => {
    for (const session of ["?online&floor=7&class=cleric", "?code=AB12&floor=7&class=cleric"]) {
      builtGameAt(session);
      expect(startFloor()).toBe(0);
      expect(startClass()).toBe(HeroClass.Warrior);
    }
  });

  it("starts on the surface for a floor there is not", () => {
    for (const floor of ["", "0", "14", "-1", "2.5", "deep"]) {
      builtGameAt(`?floor=${floor}`);
      expect(startFloor()).toBe(0);
    }
  });

  it("has all quests where nobody has chosen any", () => {
    for (const [search, quests] of [
      ["", ALL_QUESTS],
      ["?floor=3&class=cleric", ALL_QUESTS],
      ["?quests=staff", STAFF],
      ["?quests=fifty,doors", 0b11],
      ["?quests=none", 0],
      ["?watch&safe", 0],
      ["?measure", 0],
      ["?stress", 0],
      ["?watch&quests=fifty", 1],
    ] as const) {
      builtGameAt(search);
      expect(startQuests()).toBe(quests);
    }
  });

  it("keeps seed and puzzle to the dev server", () => {
    builtGameAt("?seed=11&puzzle=2");
    expect(startSeed()).toBeUndefined();
    expect(startPuzzle()).toBe(0);
  });
});
