import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { MARK, withoutPolyfill } from "../noGpl.vite";

describe("the build leaves out the GPL code inside Phaser", () => {
  const require = createRequire(import.meta.url);
  const phaser = require
    .resolve("phaser/package.json")
    .replace("package.json", "dist/phaser.esm.js");

  it("takes it out of the file that is built from, and nothing else", () => {
    const code = readFileSync(phaser, "utf8");
    expect(code).toContain(MARK);
    const rest = withoutPolyfill(code);
    expect(rest).not.toContain(MARK);
    // The one block, of some forty lines.
    const gone = code.split("\n").length - rest.split("\n").length;
    expect(gone).toBeGreaterThan(30);
    expect(gone).toBeLessThan(60);
  });

  it("stops the build when the code is not where it was", () => {
    expect(() => withoutPolyfill(`x.${MARK} = {}`)).toThrow(/GPL/);
  });
});
