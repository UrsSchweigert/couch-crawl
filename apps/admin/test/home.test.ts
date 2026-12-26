/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { homeScreen } from "../home/plugin";

const page = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");
const built = (accounts: boolean) => {
  const plugin = homeScreen(accounts);
  const files: string[] = [];
  plugin.generateBundle.call({ emitFile: ({ fileName }) => files.push(fileName) });
  const html = ["../account.html", "../index.html"].map((name) =>
    plugin.transformIndexHtml.handler(page(name)),
  );
  return { files, html };
};

describe("the pages on a phone's home screen", () => {
  it("name the manifest and ship every icon it names", () => {
    const { files, html } = built(true);
    for (const text of html) {
      expect(text).toContain('rel="manifest" href="./home/manifest.json"');
      expect(text).toContain('name="apple-mobile-web-app-capable" content="yes"');
      expect(text).toContain("viewport-fit=cover");
    }
    const { icons } = JSON.parse(page("../home/manifest.json")) as { icons: { src: string }[] };
    expect(files.sort()).toEqual(
      ["home/manifest.json", ...icons.map(({ src }) => `home/${src}`)].sort(),
    );
  });

  it("save the address of the bookings and nothing with it", () => {
    const { start_url, scope } = JSON.parse(page("../home/manifest.json")) as Record<
      string,
      string
    >;
    expect(start_url).toBe("../account.html");
    expect(scope).toBe("../");
  });

  it("offer nothing in a build without the account pages, nor in the app", () => {
    const { files, html } = built(false);
    expect(files).toEqual([]);
    for (const text of html) expect(text).not.toMatch(/manifest|mobile-web-app/);
    expect(page("../../mobile/index.html")).not.toMatch(/manifest|home screen/);
  });
});
