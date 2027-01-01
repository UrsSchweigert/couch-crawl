/// <reference types="node" />
/** The texts for the App Store (apps/solo/store): Apple's limits, no price, and what the app really is. */
import { existsSync, readFileSync } from "node:fs";
import { FINAL_FLOOR, QUESTS } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { FLASHES } from "../../game/src/appPrivacy";
import { LOOKS } from "../../game/src/hudState";
import { MOST_HEALERS } from "../../game/src/phoneChoice";
import { FREE_FLOORS } from "../src/instead/fullGame";
import { at } from "./built";

const read = (path: string): string => readFileSync(at(path), "utf8");
const fields = (language: string): Map<string, string> =>
  new Map(
    [...read(`store/${language}.md`).matchAll(/^## (.+)\n\n```text\n([\s\S]*?)\n```$/gm)].map(
      ([, name, text]) => [name!, text!],
    ),
  );
const TEXTS = { en: fields("en"), de: fields("de") };
const languages = ["en", "de"] as const;

/** In characters, but for the keywords, which Apple counts in bytes. */
const MOST: Readonly<Record<string, number>> = {
  Name: 30,
  Subtitle: 30,
  "Promotional text": 170,
  Description: 4000,
  Keywords: 100,
  "Purchase, display name": 30,
  "Purchase, description": 45,
};
/** In the texts before they are in the game: #168 brings them. Then this list goes. */
const COMING = ["Battlemage", "Rogue"];
const AMOUNT = /\d\s*(?:EUR|Euro|USD|€|\$)|(?:EUR|USD|€|\$)\s*\d/;

describe.each(languages)("the store texts in %s", (language) => {
  const texts = TEXTS[language];
  const description = texts.get("Description")!;

  it("have every field, none too long", () => {
    expect([...texts.keys()]).toEqual([...TEXTS.en.keys()]);
    for (const [name, most] of Object.entries(MOST)) {
      const text = texts.get(name)!;
      expect(text, name).toBeTruthy();
      expect(name === "Keywords" ? Buffer.byteLength(text) : [...text].length, name).toBeLessThan(
        most + 1,
      );
    }
  });

  it("name no price, and nothing of the team product", () => {
    const all = [...texts.values()].join("\n");
    expect(all).not.toMatch(AMOUNT);
    expect(all).not.toMatch(/\b(team|session|colleagues|Kollegen|book(ing)?|buchen)\b/i);
  });

  it("have keywords that Apple takes: no spaces, none short, none of the name, none twice", () => {
    const words = texts.get("Keywords")!.toLowerCase().split(",");
    expect(new Set(words).size).toBe(words.length);
    for (const word of words) {
      expect(word).toMatch(/^\S{3,}$/);
      expect(texts.get("Name")!.toLowerCase().split(/\W+/)).not.toContain(word);
    }
  });

  it("say what is free and what the game has, as it is in the program", () => {
    expect(FREE_FLOORS).toBe(2);
    expect(FINAL_FLOOR).toBe(10);
    expect(QUESTS).toHaveLength(6);
    expect(MOST_HEALERS).toBe(4);
    const facts =
      language === "en"
        ? ["Floors 1 and 2 are free", "floors 3 to 10", "Ten floors", "Six quests", "four healers"]
        : ["Ebenen 1 und 2 sind kostenlos", "Ebenen 3 bis 10", "Zehn Ebenen", "Sechs Quests"];
    for (const fact of facts) expect(description).toContain(fact);
  });

  it("list the classes of the game, and no others but those that are coming", () => {
    const names = Object.values(LOOKS).map(({ name }) => name);
    const [, list = ""] =
      /^(?:WHO GOES DOWN|WER GEHT HINUNTER\?)\n((?:- .+\n)+)/m.exec(description) ?? [];
    const listed = [...list.matchAll(/^- (.+?): /gm)].map(([, name]) => name!);
    expect(listed.filter((name) => names.includes(name) || !COMING.includes(name))).toEqual(names);
  });

  it("warn of flashes, and lead to pages that are there", () => {
    expect(description).toContain(language === "en" ? FLASHES : "Das Spiel enthält Lichtblitze;");
    for (const name of ["Support URL", "Privacy policy URL"]) {
      const [, page = ""] = /^https:\/\/wickwardens\.com\/(\S+)$/.exec(texts.get(name)!) ?? [];
      expect(existsSync(at(`../site/${page}`)), page).toBe(true);
    }
  });
});

it("the purchase is called the same in the test store and in the owner's steps", () => {
  const steps = read("README.md");
  for (const language of languages)
    for (const name of ["Purchase, display name", "Purchase, description"])
      expect(steps).toContain(`"${TEXTS[language].get(name)!}"`);
  const { products } = JSON.parse(read("ios/App/App/FullGame.storekit")) as {
    products: { localizations: { displayName: string; description: string }[] }[];
  };
  expect(products[0]!.localizations[0]).toMatchObject({
    displayName: TEXTS.en.get("Purchase, display name"),
    description: TEXTS.en.get("Purchase, description"),
  });
});
