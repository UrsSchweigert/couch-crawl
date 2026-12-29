/**
 * Whether this is the app for gamers (docs/specs/solo-app.md): one player, offline, no word of
 * sessions. The app's build puts a file with `true` in the place of this one (apps/solo/swaps.ts).
 * A constant, so that each build leaves out what is not for it. The app is a phone page as well
 * (touch.ts).
 */
export const SOLO_APP = false as boolean;
