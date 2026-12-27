import { afterEach, describe, expect, it } from "vitest";
import { NO_QUESTS } from "@couch-crawl/protocol";
import { EnemyState, EnemyType, PRISONERS, VILLAGERS, generateFloor } from "@couch-crawl/sim";
import { QUESTS_DE } from "../src/german/quests";
import { SECRET_WORDS_DE } from "../src/german/secrets";
import { STORY_DE } from "../src/german/story";
import { VILLAGE_TALK_DE } from "../src/german/village";
import { say } from "../src/keymap";
import { fill, inLanguage, language, languageFor, speak, type Words } from "../src/language";
import { placeName } from "../src/placeText";
import { cageDeed, doorDeed, keyDeed, type Deed } from "../src/questDeeds";
import { trackerLines } from "../src/questText";
import { QUEST_WORDS, favours } from "../src/questWords";
import { SECRET_WORDS, countLine, missingLine, secretLine } from "../src/secretText";
import { Story, type StoryState } from "../src/story";
import { STORY, campLine } from "../src/storyText";
import { endScreen } from "../src/summary";
import { LINE_LENGTH } from "../src/villageTalk";
import { VILLAGE_TALK, talkOf } from "../src/villageText";

afterEach(() => speak("en"));

/** Every text with the way to it, such as "quests.favours.0.name". */
function texts(of: unknown, way: string): [way: string, text: string][] {
  if (typeof of === "string") return [[way, of]];
  return Object.entries(of as object).flatMap(([key, part]) => texts(part, `${way}.${key}`));
}
const all = (story: unknown, quests: unknown, village: unknown, secrets: unknown) => [
  ...texts(story, "story"),
  ...texts(quests, "quests"),
  ...texts(village, "village"),
  ...texts(secrets, "secrets"),
];
const ENGLISH = all(STORY, QUEST_WORDS, VILLAGE_TALK, SECRET_WORDS);
const GERMAN = all(STORY_DE, QUESTS_DE, VILLAGE_TALK_DE, SECRET_WORDS_DE);

/** Names are the same in both. */
const NAMES = ["Old Clapper", "Mother Morel", "Mrs. Tallow", "Pip"];
const braces = (text: string): string[] => (text.match(/\{[^}]*\}|[{}]/g) ?? []).sort();

/** What is wrong with a table of German texts; empty if nothing is. */
function faults(english: [string, string][], german: [string, string][]): string[] {
  const of = new Map(german);
  const missing = english.filter(([way]) => !of.get(way)?.trim()).map(([way]) => `${way}: empty`);
  const known = new Set(english.map(([way]) => way));
  const extra = german.filter(([way]) => !known.has(way)).map(([way]) => `${way}: not in English`);
  const wrong = english.flatMap(([way, text]) => {
    const translated = of.get(way) ?? "";
    // Names of bosses aside, no German sentence has one of these words.
    const left = /\b(the|and|you|your|is|of|with)\b/i.test(translated);
    return [
      ...((translated === text && !NAMES.includes(text)) || left ? [`${way}: still English`] : []),
      ...(translated && braces(text).join() !== braces(translated).join()
        ? [`${way}: braces`]
        : []),
    ];
  });
  return [...missing, ...extra, ...wrong];
}

describe("the German texts", () => {
  it("are all there, in German, with the same braces", () => {
    expect(ENGLISH.length).toBeGreaterThan(200);
    expect(faults(ENGLISH, GERMAN)).toEqual([]);
  });

  it("would not pass empty, left in English or with another brace", () => {
    const english: [string, string][] = [["a", "Press {use}"]];
    const found = (text: string): string[] => faults(english, [["a", text]]);
    expect(found("Drück {use}")).toEqual([]);
    expect(found(" ")).toContain("a: empty");
    expect(found("Press {use}")).toEqual(["a: still English"]);
    expect(found("Drück {Use}")).toEqual(["a: braces"]);
    expect(found("Drück {use")).toEqual(["a: braces"]);
    expect(faults(english, [])).toContain("a: empty");
  });

  it("do not compile with one missing", () => {
    type English = { readonly one: "One"; readonly more: readonly ["Two", "Three"] };
    const whole: Words<English> = { one: "Eins", more: ["Zwei", "Drei"] };
    // @ts-expect-error A key is missing.
    const key: Words<English> = { more: ["Zwei", "Drei"] };
    // @ts-expect-error A line is missing.
    const line: Words<English> = { one: "Eins", more: ["Zwei"] };
    expect([whole, key, line]).toHaveLength(3);
  });

  it("fit where the English ones do", () => {
    for (const { text } of Object.values(STORY_DE))
      expect(text.length, text).toBeLessThanOrEqual(200);
    for (const kind of VILLAGERS)
      for (const line of VILLAGE_TALK_DE[kind].lines)
        expect(line.length, line).toBeLessThanOrEqual(LINE_LENGTH);
    speak("de");
    // The box after a step: a little more than the 330 letters of the English ones.
    const box = ({ title, text, next }: Deed): void =>
      expect(title.length + text.length + next.length, title).toBeLessThanOrEqual(360);
    for (const { steps } of favours())
      for (const { title, text, note, near, alone = near } of steps) {
        box({ title, text, next: "Als Nächstes: die eingeschneite Lampe, auf dieser Ebene." });
        expect(note.length, note).toBeLessThanOrEqual(120);
        for (const line of [near, alone]) expect(line.length, line).toBeLessThanOrEqual(110);
      }
    QUESTS_DE.freed.forEach((_, node) => {
      for (const [free, keys] of [
        [10, 0],
        [47, 2],
        [PRISONERS, 0],
      ] as const)
        box(cageDeed(node, 8, free, keys));
    });
    QUESTS_DE.behind.forEach((_, node) => box(doorDeed(node, 1, 8)));
    for (const mark of QUESTS_DE.marks)
      for (const alone of [true, false]) box(keyDeed(mark, 8, alone));
    for (const [way, text] of texts(QUESTS_DE.news, "news"))
      expect(text.length, way).toBeLessThanOrEqual(120);
  });
});

