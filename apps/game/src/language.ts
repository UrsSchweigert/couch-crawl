/**
 * The language of the story, the quests, the villagers and the secrets, chosen by each player for
 * themselves. Everything else in the game is English. Nothing of it goes to the server. No DOM:
 * `languageChoice.ts` has what the browser remembers.
 */
export const LANGUAGES = { en: "English", de: "Deutsch" } as const;
export type Language = keyof typeof LANGUAGES;

export const isLanguage = (value: unknown): value is Language =>
  typeof value === "string" && Object.hasOwn(LANGUAGES, value);

/** What a browser set to this language (`navigator.language`) begins with. */
export const languageFor = (browser: string | undefined): Language =>
  /^de\b/i.test(browser ?? "") ? "de" : "en";

let current: Language = "en";
export const language = (): Language => current;
export function speak(next: Language): void {
  current = next;
}

/** The same keys and the same number of lines, with any words: what a translation has to have. */
export type Words<T> = T extends string ? string : { readonly [K in keyof T]: Words<T[K]> };

/** The words in the language of this moment; asked anew for each text, as the player may switch. */
export const inLanguage =
  <const T>(en: T, de: Words<T>): (() => Words<T>) =>
  () =>
    current === "de" ? de : (en as Words<T>);

/** Puts values into the braces of a text; braces it knows nothing of stay, such as those of keys. */
export const fill = (text: string, values: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : whole,
  );

/** "2.5", in German "2,5". */
export const decimal = (value: number): string => value.toLocaleString(current);

/** The name of a boss is English everywhere, but not its article: "der Lantern King". */
export const bareName = (name: string): string =>
  current === "de" ? name.replace(/^The /, "") : name;
