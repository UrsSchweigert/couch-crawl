import { describe, expect, it } from "vitest";
import { ROOMY, SIZES, SLIM, SPACE, frameIn } from "../src/frameSize";

const WINDOWS = [
  [1280, 720],
  [1280, 600],
  [1366, 630],
  [1366, 650],
  [1536, 730],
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
    expect(frameIn(1280, 720, 1, "large").around).toBe("both");
    expect(frameIn(1100, 800, 1, "large").around).toBe("top");
    expect(frameIn(1280, 580, 1, "auto")).toMatchObject({ around: "none", height: 579 });
  });

  it("leaves the buttons their place beside the skills when only the party is above", () => {
    for (const [w, h] of WINDOWS)
      for (const size of SIZES) {
        const { width, around } = frameIn(w, h, 1, size);
        if (around === "top") expect(width).toBeGreaterThanOrEqual(960);
      }
    expect(frameIn(1100, 800, 1, "small").around).toBe("none");
  });

  it("keeps the party above and the chat beside in the windows of common laptops", () => {
    for (const [w, h, width] of [
      [1280, 600, 784],
      [1366, 630, 832],
      [1366, 650, 864],
      [1280, 720, 976],
      [1536, 730, 1008],
    ] as const)
      expect(frameIn(w, h, 1, "large")).toMatchObject({ width, around: "both", low: true });
    expect(frameIn(1366, 588, 1, "large")).toMatchObject({ width: 768, around: "both" });
    expect(frameIn(1366, 587, 1, "large")).toMatchObject({ around: "none", low: false });
  });

  it("leaves windows from 760 px of height as they were", () => {
    expect(frameIn(1366, 759, 1, "large").low).toBe(true);
    expect(frameIn(1366, 760, 1, "large")).toMatchObject({ low: false, width: 880 });
    expect(frameIn(1366, 768, 1, "large")).toMatchObject({
      x: 41,
      y: 106,
      width: 896,
      height: 504,
    });
    expect(frameIn(1920, 1080, 1, "large")).toMatchObject({ y: 104, width: 1456, height: 819 });
  });

  it("has the party alone above only where there is room for the buttons below", () => {
    for (let height = 500; height < 760; height++)
      expect(frameIn(1050, height, 1, "large").around).toBe("none");
  });

  it("centres play area and chat together", () => {
    for (const [w, h] of WINDOWS) {
      const { x, width, column, around } = frameIn(w, h, 1, "large");
      if (around !== "both") continue;
      expect(Math.abs(x - (w - (x + width + SPACE + column)))).toBeLessThanOrEqual(1);
    }
  });

  it("never leaves the window, nor do the columns and the skills", () => {
    for (const [w, h] of WINDOWS)
      for (const ratio of [1, 1.25, 1.5, 2, 3])
        for (const size of SIZES) {
          const { x, y, width, height, column, around, low } = frameIn(w, h, ratio, size);
          const rows = low ? SLIM : ROOMY;
          expect(width / height).toBeCloseTo(16 / 9, 1);
          const right = around === "both" ? column + SPACE : 0;
          const above = around === "none" ? 0 : rows.above;
          const below = around === "none" ? 0 : rows.below;
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x + width + right).toBeLessThanOrEqual(w);
          expect(y).toBeGreaterThanOrEqual(above);
          expect(y + height + below).toBeLessThanOrEqual(h);
        }
  });
});
