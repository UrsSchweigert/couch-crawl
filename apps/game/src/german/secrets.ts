/** The words about floor secrets in German; the English ones are in ../secretText.ts. */
import type { Words } from "../language";
import type { SECRET_WORDS } from "../secretText";

export const SECRET_WORDS_DE: Words<typeof SECRET_WORDS> = {
  kinds: {
    wall: "Diese Wand klingt hohl. Lehn dich dagegen",
    stones: "Tritt auf die Steine, zuerst auf den mit einem Punkt",
    lamps: "Zünde alle drei Lampen an, bevor eine ausgeht",
    barrels: "Zerschlag die drei Fässer mit dem Zeichen aus violettem Schleim",
  },
  chest: "Die Wand ist eingestürzt: geh zur Truhe",
  arrival: "Auf dieser Ebene ist etwas versteckt",
  map: "Das ? auf der Karte zeigt, wo hier etwas versteckt ist",
  found: "Geheimnis gefunden! Die Bosse werden schwächer.",
  count: "Geheimnisse: {found} von {all}",
  missingOne: "1 von {all} Geheimnissen fehlt noch: Der {boss} ist {times}-mal so stark",
  missingMore: "{missing} von {all} Geheimnissen fehlen noch: Der {boss} ist {times}-mal so stark",
  beforeBoss:
    "{found} von {all} Geheimnissen hier gefunden. {boss} ist {times}-mal so stark. Fehlende könnt ihr noch holen.",
  beforeKing: "{found} von {all} Geheimnissen gefunden. {boss} ist {times}-mal so stark.",
};
