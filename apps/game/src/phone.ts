/** Tells phones and tablets from computers. No DOM, so it is tested in Node. */
export interface Device {
  userAgent: string;
  /** The browser's own word, where it gives one (`navigator.userAgentData.mobile`). */
  mobile: boolean | undefined;
  /** How many fingers the screen takes at once; 0 without a touch screen. */
  touchPoints: number;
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
 * may have a keyboard can get to the game.
 */
export function isPhone(device: Device): boolean {
  if (device.mobile || /iPhone|iPod|Android.+Mobile/.test(device.userAgent)) return true;
  // A phone that asks for desktop pages gives a computer's name, but it has no mouse.
  return device.coarsePointer && !device.finePointer && device.shortSide < PHONE_SHORT_SIDE;
}

/**
 * iPads and Android tablets, with or without a keyboard attached: they are told first that the game
 * needs a computer, and may go on. A Windows computer without its keyboard is none. An Android tablet
 * that asks for desktop pages cannot be told from a Linux laptop, and gets the game at once.
 */
export function isTablet(device: Device): boolean {
  if (isPhone(device)) return false;
  const { userAgent, touchPoints } = device;
  // An iPad calls itself a Mac, and no Mac has a touch screen.
  return /iPad|Android/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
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
  `mailto:?subject=${encodeURIComponent("Wickwardens: open this on my computer")}&body=${encodeURIComponent(link)}`;
