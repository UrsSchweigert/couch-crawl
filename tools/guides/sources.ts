/** What the guides are made of, as one number, so that a test can tell PDFs that are out of date. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function sourcesOf(): string {
  const at = import.meta.dirname;
  const shots = readdirSync(join(at, "shots")).map((name) => join("shots", name));
  const files = readdirSync(at).filter((name) => /\.(html|css)$/.test(name) || name === "build.ts");
  const hash = createHash("sha256");
  for (const name of [...files, ...shots].sort()) hash.update(readFileSync(join(at, name)));
  return hash.digest("hex");
}
