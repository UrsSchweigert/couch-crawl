/** The floorkeeper in German, with his buttons, as at the merchant's; the English words are in ../keeperText.ts. */
import type { KEEPER_WORDS } from "../keeperText";
import type { Words } from "../language";

export const KEEPER_DE: Words<typeof KEEPER_WORDS> = {
  name: "Der Treppenwart",
  left: "Noch auf dieser Ebene: {things}.",
  things: {
    secrets: ["1 Geheimnis", "{n} Geheimnisse"],
    quests: ["1 Sache für die Quests", "{n} Sachen für die Quests"],
    shrines: ["1 Schrein", "{n} Schreine"],
    loot: ["1 Stück Beute", "{n} Stück Beute"],
  },
  nothing: "Auf dieser Ebene ist nichts mehr. Vorsicht, Stufe.",
  mapped: "Alles steht auf eurer Karte.",
  offer: "Meine Karte zeigt, wo. Sie kostet {price} Gold.",
  short: "Meine Karte zeigt, wo. Sie kostet {price} Gold, und ihr habt keins.",
  mine: "Du willst seine Karte dieser Ebene kaufen: {price} Gold",
  theirs: "{name} will die Karte des Treppenwarts kaufen: {price} Gold",
  next: {
    mapped: "Meine Karte der nächsten Ebene habt ihr.",
    offer: "Meine Karte der nächsten Ebene kostet {price} Gold.",
    short: "Meine Karte der nächsten Ebene kostet {price} Gold, und ihr habt keins.",
    mine: "Du willst seine Karte der nächsten Ebene kaufen: {price} Gold",
    theirs: "{name} will die Karte des Treppenwarts von der nächsten Ebene kaufen: {price} Gold",
    buy: "Nächste Karte kaufen",
    propose: "Nächste Karte vorschlagen",
  },
  agreed: "Dein Ja: {votes} von {needed}",
  again: "nochmal {key} drücken",
  buttons: {
    buy: "Karte kaufen",
    propose: "Karte vorschlagen",
    yes: "Ja: {votes} von {needed}",
    takeBack: "Zurückziehen",
  },
};
