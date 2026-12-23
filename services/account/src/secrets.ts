/** Everything that has to be guessed by nobody is made here, so that tests can know it. */
import { randomBytes, randomInt } from "node:crypto";
import { CODE_ALPHABET, CODE_LENGTH } from "../../game/src/limits";
import { CODE_DIGITS } from "./limits";

export interface Secrets {
  signInCode(): string;
  sessionCode(): string;
  /** For sign-in tokens and booking ids. */
  token(): string;
}

export const randomSecrets: Secrets = {
  signInCode: () => String(randomInt(10 ** CODE_DIGITS)).padStart(CODE_DIGITS, "0"),
  sessionCode: () =>
    Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(
      "",
    ),
  token: () => randomBytes(32).toString("hex"),
};