describe("the lines under the goal", () => {
  it("stay short in German: in a small window the party stands right below them", () => {
    const room = generateFloor(41, 1);
    const own = { slot: 0, ...room.spawn };
    const LYING = Array.from({ length: 12 }, () => -1);
    const lines = (level: number, beaten: number, lamps: number): string[] => {
      const done: [number, number, number, number, number, number] = [0, 0, 1, 1, 1, lamps];
      const quest = { ...NO_QUESTS, active: 63, done, keyHolder: LYING };
      const at = { ...room, level };
      const sight = { room: at, quest, own, able: [0], places: [], beaten };
      return [...trackerLines(sight).map(({ text }) => text), countLine(0, level, beaten)];
    };
    for (const [level, beaten, lamps] of [
      [1, 0, 0],
      [4, 1, 1],
      [7, 2, 3],
    ] as const) {
      speak("en");
      const english = lines(level, beaten, lamps);
      speak("de");
      const german = lines(level, beaten, lamps);
      expect(german).toHaveLength(5);
      german.forEach((line, i) =>
        expect(line.length, line).toBeLessThanOrEqual(Math.max(english[i]!.length, 42)),
      );
    }
  });
});

describe("the language of a player", () => {
  it("follows the browser: German for every kind of German, else English", () => {
    const given = ["de", "de-DE", "de-AT", "DE-ch", "en-US", "fr", "den", "", undefined];
    expect(given.map(languageFor)).toEqual([
      ...["de", "de", "de", "de"],
      ...["en", "en", "en", "en", "en"],
    ]);
    expect(language()).toBe("en");
  });

  it("takes effect on the next text, both ways", () => {
    const word = inLanguage({ yes: "Yes" }, { yes: "Ja" });
    speak("de");
    expect(word().yes).toBe("Ja");
    speak("en");
    expect(word().yes).toBe("Yes");
  });

  it("leaves the braces of the keys to the key map", () => {
    expect(fill("{n} von {needed}: {use}", { n: 2, needed: 3 })).toBe("2 von 3: {use}");
    expect(say(fill("Drück {use}", {}))).toBe("Drück E");
  });

  it("is that of the story, also of a caption that is being read", () => {
    const state: StoryState = {
      ...{ run: 7, level: 0, lobby: false, practising: true, covered: false },
      ...{ enemies: [], exitOpen: false, favoured: false, news: false, attacked: () => false },
    };
    const story = new Story();
    expect(story.frame(state, 16)).toBe(STORY.yard1);
    speak("de");
    expect(story.frame(state, 16)).toBe(STORY_DE.yard1);
    expect(campLine(2)).toBe(STORY_DE.camp2.text);
    const fight = new Story();
    const king = (at: number): StoryState => ({
      ...{ ...state, level: 10 },
      enemies: [{ type: EnemyType.King, state: at }],
    });
    fight.frame(king(EnemyState.Asleep), 16);
    fight.close();
    // The name without its English article.
    expect(fight.frame(king(EnemyState.Walk), 16)?.speaker).toBe("Lantern King");
    const run = {
      ...{ won: true, floor: 10, bosses: 4, seconds: 60, beaten: 1, revives: 0 },
      ...{ awards: [], quests: [], reward: "" },
    };
    expect(endScreen(run).story).toBe(STORY_DE.won.text);
    // The rest of the end screen is English for everybody.
    expect(endScreen(run).title).toBe("You did it: the dungeon is yours");
  });

  it("is that of the quests, the villagers and the secrets, but not of places", () => {
    speak("de");
    const room = generateFloor(41, 1);
    const quest = { ...NO_QUESTS, active: 3, keyHolder: Array.from({ length: 12 }, () => -1) };
    const own = { slot: 0, ...room.spawn };
    const lines = trackerLines({ room, quest, own, able: [0], places: [], beaten: 0 });
    expect(lines.map(({ text }) => text)).toEqual([
      "Befreit die Fünfzig: 0/50 · Schlüssel: 0",
      "Versiegelte Türen: 0/3 · du hast: nichts",
    ]);
    expect(talkOf("mayor").name).toBe("Der Bürgermeister");
    expect(secretLine("wall", [own], own)?.text).toBe(SECRET_WORDS_DE.kinds.wall);
    expect(countLine(0, 7, 2)).toBe("Geheimnisse: 0 von 9 · Hoarfrost Hog x2.5 · King x5.5");
    expect(missingLine(0b111_111_110)).toBe(
      "1 von 9 Geheimnissen fehlt noch: Der Lantern King ist 1,5-mal so stark",
    );
    expect(placeName(1)).toBe("The Crypt, floor 1");
  });
});
