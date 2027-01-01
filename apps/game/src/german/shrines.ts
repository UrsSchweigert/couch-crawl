/** The shrines in German; the English words are in ../shrineText.ts. */
import { HeroClass } from "@couch-crawl/protocol";
import { Shrine } from "@couch-crawl/sim";
import type { Words } from "../language";
import type { SHRINE_WORDS } from "../shrineText";

export const SHRINES_DE: Words<typeof SHRINE_WORDS> = {
  kinds: {
    [Shrine.Hare]: { name: "Hase", offer: "schneller laufen" },
    [Shrine.Lantern]: { name: "Laterne", offer: "größeres Licht, größere Karte" },
    [Shrine.Ember]: { name: "Glut", offer: "stärker zuschlagen und heilen" },
    [Shrine.Tortoise]: { name: "Schildkröte", offer: "weniger Schaden nehmen" },
    [Shrine.Knack]: { name: "Kniff", offer: "ein neuer Trick für deine Klasse" },
  },
  tricks: {
    [HeroClass.Warrior]: "dein Hieb trifft rundum",
    [HeroClass.Cleric]: "dein Heilkreis ist größer",
    [HeroClass.Ranger]: "Volley schießt 4 Pfeile mehr",
    [HeroClass.Battlemage]: "deine Mondkugel platzt doppelt so weit",
    [HeroClass.Rogue]: "deine Stiche treffen bis zu 5 Gegner",
  },
  near: "Schrein „{name}“: {offer}, 3 Minuten lang. Drück {use} oder klick",
  replaces: "Ersetzt {name} (noch {left})",
};
