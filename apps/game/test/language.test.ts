import { afterEach, describe, expect, it } from "vitest";
import {
  HeroClass,
  NO_QUESTS,
  type HeroClassValue,
  type OfferRow,
  type ShopState,
} from "@couch-crawl/protocol";
import {
  Boon,
  EnemyState,
  EnemyType,
  GEAR_PERCENT,
  PRISONERS,
  SHRINE_TICKS,
  Shrine,
  TICK_RATE,
  VILLAGERS,
  Ware,
  generateFloor,
} from "@couch-crawl/sim";
import { noBoons } from "../../../packages/sim/src/boons";
import { KNACK_ARROWS } from "../../../packages/sim/src/shrines";
import {
  SOUP_PERCENT,
  armour,
  boltDamage,
  circleSize,
  heroSpeed,
  helpingSpeed,
  keenEvery,
  maxHealth,
  mendHeal,
  might,
  netSize,
  revivedHealth,
  swingReach,
  tauntTicks,
  volleyArrows,
  type Build,
} from "../../../packages/sim/src/strength";
import { CAMP_DE } from "../src/german/boons";
import { BRIEFING_DE } from "../src/german/briefing";
import { KEEPER_DE } from "../src/german/keeper";
import { PROLOGUE_DE } from "../src/german/prologue";
import { QUESTS_DE } from "../src/german/quests";
import { SECRET_WORDS_DE } from "../src/german/secrets";
import { GEAR_DE, SHOP_DE } from "../src/german/shop";
import { SHRINES_DE } from "../src/german/shrines";
import { STAIRS_DE } from "../src/german/stairs";
import { STORY_DE } from "../src/german/story";
import { TALK_HINTS_DE, VILLAGE_TALK_DE } from "../src/german/village";
import { WELCOME_DE } from "../src/german/welcome";
import { CAMP_WORDS, boonList, boonText } from "../src/boonCards";
import { GEAR_WORDS, gearCard } from "../src/gearText";
import { KEEPER_WORDS } from "../src/keeperText";
import { say } from "../src/keymap";
import { fill, inLanguage, language, languageFor, speak, type Words } from "../src/language";
import { placeName } from "../src/placeText";
import { bossPanel } from "../src/bossText";
import { DeedBox, cageDeed, doorDeed, keyDeed, type Deed } from "../src/questDeeds";
import { NewsQueue, QuestNews, trackerLines } from "../src/questText";
import { QUEST_WORDS, favours } from "../src/questWords";
import { SECRET_WORDS, SecretNews, countLine, missingLine, secretLine } from "../src/secretText";
import { SHOP_WORDS, polishChoices, receipt, wareCards } from "../src/shopText";
import { SHRINE_WORDS, boonLine, nearLine } from "../src/shrineText";
import { LAST_STAIRS, lastStairsSign, stairsSign } from "../src/stairs";
import { Story, type StoryState } from "../src/story";
import { STORY, campLine } from "../src/storyText";
import { endScreen } from "../src/summary";
import { LINE_LENGTH } from "../src/villageTalk";
import { TALK_HINTS, VILLAGE_TALK, talkOf } from "../src/villageText";
import { BRIEFING } from "../src/briefingText";
import { PROLOGUE } from "../src/prologueText";
import { WELCOME } from "../src/welcomeText";

afterEach(() => speak("en"));

/** Every text with the way to it, such as "quests.favours.0.name". */
function texts(of: unknown, way: string): [way: string, text: string][] {
  if (typeof of === "string") return [[way, of]];
  return Object.entries(of as object).flatMap(([key, part]) => texts(part, `${way}.${key}`));
}
const all = (tables: Readonly<Record<string, unknown>>): [string, string][] =>
  Object.entries(tables).flatMap(([name, table]) => texts(table, name));
