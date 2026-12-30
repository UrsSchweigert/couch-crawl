/**
 * A short knock under the finger, where the device can and its owner wants it. An iPhone has none for
 * pages; the app for gamers has another file for this (apps/solo/src/instead/knock.ts).
 */
import { touchSettings } from "./touchSettings";

export function knock(): void {
  if (touchSettings.usual("vibration")) navigator.vibrate?.(8);
}
