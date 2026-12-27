import { afterEach, describe, expect, it } from "vitest";
import { Button } from "@couch-crawl/protocol";
import { HeldKeys, TAP_TICKS, isGameKey, isPressing, isTyping, sampleInput } from "../src/input";
import { keyMap } from "../src/keymap";

afterEach(() => keyMap.reset());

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

  it("goes by the keys that were chosen, and no longer by those they replace", () => {
    keyMap.choose("up", "KeyI");
    keyMap.choose("attack", "KeyJ");
    expect(sampleInput(new Set(["KeyI", "KeyJ"]))).toEqual({
      ...{ stickX: 0, stickY: -1, buttons: Button.Attack },
    });
    expect(sampleInput(new Set(["KeyW", "ArrowUp", "Space"]))).toEqual({
      ...{ stickX: 0, stickY: 0, buttons: 0 },
    });
    expect([isGameKey("KeyJ"), isGameKey("Space")]).toEqual([true, false]);
    // A short tap of the new key is as long as one of the old.
    const keys = new HeldKeys();
    keys.down("KeyJ", false);
    keys.up("KeyJ");
    for (let i = 0; i < TAP_TICKS; i++) expect([...keys.sample()]).toEqual(["KeyJ"]);
  });
});

describe("keys and typing", () => {
  it("holds keys until they are let go, and makes a tap last", () => {
    const keys = new HeldKeys();
    keys.down("KeyW", false);
    keys.down("Space", false);
    keys.up("Space");
    for (let i = 0; i < TAP_TICKS; i++) expect([...keys.sample()]).toEqual(["KeyW", "Space"]);
    expect([...keys.sample()]).toEqual(["KeyW"]);
    keys.up("KeyW");
    keys.down("KeyD", false);
    keys.up("MetaLeft");
    expect(keys.sample().size).toBe(0);
  });

  it("lets go of everything when somebody starts to type", () => {
    const keys = new HeldKeys();
    keys.down("KeyW", false);
    keys.down("Space", false);
    keys.clear();
    expect(sampleInput(keys.sample())).toEqual({ stickX: 0, stickY: 0, buttons: 0 });
  });

  it("does not take a key held while typing for the game once the typing is over", () => {
    const keys = new HeldKeys();
    keys.spend("KeyW");
    expect(keys.down("KeyW", true)).toBe(false);
    expect(keys.sample().size).toBe(0);
    // Pressed anew it is, even if its keyup was never heard.
    expect(keys.down("KeyW", false)).toBe(true);
    expect([...keys.sample()]).toEqual(["KeyW"]);
  });

  it("leaves Space and Enter to a button reached with Tab, and to no other", () => {
    const at = (seen: boolean): EventTarget =>
      Object.assign(new EventTarget(), {
        matches: (selector: string) => selector.includes(":focus-visible") && seen,
      });
    expect(["Space", "Enter", "NumpadEnter", "KeyW"].map((c) => isPressing(at(true), c))).toEqual([
      ...[true, true, true, false],
    ]);
    expect(isPressing(at(false), "Space")).toBe(false);
    expect(isPressing(null, "Space")).toBe(false);
  });

  it("knows a field and the panels one types in", () => {
    const at = (tagName: string, inside = ""): EventTarget =>
      Object.assign(new EventTarget(), {
        tagName,
        closest: (selector: string) => (inside && selector.includes(inside) ? {} : null),
      });
    expect(isTyping(at("INPUT"))).toBe(true);
    expect(isTyping(at("BUTTON", "#chat"))).toBe(true);
    expect(isTyping(at("BUTTON"))).toBe(false);
    expect(isTyping(at("BODY"))).toBe(false);
    expect(isTyping(new EventTarget())).toBe(false);
    expect(isTyping(null)).toBe(false);
  });
});
