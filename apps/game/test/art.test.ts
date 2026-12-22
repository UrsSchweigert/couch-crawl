import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ default: {} }));
const { heroFrame } = await import("../src/art");

describe("hero sprites", () => {
  it("face the way the hero aims on screen", () => {
    expect(heroFrame(0, 1)).toBe("hero0");
    expect(heroFrame(1, 0)).toBe("hero2");
    expect(heroFrame(0, -1)).toBe("hero4");
    expect(heroFrame(-1, 0)).toBe("hero6");
    expect(heroFrame(-1, 1)).toBe("hero7");
  });
});
