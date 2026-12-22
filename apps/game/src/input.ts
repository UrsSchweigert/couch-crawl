/**
 * Turns the state of keyboard and mouse into one input sample. Keys are physical
 * `KeyboardEvent.code` values. No DOM or Phaser imports, so it is tested in Node.
 */
import { Button, clampStick } from "@couch-crawl/protocol";
import type { HeroInput } from "@couch-crawl/sim";

/** `keyboard` is the default: aim assist in the simulation picks the target. */
export type ControlScheme = "keyboard" | "mouse";

/** Mouse position relative to the own hero, in world units. */
export interface Mouse {
  x: number;
  y: number;
  leftDown: boolean;
}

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
];

const GAME_KEYS = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT, ...BUTTON_KEYS.map(([k]) => k)]);

/** True for keys whose browser default (scrolling, for example) must not happen. */
export function isGameKey(code: string): boolean {
  return GAME_KEYS.has(code);
}

export function sampleInput(
  scheme: ControlScheme,
  pressed: ReadonlySet<string>,
  mouse: Mouse,
): HeroInput {
  const held = (codes: string[]): number => (codes.some((c) => pressed.has(c)) ? 1 : 0);
  const stick = clampStick(held(RIGHT) - held(LEFT), held(DOWN) - held(UP));
  let buttons = 0;
  for (const [code, button] of BUTTON_KEYS) if (pressed.has(code)) buttons |= button;

  const input: HeroInput = { stickX: stick.x, stickY: stick.y, buttons };
  if (scheme === "mouse") {
    if (mouse.leftDown) input.buttons |= Button.Attack;
    input.aimX = mouse.x;
    input.aimY = mouse.y;
  }
  return input;
}
