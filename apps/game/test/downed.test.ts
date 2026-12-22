import { describe, expect, it } from "vitest";
import { announcement, reviveProgress } from "../src/downed";

describe("downed heroes", () => {
  it("reads the revive progress back from the angle", () => {
    expect(reviveProgress(0)).toBe(0);
    expect(reviveProgress(Math.PI)).toBeCloseTo(0.5);
    expect(reviveProgress(-Math.PI / 2)).toBeCloseTo(0.75);
  });

  it("says what a downed player can hope for", () => {
    const base = { down: true, over: false, cleared: false, online: true };
    expect(announcement(base)).toContain("revives you");
    expect(announcement({ ...base, over: true })).toContain("team lead");
    expect(announcement({ ...base, down: false })).toBe("");
  });
});