const ENGLISH = all({
  ...{ story: STORY, quests: QUEST_WORDS, village: VILLAGE_TALK, hints: TALK_HINTS },
  ...{
    secrets: SECRET_WORDS,
    keeper: KEEPER_WORDS,
    camp: CAMP_WORDS,
    shop: SHOP_WORDS,
    gear: GEAR_WORDS,
  },
  ...{ shrines: SHRINE_WORDS, stairs: LAST_STAIRS, welcome: WELCOME, prologue: PROLOGUE },
  briefing: BRIEFING,
});
const GERMAN = all({
  ...{ story: STORY_DE, quests: QUESTS_DE, village: VILLAGE_TALK_DE, hints: TALK_HINTS_DE },
  ...{ secrets: SECRET_WORDS_DE, keeper: KEEPER_DE, camp: CAMP_DE, shop: SHOP_DE, gear: GEAR_DE },
  ...{ shrines: SHRINES_DE, stairs: STAIRS_DE, welcome: WELCOME_DE, prologue: PROLOGUE_DE },
  briefing: BRIEFING_DE,
});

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
    const left = /\b(the|and|you|your|is|of|with)\b/i.test(translated.replace(/\{\w+\}/g, ""));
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

describe("what waits or is being read", () => {
  it("follows the player to the other language", () => {
    const room = generateFloor(41, 1);
    const own = { slot: 0, ...room.spawn };
    const LYING = Array.from({ length: 12 }, () => -1);
    const quest = { ...NO_QUESTS, active: 3, keyHolder: LYING };
    const sight = { room, quest, own, able: [0], places: [], beaten: 0 };
    const news = new QuestNews();
    const queue = new NewsQueue();
    for (const line of news.update(sight)) queue.add(line);
    expect(queue.now(16)).toBe(QUEST_WORDS.starts[0]);
    speak("de");
    // The one that shows, and the one behind it.
    expect(queue.now(16)).toBe(QUESTS_DE.starts[0]);
    speak("en");
    expect(queue.now(60_000)).toBe(QUEST_WORDS.starts[1]);

    const [found] = news.update({
      ...sight,
      quest: { ...quest, keyHolder: [0, ...LYING.slice(1)] },
    });
    const box = new DeedBox();
    const scene = { covered: false, busy: false, level: 1, beaten: 0 };
    box.add(found!.kind, found!.deed!, scene);
    expect(box.frame(scene, 16)?.title).toMatch(/^You have/);
    speak("de");
    expect(box.frame(scene, 16)?.title).toMatch(/^Du hast den Schlüssel/);

    const secrets = new SecretNews();
    expect(secrets.line(1, 0, 0, true, 0, false)).toBe(SECRET_WORDS_DE.arrival);
    speak("en");
    expect(secrets.line(1, 0, 0, true, 16, false)).toBe(SECRET_WORDS.arrival);
  });
});

describe("the panel of a boss", () => {
  it("is English but for its line about the secrets", () => {
    speak("de");
    const panel = (state: number, type: number = EnemyType.Clapper) =>
      bossPanel([{ type, health: 1, state }], undefined, 0, 0, true);
    expect(panel(EnemyState.Asleep)).toMatchObject({
      name: "Old Clapper x1.75",
      line: "0 von 3 Geheimnissen hier gefunden. Old Clapper ist 1,75-mal so stark. Fehlende könnt ihr noch holen.",
    });
    expect(panel(EnemyState.Asleep, EnemyType.Hog)?.line).toMatch(
      /gefunden\. Der Hoarfrost Hog ist [\d,]+-mal so stark\./,
    );
    expect(panel(EnemyState.Asleep, EnemyType.King)?.line).toBe(
      "0 von 9 Geheimnissen gefunden. Der Lantern King ist 3,25-mal so stark.",
    );
    expect(panel(EnemyState.Walk)?.line).toBe("");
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
      atKeeper: false,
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
    expect(countLine(0, 7, 2)).toBe("Geheimnisse: 0 von 9 · Hoarfrost Hog x1,75 · King x3,25");
    expect(missingLine(0b111_111_110)).toBe(
      "1 von 9 Geheimnissen fehlt noch: Der Lantern King ist 1,25-mal so stark",
    );
    expect(placeName(1)).toBe("The Crypt, floor 1");
  });
});

