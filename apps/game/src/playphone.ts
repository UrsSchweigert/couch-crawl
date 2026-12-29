/**
 * The start of the phone page (playphone.html, docs/specs/phone.md): the start screen (phoneStart.ts),
 * and the whole screen for the game where the browser gives it.
 */
import { startForFingers } from "./phoneStart";

/** The window has its new size this soon after the browser's bars are gone. */
const FULL_SCREEN_MS = 400;

/** Where the browser lets a page do it: iPhones do not, there only from the home screen. */
async function fillTheScreen(): Promise<void> {
  try {
    if (document.fullscreenElement) return;
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await (screen.orientation as { lock?: (way: string) => Promise<void> }).lock?.("landscape");
  } catch {
    // Then with the browser's bars, and whichever way the phone is held.
  }
  await new Promise((r) => setTimeout(r, FULL_SCREEN_MS));
}

startForFingers(fillTheScreen, document.querySelector<HTMLElement>("#unable")!.hidden);
