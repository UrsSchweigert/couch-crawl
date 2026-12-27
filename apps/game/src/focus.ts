/**
 * Who has the focus: a button that was clicked gives the keys back to the game, and one that Tab went
 * to keeps them until Esc. The browser's own `:focus-visible` cannot tell the two apart, since a
 * clicked button gets it as well with the next key.
 */
import { isTyping } from "./input";

const has = (): HTMLElement | undefined =>
  document.activeElement instanceof HTMLElement && document.activeElement !== document.body
    ? document.activeElement
    : undefined;

export function followFocus(): void {
  const clicked = (): void => {
    const at = has();
    if (at?.matches("button, a, summary") && !isTyping(at)) at.blur();
  };
  window.addEventListener("pointerup", clicked);
  window.addEventListener("pointercancel", clicked);
  // On a touch screen the focus comes after the finger is gone. No detail: pressed with a key.
  window.addEventListener("click", (event) => event.detail > 0 && clicked());
}

/** Esc: from a button or a field back to the game. */
export function leaveFocus(): void {
  has()?.blur();
}
