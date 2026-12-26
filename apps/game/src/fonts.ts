/** The font of all words drawn in the game itself; theme/game.css has those of the page. */
export const FONT = '"Alegreya Sans", sans-serif';

const FONT_MS = 10_000;

/** The canvas does not wait for fonts by itself: words drawn too early keep the wrong one. */
export async function loadFonts(): Promise<void> {
  // The second text is in the file for the names of colleagues further east.
  const fonts = ["a", "ł"].map((text) => document.fonts.load(`700 16px ${FONT}`, text));
  // A font that never comes must not keep the game from starting.
  await Promise.race([Promise.allSettled(fonts), new Promise((late) => setTimeout(late, FONT_MS))]);
}