describe("the camp, the merchant, the gear and the shrines", () => {
  it("are in German, with their buttons", () => {
    speak("de");
    expect(boonList([0, 2, 1])).toBe("Du hast: Schneid x2, Flinke Füße");
    const view = {
      shop: {
        offers: [
          [Ware.Soup, -1, 60, -1, 0],
          [Ware.Wick, -1, 120, -1, 0],
          [Ware.Polish, 1, 30, 1, 3],
        ] as OfferRow[],
        proposals: [[Ware.Soup, 0, -1, 0b01]] as ShopState["proposals"],
        ...{ bought: [], shopped: 0, needed: 2 },
      },
      ...{ gold: 100, own: 0, party: [0, 1], nameOf: (slot: number) => ["Ann", "Bo"][slot]! },
    };
    const soft = (text: string): string => text.replaceAll("\u00ad", "");
    expect(
      wareCards(view).map((c) => [soft(c.name), c.status, c.label, c.press !== undefined]),
    ).toEqual([
      ["Karrensuppe", "Dein Vorschlag für alle: 60 Gold", "Dein Ja: 1 von 2", false],
      ["Ersatzdocht", "Es fehlen noch 20 Gold", "", false],
      ["Flicken und Polieren", "30 Gold", "Vorschlagen", true],
    ]);
    expect(wareCards({ ...view, own: 1 })[0]).toMatchObject({
      status: "Vorschlag von Ann für alle: 60 Gold",
      label: "Ja: 1 von 2",
    });
    expect(polishChoices(view).map((c) => c.text)).toEqual([
      "Alles legendär",
      "Rüstung steigt auf „selten“: 30 Gold",
    ]);
    expect(soft(receipt([[Ware.Soup, -1, 60]], view))).toBe(
      "Gekauft: Karrensuppe für alle, 60 Gold. Kasse: 100.",
    );
    expect(gearCard([0, 1, 0], [0, 3, 0])?.text).toBe(
      "Bessere Rüstung ●●● selten\n+9\u00a0% Gesundheit (bisher +3\u00a0%)",
    );
    expect(nearLine(Shrine.Knack, HeroClass.Ranger, { type: Shrine.Hare, ticks: 6000 })).toBe(
      "Schrein „Kniff“: Volley schießt 4 Pfeile mehr, 3 Minuten lang. Drück E oder klick\nErsetzt Hase (noch 1:40)",
    );
    expect(boonLine(Shrine.Ember, HeroClass.Cleric, 60)).toBe(
      "Glut: stärker zuschlagen und heilen · 0:01",
    );
  });

  it("have a sign at the last stairs that is German to the end; the others are English", () => {
    speak("de");
    const party = { near: 2, party: 4, here: 0, needed: 1 };
    expect(lastStairsSign(true, party, false, undefined, missingLine(0b111_111_110))).toMatch(
      /^Hinunter in die letzte Halle: .* drück E\. .*kein Zurück\n1 von 9 Geheimnissen/,
    );
    expect(lastStairsSign(false, party, false, "The Hoarfrost Hog")).toBe(
      "Treppe nach unten: geschlossen, bis der Hoarfrost Hog besiegt ist",
    );
    expect(lastStairsSign(false, party, false, "Old Clapper")).toContain("bis Old Clapper besiegt");
    expect(lastStairsSign(true, party, true)).toContain("2 von 4");
    expect(stairsSign("down", true, party, false)).toMatch(/^Stairs down: click them/);
  });

  it.each(["en", "de"] as const)("say the numbers of the simulation: %s", (tongue) => {
    speak(tongue);
    /** What the numbers in a text are, with what stands behind them. */
    const has = (boon: number, ...numbers: string[]): void => {
      const found = boonText(boon, 0).replaceAll("\u00a0", " ").replaceAll(" %", "%");
      expect(found.match(/\d+(?:%| s\b)?/g), found).toEqual(numbers);
    };
    const { Warrior, Cleric, Ranger } = HeroClass;
    /** How much one of a boon adds to something, for a class. */
    const adds = (boon: number, heroClass: HeroClassValue, of: (hero: Build) => number): number => {
      const boons = noBoons();
      const before = of({ heroClass, boons });
      boons[boon] = 1;
      return Math.round((of({ heroClass, boons }) - before) * 100) / 100;
    };
    const percent = (part: number, whole: number): string => `${Math.round((part / whole) * 100)}%`;
    const second = (ticks: number): string => `${ticks / TICK_RATE} s`;
    const plain = { heroClass: Warrior };

    has(Boon.Hearty, percent(adds(Boon.Hearty, Warrior, maxHealth), maxHealth(plain)));
    has(Boon.Sharp, `${adds(Boon.Sharp, Warrior, might)}%`);
    has(Boon.Fleet, percent(adds(Boon.Fleet, Warrior, heroSpeed), heroSpeed(plain)));
    has(
      Boon.HelpingHands,
      percent(adds(Boon.HelpingHands, Warrior, helpingSpeed), helpingSpeed(plain)),
      String(adds(Boon.HelpingHands, Warrior, revivedHealth)),
    );
    has(Boon.WideSwing, `${adds(Boon.WideSwing, Warrior, might)}%`);
    expect(adds(Boon.WideSwing, Warrior, swingReach)).toBeGreaterThan(0);
    has(
      Boon.IronShout,
      second(adds(Boon.IronShout, Warrior, tauntTicks)),
      `${adds(Boon.IronShout, Warrior, (hero) => armour(hero, true))}%`,
    );
    has(Boon.ThickSkin, `${adds(Boon.ThickSkin, Warrior, (hero) => armour(hero, false))}%`);
    has(Boon.WarmLight, String(adds(Boon.WarmLight, Cleric, mendHeal)));
    has(Boon.BroadCircle, second(adds(Boon.BroadCircle, Cleric, (hero) => circleSize(hero).ticks)));
    has(Boon.BrightBolt, String(adds(Boon.BrightBolt, Cleric, (hero) => boltDamage(hero, 10))));
    has(Boon.FullQuiver, String(adds(Boon.FullQuiver, Ranger, volleyArrows)));
    has(Boon.StrongNet, second(adds(Boon.StrongNet, Ranger, (hero) => netSize(hero).ticks)));
    for (const held of [0, 1, 2]) {
      const boons = noBoons();
      boons[Boon.KeenArrows] = held + 1;
      const every = keenEvery({ heroClass: Ranger, boons });
      expect(boonText(Boon.KeenArrows, held).match(/\d+/g)).toEqual([String(every)]);
    }

    const words = tongue === "de" ? SHOP_DE : SHOP_WORDS;
    expect(words.wares[Ware.Soup].text.match(/\d+/g)).toEqual([String(SOUP_PERCENT)]);
    const near = nearLine(Shrine.Knack, Ranger, { type: 0, ticks: 0 });
    expect(near.match(/\d+/g)).toEqual([
      String(KNACK_ARROWS),
      String(SHRINE_TICKS / TICK_RATE / 60),
    ]);
    GEAR_PERCENT.forEach((row, slot) =>
      row.slice(2).forEach((now, i) => {
        const [old, rarity] = [i + 1, i + 2];
        const piece = (level: number): number[] => [0, 1, 2].map((s) => (s === slot ? level : 0));
        const card = gearCard(piece(old), piece(rarity))!;
        expect(card.text.match(/\d+/g)).toEqual([String(now), String(row[old])]);
      }),
    );
  });
});
