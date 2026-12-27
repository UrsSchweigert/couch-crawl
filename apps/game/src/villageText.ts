/**
 * What the people of the village say (docs/specs/village.md); in German: german/village.ts. Plain
 * English for people who do not play games: a line or two at a time, and only what is true of the
 * game. In braces the keys, put in by keymap.ts.
 */
import type { Villager } from "@couch-crawl/sim";
import { TALK_HINTS_DE, VILLAGE_TALK_DE } from "./german/village";
import { inLanguage } from "./language";

export interface Talker {
  name: string;
  lines: readonly string[];
}

export const VILLAGE_TALK = {
  mayor: {
    name: "The Mayor",
    lines: [
      "Volunteers! Wonderful. The Lantern King took every light in town and went down those stairs with them. Please go and get them back.",
      "Below are three places: the Crypt, the Mossworks and the Icehouse. Three floors each. Then comes the last hall, and the King.",
      "Take the stairs together. More than half of you click them or press {use}, and everybody stands close by. Then you all go down.",
    ],
  },
  tallow: {
    name: "Mrs. Tallow",
    lines: [
      "Thirty years I sold wicks in this square. Now there is not one lamp left to put them in, dears.",
      "My barrow comes down after you. Between floors you get a rest, and I sell useful things.",
      "I take gold. Break the barrels and crates down there: people hide it in the silliest places.",
    ],
  },
  innkeeper: {
    name: "Bram, the innkeeper",
    lines: [
      "Our supper bell hangs in the cellar now and gives orders. Old Clapper, he calls himself. You will hear him on floor 3.",
      "A boss sleeps on floors 3, 6 and 9. It wakes when most of you are in the room. So wait for each other, then walk in together.",
      "Is a friend lying on the ground? Stand next to them for a few seconds and they get up again.",
    ],
  },
  gardener: {
    name: "Hedda, the gardener",
    lines: [
      "Mother Morel grew the best cabbages in town. Now she cooks for the King, down in the Mossworks. She will want you to eat.",
      "Every floor hides one secret: a hollow wall, stones with dots, cold lamps, barrels with violet slime on them. Look around.",
      "Each secret you find makes the bosses weaker. You can skip them, but then the bosses take longer.",
    ],
  },
  icecutter: {
    name: "Old Anselm, the ice cutter",
    lines: [
      "The Hoarfrost Hog pulled my sledge. At the winter fair he came second, every single year. Behind a goose.",
      "He is on floor 9, still training. When he runs at you, step to the side.",
      "If you see a glowing shrine, walk up and press {use}. It helps you for a while.",
    ],
  },
  child: {
    name: "Pip",
    lines: [
      "The Lantern King lit our lamps every evening for thirty years. I do not think anybody ever said thank you.",
      "I waved to him once. He waved back! Then he fell off his ladder.",
      "If you find him, say hello from Pip.",
    ],
  },
} as const satisfies Readonly<Record<Villager, Talker>>;

const talk = inLanguage(VILLAGE_TALK, VILLAGE_TALK_DE);
/** In the language of the player. */
export const talkOf = (who: Villager): Talker => talk()[who];

/** Under a name, and under what somebody says. */
export const TALK_HINTS = {
  talk: "Press {use} or click to talk",
  more: "({nth} of {of}. {use} or click: more)",
  again: "({nth} of {of}. {use} or click: again)",
} as const;
export const talkHints = inLanguage(TALK_HINTS, TALK_HINTS_DE);
