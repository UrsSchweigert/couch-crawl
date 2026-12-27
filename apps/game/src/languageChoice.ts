/** Which language this browser's player reads: remembered here, first taken from the browser. */
import { LANGUAGES, isLanguage, language, languageFor, speak, type Language } from "./language";
import { browser, read, write } from "./profile";

const LANGUAGE_STORE = "cc.language";
/** Where such words stand in the page, for screen readers; the end screen says it itself. */
const PLACES = [
  ...[
    "#story > *",
    "#news",
    "#quests",
    "#secrets",
    "#deed > :not(button)",
    "#boon",
    "#bought",
    "#purse",
  ],
  "#camp :is(h1, h2, .story, .gift, .cards, .note, .greeting, .wares, .receipt, .whom > :not(button))",
].join();

function use(next: Language): void {
  speak(next);
  for (const element of document.querySelectorAll<HTMLElement>(PLACES)) element.lang = next;
}

export function chooseLanguage(next: Language): void {
  write(browser, LANGUAGE_STORE, next);
  use(next);
}

/** From the help: to the other one. */
export const switchLanguage = (): void => chooseLanguage(language() === "en" ? "de" : "en");

/** On the join screen. Only a choice is remembered; else a browser set anew would not count. */
export function mountLanguageChoice(select: HTMLSelectElement): void {
  select.replaceChildren(
    ...Object.entries(LANGUAGES).map(([value, name]) => {
      const option = new Option(name, value);
      option.lang = value;
      return option;
    }),
  );
  select.value = language();
  select.onchange = () => {
    if (isLanguage(select.value)) chooseLanguage(select.value);
  };
}

const stored = read(browser, LANGUAGE_STORE);
use(isLanguage(stored) ? stored : languageFor(navigator.language));
