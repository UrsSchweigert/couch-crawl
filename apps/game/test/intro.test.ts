import { existsSync } from "node:fs";
import { BOSSES, FILMED, isIntroduced } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { INTROS, INTRO_SECONDS, introName, pictureFor, shotAt } from "../src/intro";

describe("the introduction of a boss", () => {
  it("exists for every boss, with its name, and takes 5 to 8 seconds", () => {
    expect(Object.keys(INTROS)).toEqual(Object.keys(BOSSES));
    for (const [type, { name }] of Object.entries(BOSSES)) expect(introName(+type)).toBe(name);
    expect(INTRO_SECONDS).toBeGreaterThanOrEqual(5);
    expect(INTRO_SECONDS).toBeLessThanOrEqual(8);
  });

  it("has its film and its still wherever the released game shows it", () => {
    for (const [type, { file }] of Object.entries(INTROS)) {
      if (!isIntroduced(+type, FILMED)) continue;
      for (const kind of ["webm", "mp4", "webp"]) {
        const path = new URL(`../public/assets/intro/${file}.${kind}`, import.meta.url);
        expect(existsSync(path), `${file}.${kind}`).toBe(true);
      }
    }
  });

  it("has a camera that moves smoothly and never shows an edge of the picture", () => {
    for (const intro of Object.values(INTROS)) {
      expect(intro.name).toBeLessThan(INTRO_SECONDS - 2);
      let before = shotAt(intro, 0);
      for (let frame = 0; frame <= INTRO_SECONDS * 60; frame++) {
        const shot = shotAt(intro, frame / 60);
        const room = (shot.zoom - 1) / 2 + 1e-9;
        expect(Math.abs(shot.x)).toBeLessThanOrEqual(room);
        expect(Math.abs(shot.y)).toBeLessThanOrEqual(room);
        expect(Math.abs(shot.zoom - before.zoom)).toBeLessThan(0.02);
        before = shot;
      }
    }
  });

  it("shows the film only if it is there in time, and the still to who wants no motion", () => {
    const at = (seconds: number, ready = true, calm = false) => ({ seconds, ready, calm });
    expect(pictureFor(undefined, at(0))).toBe("film");
    expect(pictureFor(undefined, at(0, false))).toBe("still");
    expect(pictureFor("still", at(0.5))).toBe("film");
    expect(pictureFor("still", at(3))).toBe("still");
    // Once it runs it stays, also while it is loading more.
    expect(pictureFor("film", at(3, false))).toBe("film");
    expect(pictureFor(undefined, at(0, true, true))).toBe("still");
  });
});
