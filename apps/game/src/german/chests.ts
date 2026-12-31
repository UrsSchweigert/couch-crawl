/** What is written on a chest in German; the English words are in ../chestText.ts. */
import type { CHEST_WORDS } from "../chestText";
import type { Words } from "../language";

export const CHEST_WORDS_DE: Words<typeof CHEST_WORDS> = {
  own: "Für dich",
  other: "Für {name}",
};
