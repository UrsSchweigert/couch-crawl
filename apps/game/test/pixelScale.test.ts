import { describe, expect, it } from "vitest";
import { pixelScale, shownWidth } from "../src/pixelScale";

describe("how many pixels the game is drawn with", () => {
  it("is what the screen shows of it, from once to twice the layout", () => {
    expect(shownWidth(1280, 720)).toBe(1280);
    // The lower of the two sides counts.
    expect(shownWidth(1280, 900)).toBe(1280);
    expect(shownWidth(1900, 720)).toBe(1280);
    expect(pixelScale(1280, 1.5, true)).toBe(1.5);
    expect(pixelScale(1280, 3, true)).toBe(2);
    expect(pixelScale(640, 1, true)).toBe(1);
    expect(pixelScale(1280, 2, false)).toBe(1);
  });
});
