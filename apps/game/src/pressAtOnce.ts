/**
 * Buttons that must work while a thumb holds the stick, on the phone page only: a browser makes a
 * click of the first finger alone, so these take the press itself and not the click after it.
 */
/** What is not under the thumbs (thumbView.ts) and shows during play, and the way out of the pause. */
const BUTTONS =
  "#help-hint, #map-open, #help .close, #story, #deed button, #practice button, #quests button";
/** The quests stand in the pause as well, in a part that scrolls: there a press may begin a swipe. */
const SCROLLS = "#help #quests button";
/** A panel that has only just opened (freshPanels.ts). */
const FRESH = "[data-fresh]";

/** As much of an element as this looks at. */
export interface Pressed {
  closest(selector: string): Pressed | null;
  click(): void;
}

const atOnce = (target: Pressed): Pressed | null =>
  target.closest(SCROLLS) ? null : target.closest(BUTTONS);

/** A finger comes down on `target`. */
export function press(target: Pressed): void {
  const button = atOnce(target);
  if (button && !button.closest(FRESH)) button.click();
}

/**
 * Whether a click is only what the browser makes of a press that has counted already. `detail` is 0
 * for one that comes from `press`, a screen reader or a key.
 */
export const isEcho = (target: Pressed, detail: number): boolean =>
  detail > 0 && atOnce(target) !== null;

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
