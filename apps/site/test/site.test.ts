/** The website is built by nothing, so nothing else notices a link or a picture that is not there. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SITE = join(import.meta.dirname, "..");
const read = (file: string): string => readFileSync(join(SITE, file), "utf8");
const pages = readdirSync(SITE).filter((file) => file.endsWith(".html"));
const styles = readdirSync(SITE).filter((file) => file.endsWith(".css"));
const all = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1]!);

/** Built by others and put beside the site (infra/aws/publish.sh). */
const ELSEWHERE = /^(https:|data:|admin\/|play\/)/;

describe("the website", () => {
  it.each(pages)("%s points only to what is there", (page) => {
    const html = read(page);
    for (const link of all(html, /(?:href|src|poster)="([^"]+)"/g)) {
      if (ELSEWHERE.test(link)) continue;
      const [path = "", anchor] = link.replace(/^\.\//, "").split("#");
      const target = path || (link.startsWith("./") ? "index.html" : page);
      expect(existsSync(join(SITE, target)), link).toBe(true);
      if (anchor) expect(read(target), link).toContain(`id="${anchor}"`);
    }
  });

  it("has the same menu on every page, so that one finds the way back", () => {
    const menus = pages.map((page) => {
      const menu = read(page).match(/<nav aria-label="Menu">([\s\S]*?)<\/nav>/)![1]!;
      expect(all(menu, /aria-current="(page)"/g), page).toHaveLength(1);
      return all(menu, />([^<>]+)<\/a>/g);
    });
    for (const names of menus) {
      expect(names[0]).toBe("Home");
      expect(names).toEqual(menus[0]);
    }
  });

  it.each(styles)("%s points only to what is there", (style) => {
    for (const link of all(read(style), /url\("([^"]+)"\)/g))
      if (!ELSEWHERE.test(link)) expect(existsSync(join(SITE, link)), link).toBe(true);
  });

  it("is published whole", () => {
    const script = readFileSync(join(SITE, "../../infra/aws/publish.sh"), "utf8");
    const copied = all(script, /cp -R apps\/site\/\{([^}]+)\}/g)[0]!.split(",");
    const files = readdirSync(SITE).filter((file) => !["README.md", "test"].includes(file));
    expect(copied.sort()).toEqual(files.sort());
  });
});
