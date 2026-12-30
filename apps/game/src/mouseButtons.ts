/**
 * What the two buttons of the mouse do (docs/specs/access.md): on a computer each can be given one of
 * the three skills. Kept in the browser; no DOM, so it is tested.
 */
import type { HeroClassValue } from "@couch-crawl/protocol";
import { LOOKS } from "./hudState";
import type { KeyAction } from "./keymap";

export type MouseButton = "left" | "right";
/** One of the three skills, 0 to 2, or what the button does if none has been chosen. */
export type ButtonSkill = 0 | 1 | 2 | undefined;

export const BUTTON_STORE: Record<MouseButton, string> = { left: "cc.left", right: "cc.right" };
export const BUTTON_NAME: Record<MouseButton, string> = {
  left: "Left mouse button on a fiend",
  right: "Right mouse button",
};
const USUAL: Record<MouseButton, string> = { left: "attack", right: "the skill you used last" };
const KEYS = ["skill1", "skill2", "skill3"] as const satisfies readonly KeyAction[];

/** What is kept, as far as it still means something. */
export function buttonSkill(kept: string | undefined): ButtonSkill {
  const skill = KEYS.indexOf(kept as (typeof KEYS)[number]);
  return skill < 0 ? undefined : (skill as ButtonSkill);
}
/** What to keep for it. */
export const keptAs = (skill: ButtonSkill): string => (skill === undefined ? "" : KEYS[skill]);

/** The next in turn: as usual, then the three skills. */
export const nextSkill = (skill: ButtonSkill): ButtonSkill =>
  skill === undefined ? 0 : skill === 2 ? undefined : ((skill + 1) as ButtonSkill);

/** In words, with the name the skill has for this class: the setting stays when the class changes. */
export function buttonWords(
  button: MouseButton,
  skill: ButtonSkill,
  heroClass: HeroClassValue,
): string {
  if (skill === undefined) return USUAL[button];
  const name = `skill ${skill + 1}, ${LOOKS[heroClass].skills[skill]![1]}`;
  return button === "left" ? `${name}, then attack` : name;
}
