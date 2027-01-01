/** The sign at the stairs to the last hall in German; the English words are in ../stairs.ts. */
import type { Words } from "../language";
import type { LAST_STAIRS } from "../stairs";

export const STAIRS_DE: Words<typeof LAST_STAIRS> = {
  beat: "Treppe nach unten: geschlossen, bis {boss} besiegt ist",
  shut: "Treppe nach unten: Sie öffnet sich, wenn das Spiel beginnt",
  leaving: "Es geht nach unten, sobald alle dicht beieinander sind ({near} von {party})",
  down: "Hinunter in die letzte Halle: klick oder drück {use}. Alle gehen mit, und es gibt kein Zurück",
  casting:
    "Hinunter in die Casting Hall: klick oder drück {use}. Alle gehen mit, und es gibt kein Zurück",
};
