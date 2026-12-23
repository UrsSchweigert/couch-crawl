import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Fonts } from "./pdf";
import { Font } from "./ttf";

/** The two fonts of the invoice (DejaVu, free to embed), from the folder that holds their files. */
export function loadFonts(folder?: string): Fonts {
  const at =
    folder ??
    join(dirname(createRequire(import.meta.url).resolve("dejavu-fonts-ttf/package.json")), "ttf");
  const font = (name: string): Font => new Font(readFileSync(join(at, `${name}.ttf`)), name);
  return { regular: font("DejaVuSans"), bold: font("DejaVuSans-Bold") };
}
