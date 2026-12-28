/** The sheet for a customer's IT department says what code and server settings say. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PICTURES_PER_SESSION, PICTURE_DAYS } from "@couch-crawl/protocol";
import { NEW_SITE } from "../../apps/admin/src/config";
import { MAIL_DAYS, MAX_KEPT_FAILURES } from "../../services/account/src/limits";
import { SHEETS, sourcesOf } from "./sources";

const ROOT = join(import.meta.dirname, "../..");
const file = (path: string): string => readFileSync(join(ROOT, path), "utf8");
const html = (language: string): string =>
  file(`tools/it-sheet/${language}.html`).replace(/\s+/g, " ");
const number = (path: string, pattern: RegExp): number => Number(file(path).match(pattern)?.[1]);

it("is what the PDFs were made from (else: npm run it-sheet)", () => {
  expect(file("tools/it-sheet/sources.txt").trim()).toBe(sourcesOf());
});

describe.each(Object.entries(SHEETS))("the sheet in %s", (language, name) => {
  it("is a PDF of one page, and the website links to it", () => {
    const path = join(ROOT, "apps/site", name);
    expect(existsSync(path)).toBe(true);
    const pdf = readFileSync(path, "latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
    const page = language === "de" ? "de/index.html" : "index.html";
    expect(file(`apps/site/${page}`)).toContain('href="./wickwardens-it.pdf"');
  });

  it("names the servers and ports as they are set up", () => {
    const text = html(language);
    const rows = [...text.matchAll(/<td class="names">(.*?)<\/td> <td class="ports">(.*?)<\/td>/g)];
    const or = language === "de" ? "oder" : "or";
    const voice = "infra/aws/server/voice.sh";
    const udp = number(voice, /udp_port: (\d+)/);
    const tcp = number(voice, /tcp_port: (\d+)/);
    expect(file("infra/aws/setup_voice.py")).toContain(
      `PORTS = (("udp", ${udp}), ("tcp", ${tcp}))`,
    );
    const region = file("infra/aws/create.py").match(/^REGION = "(.*)"$/m)![1];
    expect(rows.map(([, address, port]) => `${address} ${port}`)).toEqual([
      `${NEW_SITE} TCP 443`,
      `game.${NEW_SITE} TCP 443`,
      `game.${NEW_SITE} UDP ${udp} ${or} TCP ${tcp}`,
      `voice.${NEW_SITE} TCP 443`,
      `…lambda-url.${region}.on.aws TCP 443`,
    ]);
    expect(text).toContain(`Frankfurt (${region})`);
  });

  it("says that players' pages call the account service too, and names the second way to voice", () => {
    expect(file("apps/game/src/connect.ts")).toContain("fetch(`${accountServer()}/link/");
    expect(html(language)).not.toMatch(/only for the team lead|nur für die Teamleitung/);
    const stun = number("infra/aws/server/voice.sh", /stun_servers: \["\$relay:(\d+)"\]/);
    expect(html(language)).toMatch(new RegExp(`UDP ${stun}[^<]*\\(STUN\\)`));
  });

  it("has the times and amounts of the program", () => {
    const facts: Record<string, number> = {
      pictures: PICTURE_DAYS,
      most: PICTURES_PER_SESSION,
      mails: MAIL_DAYS,
      faults: MAX_KEPT_FAILURES,
      sessions: number("services/account/src/database.ts", /KEPT_MS = (\d+) \* 24 \* 60 \* 60/),
      logs: number("infra/aws/create.py", /"--retention-in-days", "(\d+)"/),
      backup: number("infra/aws/setup_watch.py", /for the last (\d+) days/),
      // Measured on the live site on 2026-12-28 (apps/site/README.md).
      megabytes: 28,
    };
    const said = [...html(language).matchAll(/<span data-fact="(\w+)">(\d+)<\/span>/g)];
    expect(new Set(said.map(([, fact]) => fact))).toEqual(new Set(Object.keys(facts)));
    for (const [, fact, value] of said) expect(Number(value), fact).toBe(facts[fact!]);
    const page = file(`apps/site/${language === "de" ? "de/" : ""}index.html`);
    expect(page).toMatch(new RegExp(`<b>Download:</b> \\w+ ${facts.megabytes} MB`));
  });

  it("names only browsers that were tried, or says that they were not", () => {
    const text = html(language);
    expect(text).toContain("Chrome 159");
    expect(text).toContain("Safari 26");
    expect(text).toMatch(/Firefox (is not supported|wird nicht unterstützt)/);
    expect(text).not.toMatch(/\b(iPad|Android|Opera)\b/);
  });
});
