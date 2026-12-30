import { HeroClass } from "@couch-crawl/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startClass, startFloor, startPuzzle, startSeed } from "../src/start";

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

  it("keeps the hall with all four bosses to the dev server: whoever is there has won", () => {
    builtGameAt("?floor=13");
    expect(startFloor()).toBe(0);
    gameAt("?floor=13", true);
    expect(startFloor()).toBe(13);
  });

  it("says nothing about floor or class in a session", () => {
    for (const session of ["?online&floor=7&class=cleric", "?code=AB12&floor=7&class=cleric"]) {
      builtGameAt(session);
      expect(startFloor()).toBe(0);
      expect(startClass()).toBe(HeroClass.Warrior);
    }
  });

  it("starts on the surface for a floor there is not", () => {
    for (const floor of ["", "0", "11", "12", "14", "2.5", "deep"]) {
      builtGameAt(`?floor=${floor}`);
      expect(startFloor()).toBe(0);
    }
  });

  it("keeps seed and puzzle to the dev server", () => {
    builtGameAt("?seed=11&puzzle=2");
    expect(startSeed()).toBeUndefined();
    expect(startPuzzle()).toBe(0);
  });
});
