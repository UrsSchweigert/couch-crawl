/** The app's pages as the build makes them, in memory. */
import { fileURLToPath } from "node:url";
import { build, parseAst, type Rollup } from "vite";
import config from "../vite.config";

export const at = (path: string): string => fileURLToPath(new URL(`../${path}`, import.meta.url));
export const SHARED = at("../game/public");

export interface Built {
  html: string;
  /** All of the program, and all of the looks. */
  scripts: string;
  styles: string;
  /** What stands in quotes in the program: the texts, and names that the program goes by. */
  texts: string[];
  /** The files that went into it, without what comes from node_modules. */
  modules: string[];
  /** What does come from there, by package. */
  packages: string[];
  /** The other files that are texts, as they are. */
  files: string[];
}

/** Read as a program: quotes within quotes would lead a search by them astray. */
function textsIn(code: string): string[] {
  const texts: string[] = [];
  JSON.stringify(parseAst(code), (_, node: unknown) => {
    const { type, value } = (node ?? {}) as { type?: string; value?: unknown };
    if (type === "Literal" && typeof value === "string") texts.push(value);
    if (type === "TemplateElement") texts.push((value as { raw: string }).raw);
    return typeof node === "bigint" ? null : node;
  });
  return texts;
}

export async function builtApp(): Promise<Built> {
  // Vitest says "test", with which a build keeps what is only for developing.
  const { NODE_ENV } = process.env;
  process.env.NODE_ENV = "production";
  try {
    const result = (await build({
      ...config,
      configFile: false,
      logLevel: "error",
      build: { ...config.build, write: false },
    })) as Rollup.RollupOutput;
    const chunks = result.output.filter((one) => one.type === "chunk");
    const text = (end: string): string =>
      result.output
        .flatMap((one) =>
          one.type === "asset" && one.fileName.endsWith(end) ? [String(one.source)] : [],
        )
        .join("\n");
    const modules = chunks.flatMap((one) => Object.keys(one.modules));
    return {
      html: text(".html"),
      scripts: chunks.map((one) => one.code).join("\n"),
      styles: text(".css"),
      texts: chunks.flatMap((one) => textsIn(one.code)),
      modules: modules.filter((id) => !id.includes("node_modules")),
      packages: [
        ...new Set(
          modules.flatMap((id) => /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(id)?.[1] ?? []),
        ),
      ],
      files: result.output.flatMap((one) =>
        one.type === "asset" ? [Buffer.from(one.source as Uint8Array).toString("utf8")] : [],
      ),
    };
  } finally {
    process.env.NODE_ENV = NODE_ENV;
  }
}
