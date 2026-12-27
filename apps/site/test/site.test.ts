/** The website is built by nothing, so nothing else notices a link or a picture that is not there. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FAILED_MINUTES, HOST_PRICES, SIZE_TARIFFS, TRIAL_PLAYERS } from "@couch-crawl/protocol";

const SITE = join(import.meta.dirname, "..");
const read = (file: string): string => readFileSync(join(SITE, file), "utf8");
const pages = readdirSync(SITE).filter((file) => file.endsWith(".html"));
const styles = readdirSync(SITE).filter((file) => file.endsWith(".css"));
const all = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1]!);

/** What a reader sees of a page. */
const words = (page: string): string =>
  read(page)
    .replace(/<(script|style|title)[\s\S]*?<\/\1>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ");

/** Built by others and put beside the site (infra/aws/publish.sh). */
const ELSEWHERE = /^(https:|data:|admin\/|play\/)/;

/**
 * What the owner has approved (docs/decisions.md, 2026-12-26), word for word; without the flat-rate
 * sentences, which they had taken off the website on 2026-12-27.
 */
const STEPS = [
  "You can withdraw a request, or cancel a free trial, at no cost at any time before the start.",
  "After you have paid, what you get back depends on when you cancel:",
  "Within 14 days after we confirm your booking, and at least 48 hours before the start: everything you paid, as money or as credit.",
  "After those 14 days, and at least 48 hours before the start: your choice of 80% of what you paid as money, or 100% as credit.",
  "Less than 48 hours, but at least 24 hours before the start: 100% as credit, no money.",
  "Less than 24 hours before the start: nothing. The full price is due as a cancellation fee.",
];
const DETAILS = [
  "These amounts include the fee for a host, if you booked one.",
  "Money goes back the way you paid, within 14 days of your cancellation. A credit counts towards another session, cannot be paid out, and is valid until the end of the third year after the year we give it.",
  "You can ask for another time until 48 hours before the start.",
  "If we cancel, decline or cannot run it, you get everything back, as money or credit. If we move it and the new time does not suit you, you can cancel for everything back within 48 hours of our message, and in any case before the new start.",
  // The owner's answer of 2026-12-27: the 30 minutes are named (#129). They are what the program does.
  `If our game server was out of reach for at least ${FAILED_MINUTES} minutes of the booked time while your team was trying to play, and your team did not win, you get everything back without having to ask, as money or credit. We go by our own checks of the server. Where a case is unclear, for example if you ended the session yourself, we decide it by hand, and you can write to us. Your other rights stay as they are.`,
  "A session is a leisure service booked for a fixed time, so there is no statutory right of withdrawal. The 14 days above are our own promise.",
];

/** Approved by the owner on 2026-12-26 (#128), word for word. */
const BACKUP =
  "A backup of our database, which nobody uses except to repair a fault, still holds deleted data for up to 35 days.";

/** The owner's own text of 2026-12-27 (#134), "use this and only this", and the sentences added after. */
const CONTROLS =
  "For the best experience, we recommend mouse and keyboard, however, the game is playable with trackpad or even keyboard alone (WASD and keys). You can customize hotkeys on a per player basis. Chrome or Chromium based browsers are suggested. Firefox is not supported. The game contains flashes of light; people with photosensitive epilepsy are advised to be cautious.";

describe("the privacy texts", () => {
  it.each(["index.html", "../admin/account.html"])("name the backup in %s", (file) => {
    expect(read(file).replace(/\s+/g, " ")).toContain(`mailbox, ask us. ${BACKUP} Apart from`);
  });

  it.each(["index.html", "../admin/account.html"])("say when logs really go in %s", (file) => {
    const text = read(file).replace(/\s+/g, " ");
    const said = text.split(/\blogs (?:of our server )?are deleted after 14 days/i).slice(1);
    expect(said).toHaveLength(1);
    const switchedOff =
      "; if the server is switched off then, as soon as it is started the next time.";
    expect(said[0]!.startsWith(switchedOff)).toBe(true);
  });
});

describe("the conditions of cancelling", () => {
  it.each([
    ["the website", "index.html", 'id="cancelling"'],
    ["the account page", "../admin/account.html", 'id="terms"'],
  ])("are those approved on %s, the details closed", (_name, file, where) => {
    const html = read(file);
    const from = html.indexOf(where);
    const [open = "", closed = ""] = html
      .slice(from, html.indexOf("</details>", from))
      .replace(/\s+/g, " ")
      .split(/<details class="\w+">/);
    for (const text of STEPS) expect(open).toContain(text);
    for (const text of DETAILS) {
      expect(closed).toContain(text);
      expect(open).not.toContain(text);
    }
    expect(closed).toMatch(/^ <summary>Read more/);
  });
});

describe("the website", () => {
  it("names only browsers that were tried (docs/specs/limits.md)", () => {
    const html = read("index.html");
    const from = html.indexOf("<dt>Browser</dt>");
    const said = html.slice(from, html.indexOf("</dd>", from));
    expect(said.replace(/\s+/g, " ")).toContain("Safari 26 on a Mac (our speed test)");
    // Firefox is named only to say that it is not supported (the owner, 2026-12-27).
    const not = /Firefox\s+is\s+not\s+supported\./g;
    expect(said).toMatch(not);
    expect(html.replace(not, "")).not.toMatch(/Firefox|iPad/);
    // Safari only with what was tried in it.
    for (const page of pages) {
      const text = words(page).replace("Safari 26 on a Mac (our speed test)", "").replace(not, "");
      expect(text).not.toMatch(/\b(Safari|Firefox|Opera|iPad|Android)\b/);
    }
  });

  it("answers for accessibility in the owner's words and no others", () => {
    const html = read("index.html").replace(/\s+/g, " ");
    expect(html).toContain(`<dt>Accessibility</dt> <dd> ${CONTROLS} </dd>`);
  });

  it("has no long passages of text outside the legal texts and the owner's own", () => {
    for (const page of pages) {
      const main = read(page).replace(/<section id="privacy">[\s\S]*?<\/section>/, "");
      const own = main.replace(/<div id="cancelling"[\s\S]*?<\/details>/, "");
      for (const block of all(
        own,
        /<(?:p|li|dd|figcaption)\b[^>]*>([\s\S]*?)<\/(?:p|li|dd|figcaption)>/g,
      )) {
        const text = block
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, " ")
          .trim();
        if (text !== CONTROLS) expect(text.split(" ").length, text).toBeLessThanOrEqual(40);
      }
    }
  });

  it("names the same length everywhere", () => {
    for (const page of pages) {
      expect(words(page)).toContain("90 to 120 minutes");
      const others = words(page).replaceAll("90 to 120 minutes", "");
      expect(others).not.toMatch(/\b(60|90|120) minutes/);
    }
  });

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

describe("the prices on the website", () => {
  // The amounts stand in the protocol; the page repeats them by hand.
  it("are what a booking costs", () => {
    const text = words("index.html");
    for (const { from, seats, price } of Object.values(SIZE_TARIFFS)) {
      expect(text).toContain(`${from} to ${seats} people ${price} EUR`);
    }
    expect(text).toContain(
      `${HOST_PRICES.kickoff} EUR for the kick-off, ${HOST_PRICES.session} EUR for the whole session`,
    );
    expect(text).toContain(`People ${TRIAL_PLAYERS} 4 to 10`);
    expect(text).toContain("No VAT is charged (§ 19 UStG)");
  });
});
