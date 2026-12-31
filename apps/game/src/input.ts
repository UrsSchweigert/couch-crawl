/**
 * Turns the state of the keyboard into one input sample. Which key does
 * what is in keymap.ts. No DOM or Phaser imports, so it is tested in Node.
 */
import { Button, clampStick } from "@couch-crawl/protocol";
import type { HeroInput } from "@couch-crawl/sim";
import { keyMap, type KeyAction } from "./keymap";

const BUTTONS: Partial<Record<KeyAction, number>> = {
  attack: Button.Attack,
  skill1: Button.Skill1,
  skill2: Button.Skill2,
  skill3: Button.Skill3,
  skill4: Button.Skill4,
  skill5: Button.Skill5,
  dodge: Button.Dodge,
  potion: Button.Potion,
  use: Button.Use,
};
const WALKS: ReadonlySet<KeyAction | undefined> = new Set(["up", "down", "left", "right"]);

const buttonOf = (code: string): number => BUTTONS[keyMap.actionOf(code)!] ?? 0;

/** True for the keys that play the hero. */
export function isGameKey(code: string): boolean {
  return WALKS.has(keyMap.actionOf(code)) || buttonOf(code) !== 0;
}

/** A tap counts for this many ticks, so that neither a short one nor a lost packet swallows it. */
export const TAP_TICKS = 4;

/** The keys as they are down, short taps of a button made long enough to be seen. */
export class KeyTaps {
  private readonly left = new Map<string, number>();

  down(code: string): void {
    if (buttonOf(code)) this.left.set(code, TAP_TICKS);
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

/**
 * The keys that are down for the game. A press that began while typing, or that picked a card, is
 * not for the game until the key is let go.
 */
export class HeldKeys {
  private readonly held = new Set<string>();
  private readonly spent = new Set<string>();
  private readonly taps = new KeyTaps();

  /** False when the press is not for the game. `repeat`: the key was down already. */
  down(code: string, repeat: boolean): boolean {
    if (repeat && this.spent.has(code)) return false;
    this.spent.delete(code);
    this.held.add(code);
    if (!repeat) this.taps.down(code);
    return true;
  }

  /** This press was for something else. */
  spend(code: string): void {
    this.held.delete(code);
    this.spent.add(code);
  }

  up(code: string): void {
    this.held.delete(code);
    this.spent.delete(code);
    // macOS sends no keyup for keys released while Cmd is held.
    if (code.startsWith("Meta")) this.held.clear();
  }

  /** The keys go elsewhere, or their keyup will not be heard: nothing is held any more. */
  clear(): void {
    this.held.clear();
    this.spent.clear();
    this.taps.clear();
  }

  /** Once per simulation tick. */
  sample(): Set<string> {
    return this.taps.sample(this.held);
  }
}

/** Whether keys pressed there are text, or work a form, and none of the game's business. */
export function isTyping(target: EventTarget | null): boolean {
  const at = target as { tagName?: string; closest?: (selector: string) => unknown } | null;
  return at?.tagName === "INPUT" || Boolean(at?.closest?.("#join, #chat"));
}

/**
 * Whether this key presses the button, link or heading that has the focus. The keyboard has gone
 * there then: what was clicked does not keep it (focus.ts).
 */
export function isPressing(target: EventTarget | null, code: string): boolean {
  if (!/^(Space|Enter|NumpadEnter)$/.test(code)) return false;
  const at = target as { matches?: (selector: string) => boolean } | null;
  return Boolean(at?.matches?.("button, a, summary"));
}

/** Movement and buttons from the keys; `mouse.ts` adds what the mouse means. */
export function sampleInput(pressed: ReadonlySet<string>): HeroInput {
  const held = new Set([...pressed].map((code) => keyMap.actionOf(code)));
  const way = (action: KeyAction): number => Number(held.has(action));
  const stick = clampStick(way("right") - way("left"), way("down") - way("up"));
  let buttons = 0;
  for (const code of pressed) buttons |= buttonOf(code);
  return { stickX: stick.x, stickY: stick.y, buttons };
}
