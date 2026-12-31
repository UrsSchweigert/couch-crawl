/** What is written on a chest from a secret or a boss; in German: german/chests.ts. */
import { CHEST_WORDS_DE } from "./german/chests";
import { fill, inLanguage } from "./language";

export const CHEST_WORDS = {
  own: "For you",
  other: "For {name}",
} as const;
const words = inLanguage(CHEST_WORDS, CHEST_WORDS_DE);

/** Whose it is, and nothing about why. */
export const chestLabel = (name: string, own: boolean): string =>
  own ? words().own : fill(words().other, { name });
