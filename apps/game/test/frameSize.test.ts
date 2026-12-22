import { describe, expect, it } from "vitest";
import { SIZES, frameIn } from "../src/frameSize";

const WINDOWS = [
  [1280, 720],
  [1280, 600],
  [1512, 860],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [480, 320],
  [600, 900],
] as const;

describe("the place of the play area", () => {
  it("shows one rendered pixel for each of the screen, but stays readable", () => {
    expect(frameIn(1920, 1080, 1, "auto")).toMatchObject({ width: 1280, around: "both" });
    expect(frameIn(1920, 1080, 2, "auto")).toMatchObject({ width: 960, around: "both" });
    expect(frameIn(1920, 1080, 2, "small").width).toBe(800);
    expect(frameIn(1920, 1080, 2, "large").width).toBeGreaterThan(1280);
    expect(frameIn(1920, 1080, 2, "fill")).toMatchObject({ width: 1920, height: 1080 });
  });

  it("gives up the chat first, and lays the panels over the game last", () => {
    expect(frameIn(1512, 860, 2, "auto").around).toBe("both");
    expect(frameIn(1280, 720, 1, "auto").around).toBe("left");
    expect(frameIn(1280, 720, 1, "small").around).toBe("both");
    expect(frameIn(1280, 600, 1, "auto")).toMatchObject({ around: "none", height: 599 });
  });

  it("never leaves the window, nor do the columns and the skills", () => {
    for (const [w, h] of WINDOWS)
      for (const ratio of [1, 1.25, 1.5, 2, 3])
        for (const size of SIZES) {
          const { x, y, width, height, column, around } = frameIn(w, h, ratio, size);
          expect(width / height).toBeCloseTo(16 / 9, 1);
          const left = around === "none" ? 0 : column + 16;
          const right = around === "both" ? column + 16 : 0;
          const below = around === "none" ? 0 : 132;
          expect(x).toBeGreaterThanOrEqual(left);
          expect(x + width + right).toBeLessThanOrEqual(w);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y + height + below).toBeLessThanOrEqual(h);
        }
  });
});
