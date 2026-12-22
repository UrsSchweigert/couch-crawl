import { describe, expect, it } from "vitest";
import { BOSS_REST_MS, FLASH_MS, flashAfterHit } from "../src/hitFlash";
import { spreadNames, type NameTag } from "../src/nameTags";

describe("hit flash", () => {
  it("lights a fiend again with every hit", () => {
    expect(flashAfterHit(0, 1000, false)).toBe(1000 + FLASH_MS);
    expect(flashAfterHit(1000 + FLASH_MS, 1010, false)).toBe(1010 + FLASH_MS);
  });

  it("lets a boss rest between flashes, however often it is hit", () => {
    let until = 0;
    let lit = 0;
    for (let now = 1000; now < 4000; now += 10) {
      until = flashAfterHit(until, now, true);
      if (until > now) lit += 10;
    }
    expect(lit / 3000).toBeLessThan(0.3);
    expect(lit).toBeGreaterThan(0);
    expect(flashAfterHit(until, until + BOSS_REST_MS, true)).toBe(until + BOSS_REST_MS + FLASH_MS);
  });
});

describe("name tags", () => {
  const tag = (x: number, y: number): NameTag => ({ x, y, width: 40, height: 12 });

  it("leaves names apart where they are", () => {
    expect(spreadNames([tag(0, 100), tag(80, 100), tag(0, 60)])).toEqual([100, 100, 60]);
  });

  it("stacks names that would cover one another, the front one staying", () => {
    const heights = spreadNames([tag(0, 96), tag(10, 100), tag(-10, 98)]);
    expect(heights[1]).toBe(100);
    const sorted = [...heights].sort((a, b) => a - b);
    expect(sorted[1]! - sorted[0]!).toBeGreaterThanOrEqual(12);
    expect(sorted[2]! - sorted[1]!).toBeGreaterThanOrEqual(12);
  });
});
