/**
 * The language of the story, the quests, the villagers, the secrets, the shrines, the gear and the
 * camp with its merchant, chosen by each player for themselves. The rest of the game is English. Nothing of it goes to the server. No DOM:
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

/** A boss in a German sentence: "der Hoarfrost Hog", but "Old Clapper". `starts` the sentence. */
export const namedBoss = (name: string, starts = false): string =>
  current === "de" ? name.replace(/^The /, starts ? "Der " : "der ") : name;

/** Its name alone, or after a German article that the text already has. */
export const bareName = (name: string): string =>
  current === "de" ? name.replace(/^The /, "") : name;
