/** What the people of the village say in German; the English words are in ../villageText.ts. */
import type { Words } from "../language";
import type { TALK_HINTS, VILLAGE_TALK } from "../villageText";

export const VILLAGE_TALK_DE: Words<typeof VILLAGE_TALK> = {
  mayor: {
    name: "Der Bürgermeister",
    lines: [
      "Freiwillige! Wunderbar. Der Lantern King ist mit allen Lichtern der Stadt die Treppe da hinuntergegangen. Bitte holt sie zurück.",
      "Unten kommen drei Orte: Crypt, Mossworks und Icehouse. Je drei Ebenen. Dann der letzte Saal, und dort sitzt der König.",
      "Nehmt die Treppe gemeinsam: Mehr als die Hälfte klickt sie an oder drückt {use}, und alle stehen dicht dabei. Dann geht ihr zusammen hinunter.",
    ],
  },
  tallow: {
    name: "Mrs. Tallow",
    lines: [
      "Dreißig Jahre habe ich auf diesem Platz Dochte verkauft. Und jetzt gibt es keine einzige Lampe mehr dafür, ihr Lieben.",
      "Ich komme euch mit meinem Karren nach. Zwischen den Ebenen macht ihr Rast, und ich verkaufe euch nützliche Dinge.",
      "Ich nehme Gold. Schlagt unten die Fässer und Kisten auf: Die Leute verstecken es an den albernsten Stellen.",
    ],
  },
  innkeeper: {
    name: "Bram, der Wirt",
    lines: [
      "Unsere Essensglocke hängt jetzt im Keller und gibt Befehle. Old Clapper nennt er sich. Auf Ebene 3 hört ihr ihn schon.",
      "Auf den Ebenen 3, 6 und 9 schläft ein Boss. Er wacht auf, wenn die meisten von euch im Raum sind. Also wartet und geht zusammen hinein.",
      "Liegt jemand von euch am Boden? Stell dich ein paar Sekunden daneben, dann geht es wieder.",
    ],
  },
  gardener: {
    name: "Hedda, die Gärtnerin",
    lines: [
      "Mother Morel hatte den besten Kohl der Stadt. Jetzt kocht sie unten in den Mossworks für den König. Sie wird wollen, dass ihr esst.",
      "Jede Ebene hat ein Geheimnis: eine hohle Wand, Steine mit Punkten, kalte Lampen, Fässer mit violettem Schleim. Schaut euch um.",
      "Jedes Geheimnis, das ihr findet, macht die Bosse schwächer. Ihr könnt sie auslassen, aber dann dauern die Bosse länger.",
    ],
  },
  icecutter: {
    name: "Der alte Anselm, Eisschneider",
    lines: [
      "Der Hoarfrost Hog hat meinen Schlitten gezogen. Beim Winterfest wurde er Zweiter, Jahr für Jahr. Hinter einer Gans.",
      "Er ist auf Ebene 9 und trainiert noch immer. Wenn er auf dich zurennt, geh einen Schritt zur Seite.",
      "Siehst du einen leuchtenden Schrein, dann geh hin und drück {use}. Er hilft dir eine Weile.",
    ],
  },
  child: {
    name: "Pip",
    lines: [
      "Der Lantern King hat dreißig Jahre lang jeden Abend unsere Lampen angezündet. Ich glaube, es hat nie jemand Danke gesagt.",
      "Ich habe ihm mal gewinkt. Er hat zurückgewinkt! Dann ist er von der Leiter gefallen.",
      "Wenn ihr ihn findet, sagt ihm einen Gruß von Pip.",
    ],
  },
};

export const TALK_HINTS_DE: Words<typeof TALK_HINTS> = {
  talk: "Zum Reden {use} drücken oder klicken",
  more: "({nth} von {of}. {use} oder Klick: weiter)",
  again: "({nth} von {of}. {use} oder Klick: noch einmal)",
};
