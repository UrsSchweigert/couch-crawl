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
    const variants = files("docs/art/logo", /-mark\.svg$/);
    for (const [ours, kind] of [
      ["wordmark.svg", "wordmark-on-dark.svg"],
      ["mark.svg", "mark.svg"],
      ["touch.png", "touch.png"],
    ] as const) {
      const used = ["game/public/logo", "admin/public/logo", "site/img"].map((place) =>
        read(`apps/${place}/${ours}`),
      );
      expect(new Set(used).size, ours).toBe(1);
      expect(variants.map((mark) => read(mark.replace("mark.svg", kind)))).toContain(used[0]);
    }
  });
});
