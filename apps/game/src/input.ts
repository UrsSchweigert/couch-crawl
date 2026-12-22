/**
 * Turns the state of the keyboard into one input sample. Keys are physical
 * `KeyboardEvent.code` values. No DOM or Phaser imports, so it is tested in Node.
 */
import { Button, clampStick } from "@couch-crawl/protocol";
import type { HeroInput } from "@couch-crawl/sim";

const UP = ["KeyW", "ArrowUp"];
const DOWN = ["KeyS", "ArrowDown"];
const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];

const BUTTON_KEYS: ReadonlyArray<readonly [string, number]> = [
  ["Space", Button.Attack],
  ["Digit1", Button.Skill1],
  ["Digit2", Button.Skill2],
  ["Digit3", Button.Skill3],
  ["ShiftLeft", Button.Dodge],
  ["ShiftRight", Button.Dodge],
  ["KeyQ", Button.Potion],
  ["KeyE", Button.Use],
];

const GAME_KEYS = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT, ...BUTTON_KEYS.map(([k]) => k)]);

/** True for keys whose browser default (scrolling, for example) must not happen. */
export function isGameKey(code: string): boolean {
  return GAME_KEYS.has(code);
}

/** A tap counts for this many ticks, so that neither a short one nor a lost packet swallows it. */
export const TAP_TICKS = 4;

/** The keys as they are down, short taps of a button made long enough to be seen. */
export class KeyTaps {
  private readonly left = new Map<string, number>();

  down(code: string): void {
    if (BUTTON_KEYS.some(([key]) => key === code)) this.left.set(code, TAP_TICKS);
  }

  clear(): void {
    this.left.clear();
  }

  /** Once per simulation tick. */
  sample(pressed: ReadonlySet<string>): Set<string> {
    const keys = new Set([...pressed, ...this.left.keys()]);
    for (const [code, ticks] of this.left) {
      if (ticks > 1) this.left.set(code, ticks - 1);
      else this.left.delete(code);
    }
    return keys;
  }
}

/** Movement and buttons from the keys; `mouse.ts` adds what the mouse means. */
export function sampleInput(pressed: ReadonlySet<string>): HeroInput {
  const held = (codes: string[]): number => (codes.some((c) => pressed.has(c)) ? 1 : 0);
  const stick = clampStick(held(RIGHT) - held(LEFT), held(DOWN) - held(UP));
  let buttons = 0;
  for (const [code, button] of BUTTON_KEYS) if (pressed.has(code)) buttons |= button;
  return { stickX: stick.x, stickY: stick.y, buttons };
}
