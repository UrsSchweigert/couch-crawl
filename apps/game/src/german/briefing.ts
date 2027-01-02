/** The two pages after the story in German; the English words are in ../briefingText.ts. */
import type { BRIEFING } from "../briefingText";
import type { Words } from "../language";

export const BRIEFING_DE: Words<typeof BRIEFING> = {
  screen: {
    title: "Dein Bildschirm",
    picture: "Das Spiel in der Mitte, darüber dein Team, rechts die Knöpfe und der Chat",
    list: "Liste oben",
    map: "Karte",
    parts: {
      party: "Dein Team: wie es allen geht und wer gerade ruft.",
      map: "Die farbigen Punkte sind dein Team.",
      chat: "Schreib den anderen. Mit Esc bist du wieder im Spiel.",
      mic: "Sprich mit den anderen. Drück noch einmal, und du bist stumm.",
      here: "Alle sehen auf ihrer Karte, wo du bist. Noch einmal drücken beendet es.",
      rescue:
        "Ruft die Clerics, oder alle, wenn es keinen Cleric gibt. Noch einmal drücken beendet es.",
      help: "Die ganze Steuerung, und noch einmal diese zwei Seiten.",
    },
  },
  classes: {
    title: "Allein schafft das niemand",
    roles: [
      {
        as: "der Tank",
        does: "Geht zuerst hinein und brüllt, damit die Gegner auf dich losgehen und nicht auf deine Freunde.",
      },
      {
        as: "der Heiler",
        does: "Bleibt hinter dem Warrior und hält alle auf den Beinen.",
      },
      {
        as: "aus der Ferne",
        does: "Schießt von hinten, bremst Gegner mit einem Netz und kann ungesehen vorausgehen.",
      },
      {
        as: "gegen Gruppen",
        does: "Trifft ganze Gruppen und markiert einen Boss, damit alle ihm mehr schaden. Hält wenig aus: Bleib hinten.",
      },
      {
        as: "ganz nah dran",
        does: "Trifft härter, solange ein Gegner mit jemand anderem beschäftigt ist.",
      },
    ],
    below: [
      "Lasst den Warrior vorgehen, dann schlagt zu.",
      "Verletzt? Bleib beim Cleric und ruf „Rescue needed“.",
      "Jemand liegt am Boden? Bleib daneben stehen, bis er wieder aufsteht. Zu zweit geht es schneller.",
    ],
  },
  skip: "Überspringen",
  back: "Zurück",
  on: "Weiter",
};
