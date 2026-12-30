/**
 * Buttons that must work while a thumb holds the stick, on the phone page only: a browser makes a
 * click of the first finger alone, so these take the press itself and not the click after it.
 */
/** What is not under the thumbs (thumbView.ts) and shows during play, and the way out of the pause. */
const BUTTONS = "#help-hint, #map-open, #help .close, #story, #deed button, #quests button";
/** A panel that has only just opened (freshPanels.ts). */
const FRESH = "[data-fresh]";

/** As much of an element as this looks at. */
export interface Pressed {
  closest(selector: string): Pressed | null;
  click(): void;
}

/** A finger comes down on `target`. */
export function press(target: Pressed): void {
  const button = target.closest(BUTTONS);
  if (button && !button.closest(FRESH)) button.click();
}

/**
 * Whether a click is only what the browser makes of a press that has counted already. `detail` is 0
 * for one that comes from `press`, a screen reader or a key.
 */
export const isEcho = (target: Pressed, detail: number): boolean =>
  detail > 0 && target.closest(BUTTONS) !== null;

export function pressAtOnce(): void {
  // After freshPanels.ts, which has to know of the press first.
  document.addEventListener("pointerdown", (event) => {
    if (event.button === 0) press(event.target as HTMLElement);
  });
  window.addEventListener(
    "click",
    (event) => {
      if (!isEcho(event.target as HTMLElement, event.detail)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
}
