import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const files = (folder: string, kind: RegExp): string[] =>
  readdirSync(ROOT + folder, { recursive: true, encoding: "utf8" })
    .filter((name) => kind.test(name) && !/(^|\/)(dist|node_modules|test)\//.test(name))
    .map((name) => `${folder}/${name}`);

describe("the product's name", () => {
  it("is nowhere the old one that people outside the project see", () => {
    const seen = [
      ...files("apps", /\.(html|svg|ts|css)$/),
      ...files("services", /\/src\/.*\.ts$/),
      ...files("infra/aws/server", /mail\.service$|setup\.sh$/),
      "infra/aws/create.py",
      "infra/aws/setup_domain.py",
    ];
    expect(seen.length).toBeGreaterThan(100);
    // Package names, the repository and the storage keys stay as they are.
    const old = seen.filter((file) => /couch crawl/i.test(readFileSync(ROOT + file, "utf8")));
    expect(old).toEqual([]);
  });

  it("has the same logo in the game, the lead's pages and the website", () => {
    const read = (file: string): string => readFileSync(ROOT + file).toString("base64");
    for (const [ours, source] of [
      ["wordmark.svg", "2-window-wordmark-on-dark.svg"],
      ["mark.svg", "2-window-mark.svg"],
    ] as const) {
      for (const place of ["game/public/logo", "admin/public/logo", "site/img"]) {
        expect(read(`apps/${place}/${ours}`), place).toBe(read(`docs/art/logo/${source}`));
      }
    }
  });
});
