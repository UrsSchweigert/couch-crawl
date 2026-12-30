/// <reference types="node" />
/** The screen "Licences" names whatever the app ships of others, with the text that came with it. */
import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { at, builtApp, type Built } from "./built";

const ROOT = at("../../");
const read = (path: string): string => readFileSync(`${ROOT}${path}`, "utf8");
const list = read("apps/solo/src/instead/licences.ts");
/** The files the screen can open. */
const files = [...list.matchAll(/from "(?:\.\.\/)+([^"?]+)\?url/g)].map(([, path]) =>
  path!.startsWith("licences/")
    ? `apps/solo/${path}`
    : path!.replace(/^(admin|game)\//, "apps/$1/"),
);

/** Phaser's own; two formulas; and a program that Phaser asks for but has not in it. */
const NOT_TAKEN = /Phaser Studio|Davey|Conversion formula from|requires the pathseg polyfill/;

let app: Built;
beforeAll(async () => void (app = await builtApp()), 120_000);

describe("the licences", () => {
  it("are files that are there, and are in the app", () => {
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) {
      expect(existsSync(`${ROOT}${file}`), file).toBe(true);
      expect(app.files, file).toContain(read(file));
    }
  });

  it("name every library in the program, and every one of the iOS project", () => {
    const swift = read("apps/solo/ios/App/CapApp-SPM/Package.swift");
    const inProject = [...swift.matchAll(/node_modules\/(@capacitor\/\w+)"/g)].map(
      ([, one]) => one!,
    );
    expect(app.packages).toContain("phaser");
    expect(app.packages).toContain("@capacitor/haptics");
    // The same licence and owner as the iOS part of it.
    expect(read("node_modules/@capacitor/core/LICENSE")).toBe(
      read("node_modules/@capacitor/ios/LICENSE"),
    );
    const known = new Set(["@capacitor/core"]);
    for (const name of new Set([...app.packages, ...inProject, "@capacitor/ios"]))
      if (!known.has(name))
        expect(
          files.some((file) => file.startsWith(`node_modules/${name}/`)),
          name,
        ).toBe(true);
    // Phaser's own bundle has its only dependency in it.
    const { dependencies } = JSON.parse(read("node_modules/phaser/package.json")) as {
      dependencies: Record<string, string>;
    };
    expect(Object.keys(dependencies)).toEqual(["eventemitter3"]);
  });

  it("name every font", () => {
    const fonts = [...app.styles.matchAll(/@font-face\s*\{[^}]*font-family:\s*"?([^";}]+)/g)];
    const names = new Set(fonts.map(([, name]) => name!.trim()));
    expect([...names].sort()).toEqual(["Alegreya Sans", "Grenze Gotisch"]);
    for (const name of names) expect(list).toContain(`name: "${name}"`);
  });

  it("say of Phaser's parts what stands in Phaser's files, word for word", () => {
    const plain = (text: string): string =>
      text.replace(/^[ \t]*(\/\*+|\*\/|\*|\/\/)?/gm, "").replace(/\s+/g, " ");
    // One part may stand in several files, each with a line of its own over it.
    const parts = [
      ...read("apps/solo/licences/phaser-parts.txt").matchAll(
        /((?:^== .+\n)+)([^]*?)(?=^== |$(?![^]))/gm,
      ),
    ];
    expect(parts.length).toBeGreaterThan(20);
    for (const [, files, words] of parts) {
      expect(words!.trim(), files).not.toBe("");
      for (const file of files!.trim().split("\n"))
        expect(plain(read(`node_modules/${file.slice(3)}`)), file).toContain(plain(words!).trim());
    }
  });

  // What a program without its comments would otherwise be shipped without.
  it.each([
    ["a copyright", /Copyright \(c\)/, 5],
    ["Taken from", /\btaken from\b.*(https?:|\bby )/i, 1],
    ["Adapted from", /\badapted from\b/i, 5],
    ["and somebody else", /^\W*and \[[^\]]+\]\(http/, 1],
    // Else it is about what a value is based on.
    ["Based on", /\bbased on\b.*(https?:|\.js\b|\bcode by )/i, 8],
    ["From an address", /\bfrom:? \{?(@link )?https?:/i, 5],
    ["forked from", /\bforked from\b/i, 1],
    ["the address of a program", /^\W*https?:\/\/(gist\.)?github\.com\/\S+\.js$/, 2],
    ["an author", /@author.*(mattdesl|Agafonkin|Hedman|Hertzen|Angry Bytes)/, 5],
  ])("leave out nothing that Phaser's files name with: %s", (_, names, least) => {
    const parts = read("apps/solo/licences/phaser-parts.txt");
    const lines = read("node_modules/phaser/dist/phaser.esm.js")
      .split(/\r?\n/)
      .filter((line) => names.test(line) && !NOT_TAKEN.test(line));
    expect(lines.length).toBeGreaterThanOrEqual(least);
    for (const line of lines)
      expect(parts).toContain(line.replace(/^[ \t]*(\*|\/\/)?[ \t]*/, "").trimEnd());
  });
});
