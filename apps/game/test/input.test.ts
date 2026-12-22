import { describe, expect, it } from "vitest";
import { Button } from "@couch-crawl/protocol";
import { isGameKey, sampleInput } from "../src/input";

const mouse = { x: 30, y: -40, leftDown: true };

describe("keyboard scheme", () => {
  it("moves with WASD or arrows and keeps diagonals at length 1", () => {
    for (const keys of [
      ["KeyW", "KeyD"],
      ["ArrowUp", "ArrowRight"],
    ]) {
      const input = sampleInput("keyboard", new Set(keys), mouse);
      expect(input.stickX).toBeCloseTo(Math.SQRT1_2, 5);
      expect(input.stickY).toBeCloseTo(-Math.SQRT1_2, 5);
    }
    expect(sampleInput("keyboard", new Set(["KeyA", "KeyD"]), mouse).stickX).toBe(0);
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
      expect(sampleInput("keyboard", new Set([code]), mouse).buttons).toBe(button);
      expect(isGameKey(code)).toBe(true);
    }
    expect(isGameKey("KeyM")).toBe(false);
  });

  it("ignores the mouse", () => {
    const input = sampleInput("keyboard", new Set(), mouse);
    expect(input.buttons).toBe(0);
    expect(input.aimX).toBeUndefined();
  });
});

describe("mouse scheme", () => {
  it("aims at the pointer and attacks with the left button", () => {
    const input = sampleInput("mouse", new Set(["KeyW"]), mouse);
    expect([input.aimX, input.aimY]).toEqual([30, -40]);
    expect(input.buttons).toBe(Button.Attack);
    expect(input.stickY).toBe(-1);
  });

  it("does not attack while the button is up", () => {
    expect(sampleInput("mouse", new Set(), { ...mouse, leftDown: false }).buttons).toBe(0);
  });
});
