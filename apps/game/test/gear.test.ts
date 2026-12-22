import { describe, expect, it } from "vitest";
import { gearCard, gearLine } from "../src/gearText";

describe("gear in words", () => {
  it("says what is better, and by how much", () => {
    expect(gearCard([0, 1, 0], [0, 3, 0])).toEqual({
      text: "Better armour ●●● rare\n+9% health (was +3%)",
      rarity: 3,
    });
    expect(gearCard([0, 0, 0], [0, 0, 2])?.text).toBe("New charm ●● fine\nskills ready 8% sooner");
    expect(gearCard([1, 1, 1], [1, 1, 1])).toBeUndefined();
    expect(gearCard([4, 1, 1], [0, 0, 0])).toBeUndefined();
    expect(gearLine([5, 0, 1])).toBe("weapon ●●●●● legendary, no armour, charm ● common");
  });
});
