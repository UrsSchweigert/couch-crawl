/**
 * What the two buttons of the mouse do (docs/specs/access.md): on a computer each can be given one of
 * the four skills or the ultimate. Kept in the browser; no DOM, so it is tested.
 */
import type { HeroClassValue } from "@couch-crawl/protocol";
import { LOOKS, SKILL_KEYS as KEYS } from "./hudState";

export type MouseButton = "left" | "right";
/** One of the four skills, 0 to 3, the ultimate, 4, or what the button does if none has been chosen. */
export type ButtonSkill = 0 | 1 | 2 | 3 | 4 | undefined;

export const BUTTON_STORE: Record<MouseButton, string> = { left: "cc.left", right: "cc.right" };
export const BUTTON_NAME: Record<MouseButton, string> = {
  left: "Left mouse button on a fiend",
  right: "Right mouse button",
};
/** What is kept, as far as it still means something. */
export function buttonSkill(kept: string | undefined): ButtonSkill {
  const skill = KEYS.indexOf(kept as (typeof KEYS)[number]);
  return skill < 0 ? undefined : (skill as ButtonSkill);
}
/** What to keep for it. */
export const keptAs = (skill: ButtonSkill): string => (skill === undefined ? "" : KEYS[skill]);

/**
 * The next in turn: nothing chosen, then the four skills and the ultimate. The right button has no
 * nothing: there it is the first skill (MouseControl.rightSkill).
 */
export const nextSkill = (skill: ButtonSkill): ButtonSkill =>
  skill === undefined ? 0 : skill === 4 ? undefined : ((skill + 1) as ButtonSkill);

/** In words, with the name the skill has for this class: the setting stays when the class changes. */
export function buttonWords(
  button: MouseButton,
  skill: ButtonSkill,
  heroClass: HeroClassValue,
): string {
  if (skill === undefined) {
    if (button === "left") return "attack";
    skill = 0;
  }
  const which = skill === 4 ? "ultimate" : `skill ${skill + 1}`;
  const name = `${which}, ${LOOKS[heroClass].skills[skill]![1]}`;
  return button === "left" ? `${name}, then attack` : name;
}
