/** The story from the beginning in German; the English words are in ../prologueText.ts. */
import type { Words } from "../language";
import type { PROLOGUE } from "../prologueText";

export const PROLOGUE_DE: Words<typeof PROLOGUE> = {
  title: "Die Stadt ohne Licht",
  lines: [
    "Es war einmal eine Stadt, in der es nie dunkel wurde. Dreißig Jahre lang zündete ein Mann dort jeden Abend alle Lampen an.",
    "Eines Nachts gingen sie alle aus. Er hatte die Lichter die Kellertreppe hinuntergetragen und sich daraus eine Krone gemacht. Jetzt ist er der Lantern King.",
    "Unter der Stadt liegt, was sie einmal gebraucht und dann vergessen hat: ein Keller, ein Gemüsegarten, ein Eishaus. Wer dort zurückblieb, arbeitet jetzt für ihn. Böse ist davon niemand. Er hat nur als Erster gefragt.",
    "Der Bürgermeister sucht Freiwillige: euch. Geht zusammen hinunter, vorbei an einer Glocke, einer Köchin und einem Eber. Zehn Ebenen tiefer wartet der König.",
    "Bringt die Lichter nach Hause.",
  ],
  skip: "Überspringen",
  done: "Weiter",
};
