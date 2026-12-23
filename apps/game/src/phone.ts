/** Tells a phone from a computer. No DOM, so it is tested in Node. */
export interface Device {
  userAgent: string;
  /** The browser's own word, where it gives one (`navigator.userAgentData.mobile`). */
  mobile: boolean | undefined;
  /** Any mouse, trackpad or pen. */
  finePointer: boolean;
  /** Any touch screen. */
  coarsePointer: boolean;
  /** The shorter side of the whole screen, not of the window, in CSS pixels. */
  shortSide: number;
}

/** Phones are below this, also the large ones; the smallest tablets and laptops are above. */
const PHONE_SHORT_SIDE = 520;

/**
 * True only for phones. A small window, a touch screen on a laptop or a tablet is not enough: whoever
 * may have a keyboard gets the game.
 */
export function isPhone(device: Device): boolean {
  if (device.mobile || /iPhone|iPod|Android.+Mobile/.test(device.userAgent)) return true;
  // A phone that asks for desktop pages gives a computer's name, but it has no mouse.
  return device.coarsePointer && !device.finePointer && device.shortSide < PHONE_SHORT_SIDE;
}

/**
 * Where a team lead finds the controls: signed in, at the booking of the link they came with. Never
 * the page for sessions made on the spot, which asks for the owner's key. `admin`: where the admin
 * pages are.
 */
export const controlsPage = (admin: string, code: string | undefined): string =>
  `${admin}account.html${code ? `?code=${encodeURIComponent(code)}` : ""}`;

/** A mail with the link in it, to be sent to oneself. */
export const mailWith = (link: string): string =>
  `mailto:?subject=${encodeURIComponent("Couch Crawl: open this on my computer")}&body=${encodeURIComponent(link)}`;
