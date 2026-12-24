import { describe, expect, it } from "vitest";
import { coverFor } from "../src/cover";

describe("the cover while a floor is loading", () => {
  it("does not flash up for a floor that is there at once", () => {
    expect(coverFor(100, false)).toBe("none");
  });

  it("gives way to a note after a while, since the game goes on behind it", () => {
    expect(coverFor(1000, true)).toBe("full");
    expect(coverFor(9000, true)).toBe("note");
  });

  it("stays as long as there is neither floor nor wall to be seen", () => {
    expect(coverFor(60_000, false)).toBe("full");
  });
});
