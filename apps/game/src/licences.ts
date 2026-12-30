/**
 * What the app for gamers ships of others, for its screen "Licences". The app has another file for
 * this (apps/solo/src/instead/licences.ts); the pages in a browser have no such screen.
 */
export interface Licence {
  name: string;
  about: string;
  /** Where the whole text is, among the app's own files. */
  file?: string;
}
export const licences: readonly Licence[] = [];
