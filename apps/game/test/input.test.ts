import { describe, expect, it } from "vitest";
import { Button } from "@couch-crawl/protocol";
import { isGameKey, sampleInput } from "../src/input";

describe("keyboard", () => {
  it("moves with WASD or arrows and keeps diagonals at length 1", () => {
    for (const keys of [
      ["KeyW", "KeyD"],
      ["ArrowUp", "ArrowRight"],
    ]) {
      const input = sampleInput(new Set(keys));
      expect(input.stickX).toBeCloseTo(Math.SQRT1_2, 5);
      expect(input.stickY).toBeCloseTo(-Math.SQRT1_2, 5);
    }
    expect(sampleInput(new Set(["KeyA", "KeyD"])).stickX).toBe(0);
  });

  it("maps every action key to its button", () => {
    const cases: Array<[string, number]> = [
      ["Space", Button.Attack],
      ["Digit1", Button.Skill1],
      ["Digit2", Button.Skill2],
      ["Digit3", Button.Skill3],
      ["ShiftLeft", Button.Dodge],
      ["KeyQ", Button.Potion],
    ];
    for (const [code, button] of cases) {
      expect(sampleInput(new Set([code])).buttons).toBe(button);
      expect(isGameKey(code)).toBe(true);
    }
    expect(isGameKey("KeyM")).toBe(false);
  });
});
