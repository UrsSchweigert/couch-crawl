/** The page on entering in German; the English words are in ../welcomeText.ts. */
import type { Words } from "../language";
import type { WELCOME } from "../welcomeText";

export const WELCOME_DE: Words<typeof WELCOME> = {
  title: "Bringt die Lichter zurück.",
  lines: [
    "Zehn Ebenen tiefer wartet der Lantern King.",
    "Bleibt zusammen. Wer gefallen ist, braucht Hilfe: Stellt euch einfach daneben.",
    "Auf jeder Ebene ist ein Geheimnis versteckt. Jedes schwächt die Bosse und bringt bessere Ausrüstung.",
    "Bessere Ausrüstung legt sich von selbst an. Gebt euer Gold gemeinsam am Karren von Mrs. Tallow aus.",
    "Rot auf dem Boden heißt: weg da.",
  ],
  button: "Verstanden",
};
