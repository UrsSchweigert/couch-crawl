/// <reference types="node" />
/** The app and its pages on the website say the same about data, in each language. */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { appPrivacy } from "../../game/src/appPrivacy";
import { LANGUAGES, speak, type Language } from "../../game/src/language";
import { at } from "./built";

const PAGES: Record<Language, string> = { en: "app-privacy.html", de: "de/app-privacy.html" };

afterEach(() => speak("en"));

describe.each(Object.keys(LANGUAGES) as Language[])("the privacy text in %s", (language) => {
  const paragraphs = [
    ...readFileSync(at(`../site/${PAGES[language]}`), "utf8").matchAll(/<p>([\s\S]*?)<\/p>/g),
  ].map(([, text]) =>
    text!
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim(),
  );

  it("is on the website word for word", () => {
    speak(language);
    const { says, controller } = appPrivacy();
    // The website's page has one more, about itself.
    const ITSELF = /^(These pages are served by|Diese Seiten werden von) Amazon Web Services/;
    expect(paragraphs.filter((text) => ITSELF.test(text))).toHaveLength(1);
    expect(paragraphs.filter((text) => !ITSELF.test(text))).toEqual([...says, controller]);
  });

  it("leads to our address, the imprint and that page", () => {
    speak(language);
    expect(appPrivacy().links.map(({ to }) => to)).toEqual([
      "mailto:info@wickwardens.com",
      "https://derschweigert.de/impressum",
      `https://wickwardens.com/${PAGES[language]}`,
    ]);
  });
});
