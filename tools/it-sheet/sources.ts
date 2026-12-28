/** What the sheet is made of, as one number, so that a test can tell PDFs that are out of date. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Language of the sheet, and where the website has it. */
export const SHEETS = { en: "wickwardens-it.pdf", de: "de/wickwardens-it.pdf" } as const;

export function sourcesOf(): string {
  const at = import.meta.dirname;
  const hash = createHash("sha256");
  for (const name of readdirSync(at).sort())
    if (/\.(html|css)$/.test(name) || name === "build.ts")
      hash.update(readFileSync(join(at, name)));
  return hash.digest("hex");
}
