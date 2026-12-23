/** Everything that has to be guessed by nobody is made here, so that tests can know it. */
import { randomBytes, randomInt } from "node:crypto";
import { CODE_ALPHABET, CODE_LENGTH } from "../../game/src/limits";
import { CODE_DIGITS, LONG_CODE_LENGTH } from "./limits";

export interface Secrets {
  signInCode(): string;
  /** 80 bits: not to be guessed, however often one tries. */
  longCode(): string;
  sessionCode(): string;
  /** For sign-in tokens and booking ids. */
  token(): string;
}

const letters = (length: number): string =>
  Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

export const randomSecrets: Secrets = {
  signInCode: () => String(randomInt(10 ** CODE_DIGITS)).padStart(CODE_DIGITS, "0"),
  longCode: () => letters(LONG_CODE_LENGTH),
  sessionCode: () => letters(CODE_LENGTH),
  token: () => randomBytes(32).toString("hex"),
};
