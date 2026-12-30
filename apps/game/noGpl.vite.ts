/**
 * Phaser carries a copy of rvfc-polyfill, which is under the GPL 3.0 and may not be part of a closed
 * program. It gives old browsers `requestVideoFrameCallback`, which only Phaser's own video object
 * asks for; the game has none. So it is taken out of everything that is built.
 */
import type { Plugin } from "vite";

/** The copy, from the line that says where it comes from to the brace that closes it. */
const POLYFILL =
  /\/\/ +From https:\/\/github\.com\/ThaUnknown\/rvfc-polyfill\s*\nif \(typeof HTMLVideoElement [\s\S]*?\n\}\r?\n/;
/** A name that only the copy uses. */
export const MARK = "_rvfcpolyfillmap";

export function withoutPolyfill(code: string): string {
  const rest = code.replace(POLYFILL, "");
  if (rest === code || rest.includes(MARK))
    throw new Error("Phaser's copy of rvfc-polyfill (GPL) is not where noGpl.vite.ts takes it out");
  return rest;
}

export function noGpl(): Plugin {
  return {
    name: "no-gpl",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      return code.includes(MARK) && id.includes("/node_modules/phaser/")
        ? { code: withoutPolyfill(code), map: null }
        : undefined;
    },
    // Should Phaser ever come in by another way, the build stops here.
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle))
        if (file.type === "chunk" && file.code.includes(MARK))
          this.error(`${file.fileName} holds rvfc-polyfill, which is under the GPL`);
    },
  };
}
