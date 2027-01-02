import { SOLO_APP } from "./soloApp";

/**
 * Whether this is the phone page (playphone.html, docs/specs/phone.md): solo, played with the
 * fingers, on a small screen with little graphics memory. Everything that is different there asks
 * this, so that the game on a computer stays as it is. False in Node.
 */
export const TOUCH =
  typeof document !== "undefined" && !!document.documentElement?.classList?.contains("playphone");

/** The buttons that count from when a finger comes down (thumbView.ts). */
export const CONTROLS = "#thumbs button, #faces button, #bar .slots button";

/**
 * What texts say of keys and clicks, for fingers. The first that fits counts, so the longer ones
 * come first; the test goes through every such text of the game.
 */
const FOR_FINGERS: readonly (readonly [RegExp, string])[] = [
  [/click them or press \{use\}/g, "tap them"],
  [/click or press \{use\}/g, "tap them"],
  [/[Pp]ress \{use\} or click to talk/g, "Tap to talk"],
  [/Press \{use\} or click/g, "Tap it"],
  [/\{use\} or click: /g, "tap: "],
  [/walk up and press \{use\}/g, "tap it"],
  [/^Press \{skill\d\}: /g, "Tap the glowing window: "],
  [/Press \{potion\} to/g, "Tap the flask to"],
  [/, then click the stairs/g, ", then tap the stairs"],
  [/klickt sie an oder drückt \{use\}/g, "tippt sie an"],
  [/klick oder drück \{use\}/g, "tipp sie an"],
  [/Zum Reden \{use\} drücken oder klicken/g, "Zum Reden antippen"],
  [/Drück \{use\} oder klick/g, "Tipp ihn an"],
  [/\{use\} oder Klick: /g, "tippen: "],
  [/geh hin und drück \{use\}/g, "tipp ihn an"],
  // "Close ({close})", "Drink ({potion})".
  [/ \(\{\w+\}\)/g, ""],
];

/** What is right of the map on a phone, in CSS pixels: the notch and the button for the pause. */
export function mapSpace(): number {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;visibility:hidden;width:var(--map-from)";
  document.body.append(probe);
  const { width } = probe.getBoundingClientRect();
  probe.remove();
  return width;
}

/** Also a window of the app that is too small to play in (iPadOS); solo.css shows the note for the same. */
const NO_ROOM = `(orientation: portrait)${SOLO_APP ? ", (max-width: 559px), (max-height: 319px)" : ""}`;
/** The phone is held upright, and only the note to turn it can be seen. */
export const upright = (): boolean => TOUCH && window.matchMedia(NO_ROOM).matches;

export const forFingers = (text: string): string =>
  FOR_FINGERS.reduce((words, [from, to]) => words.replace(from, to), text);
