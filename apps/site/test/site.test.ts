/** The website is built by nothing, so nothing else notices a link or a picture that is not there. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, normalize } from "node:path";
import { describe, expect, it } from "vitest";
import { FAILED_MINUTES, TRIAL_PLAYERS } from "@couch-crawl/protocol";

const SITE = join(import.meta.dirname, "..");
const read = (file: string): string => readFileSync(join(SITE, file), "utf8");
/** Help and privacy for the app on iPhone and iPad (docs/specs/solo-app.md), apart from the team's site. */
const ofTheApp = (file: string): boolean => /(^|\/)app-/.test(file);
const htmlIn = (folder: string): string[] =>
  readdirSync(join(SITE, folder))
    .filter((file) => file.endsWith(".html"))
    .map((file) => folder + file);
const english = htmlIn("").filter((file) => !ofTheApp(file));
const german = htmlIn("de/").filter((file) => !ofTheApp(file));
const pages = [...english, ...german];
const appPages = [...htmlIn(""), ...htmlIn("de/")].filter(ofTheApp);
const isGerman = (page: string): boolean => page.startsWith("de/");
const styles = readdirSync(SITE).filter((file) => file.endsWith(".css"));
const all = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1]!);

/** What a reader sees of a page. */
const words = (page: string): string =>
  read(page)
    .replace(/<(script|style|title)[\s\S]*?<\/\1>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|\s+/g, " ");

/** Built by others and put beside the site (infra/aws/publish.sh). */
const ELSEWHERE = /^(https:|data:|mailto:|admin\/|play\/)/;
/** A link of a page as seen from the root. A folder is answered by its index page. */
const fromRoot = (page: string, link: string): string =>
  /^(https|data|mailto):/.test(link) ? link : normalize(join(page, "..", link));
/** The files an attribute names: a srcset may name several, each with its width. */
const named = (attribute: string, value: string): string[] =>
  attribute === "srcset" ? value.split(",").map((one) => one.trim().split(/\s+/)[0]!) : [value];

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

/** The same in German (#132): to be read by the owner (ops/HUMAN_TODO.md), then changed only with them. */
const KONTROLLEN =
  "Für das beste Erlebnis empfehlen wir Maus und Tastatur; das Spiel ist jedoch auch mit dem Trackpad oder sogar allein mit der Tastatur spielbar (WASD und Tasten). Die Tastenbelegung kann jeder Spieler für sich anpassen. Empfohlen werden Chrome oder Chromium-basierte Browser. Firefox wird nicht unterstützt. Das Spiel enthält Lichtblitze; Menschen mit photosensitiver Epilepsie wird zur Vorsicht geraten.";
const STUFEN = [
  "Sie können eine Anfrage jederzeit vor dem Beginn kostenlos zurückziehen oder einen kostenlosen Test jederzeit vor dem Beginn kostenlos stornieren.",
  "Nachdem Sie bezahlt haben, hängt es vom Zeitpunkt der Stornierung ab, was Sie zurückbekommen:",
  "Innerhalb von 14 Tagen, nachdem wir Ihre Buchung bestätigt haben, und mindestens 48 Stunden vor dem Beginn: alles, was Sie bezahlt haben, als Geld oder als Guthaben.",
  "Nach diesen 14 Tagen und mindestens 48 Stunden vor dem Beginn: nach Ihrer Wahl 80 % des bezahlten Betrags als Geld oder 100 % als Guthaben.",
  "Weniger als 48 Stunden, aber mindestens 24 Stunden vor dem Beginn: 100 % als Guthaben, kein Geld.",
  "Weniger als 24 Stunden vor dem Beginn: nichts. Der volle Preis wird als Stornogebühr fällig.",
];
const EINZELHEITEN = [
  "Diese Beträge schließen die Gebühr für einen Host ein, falls Sie einen gebucht haben.",
  "Geld geht auf dem Weg zurück, auf dem Sie bezahlt haben, innerhalb von 14 Tagen nach Ihrer Stornierung. Ein Guthaben wird auf eine weitere Session angerechnet, kann nicht ausgezahlt werden und gilt bis zum Ende des dritten Jahres nach dem Jahr, in dem wir es geben.",
  "Sie können bis 48 Stunden vor dem Beginn um einen anderen Termin bitten.",
  "Wenn wir sie absagen, ablehnen oder nicht durchführen können, bekommen Sie alles zurück, als Geld oder Guthaben. Wenn wir sie verlegen und Ihnen der neue Termin nicht passt, können Sie innerhalb von 48 Stunden nach unserer Nachricht, in jedem Fall aber vor dem neuen Beginn, stornieren und bekommen alles zurück.",
  `Wenn unser Spielserver während der gebuchten Zeit mindestens ${FAILED_MINUTES} Minuten nicht erreichbar war, während Ihr Team zu spielen versuchte, und Ihr Team nicht gewonnen hat, bekommen Sie alles zurück, ohne darum bitten zu müssen, als Geld oder Guthaben. Wir richten uns nach unseren eigenen Prüfungen des Servers. Ist ein Fall unklar, zum Beispiel wenn Sie die Session selbst beendet haben, entscheiden wir von Hand, und Sie können uns schreiben. Ihre übrigen Rechte bleiben unberührt.`,
  "Eine Session ist eine Freizeitdienstleistung, die für einen festen Termin gebucht wird. Daher besteht kein gesetzliches Widerrufsrecht. Die 14 Tage oben sind unser eigenes Versprechen.",
];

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
    expect(said.replace(/\s+/g, " ")).toContain("Safari 26 on a Mac");
    // Firefox is named only to say that it is not supported (the owner, 2026-12-27).
    const not = /Firefox\s+is\s+not\s+supported\./g;
    expect(said).toMatch(not);
    expect(html.replace(not, "")).not.toMatch(/Firefox|iPad/);
    // Safari only with what was tried in it.
    for (const page of pages) {
      const text = words(page)
        .replace("Safari 26 on a Mac", "")
        .replace("Safari 26 auf einem Mac", "")
        .replace(/Firefox wird nicht unterstützt\./g, "")
        .replace(not, "");
      expect(text).not.toMatch(/\b(Safari|Firefox|Opera|iPad|Android)\b/);
    }
  });

  it.each(["index.html", "de/index.html"])(
    "has a longer text in each pane of %s, open without the script",
    (page) => {
      const html = read(page);
      expect(all(html, /<details class="fold" (open)>\s*<summary aria-label/g)).toHaveLength(6);
      // The script closes a pane on a phone, and never the fold inside it with the same stroke.
      expect(html).toContain('".bills details, .panes > details"');
    },
  );

  it("does not call a test of a browser our own (the owner, 2027-01-02)", () => {
    for (const page of pages) {
      expect(words(page)).not.toMatch(
        /speed test|automatic tests|Geschwindigkeitstest|automatischen Tests/,
      );
    }
  });

  it("answers for accessibility in the owner's words and no others", () => {
    const html = read("index.html").replace(/\s+/g, " ");
    expect(html).toContain(`<dt>Accessibility</dt> <dd> ${CONTROLS} </dd>`);
  });

  it("has no long passages of text outside the legal texts and the owner's own", () => {
    for (const page of [...pages, ...appPages]) {
      const main = read(page).replace(/<section id="privacy">[\s\S]*?<\/section>/, "");
      const own = main.replace(/<div id="cancelling"[\s\S]*?<\/details>/, "");
      const theirs = [CONTROLS, KONTROLLEN];
      for (const block of all(
        own,
        /<(?:p|li|dd|figcaption)\b[^>]*>([\s\S]*?)<\/(?:p|li|dd|figcaption)>/g,
      )) {
        const text = block
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, " ")
          .trim();
        if (!theirs.includes(text)) expect(text.split(" ").length, text).toBeLessThanOrEqual(40);
      }
    }
  });

  it("names the same length everywhere", () => {
    for (const page of pages) {
      const length = german.includes(page) ? "90 bis 120 Minuten" : "90 to 120 minutes";
      expect(words(page)).toContain(length);
      const others = words(page).replaceAll(length, "");
      expect(others).not.toMatch(/\b(60|90|120) minute[sn]/i);
    }
  });

  it.each([...pages, ...appPages])("%s points only to what is there", (page) => {
    const html = read(page);
    const links = [...html.matchAll(/\b(href|src|srcset|poster)="([^"]+)"/g)].flatMap(
      ([, attribute, value]) => named(attribute!, value!),
    );
    for (const link of links) {
      const [path = "", anchor] = link.split("#");
      const seen = path ? fromRoot(page, path) : page;
      if (ELSEWHERE.test(seen)) continue;
      const target = /(^\.|\/)$/.test(seen) ? join(seen, "index.html") : seen;
      expect(existsSync(join(SITE, target)), link).toBe(true);
      if (anchor) expect(read(target), link).toContain(`id="${anchor}"`);
    }
  });

  it("has the same menu on every page, so that one finds the way back", () => {
    const menus = pages.map((page) => {
      const menu = read(page).match(/<nav aria-label="Men[uü]">([\s\S]*?)<\/nav>/)![1]!;
      expect(all(menu, /aria-current="(page)"/g), page).toHaveLength(1);
      return all(menu, />([^<>]+)<\/a>/g);
    });
    menus.forEach((names, i) => {
      const home = german.includes(pages[i]!) ? "Startseite" : "Home";
      expect(names[0]).toBe(home);
      expect(names).toEqual(menus.find((menu) => menu[0] === home));
    });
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

/**
 * Title, description and the line under the headline, approved by the owner on 2026-12-29;
 * the price came out of the description on 2026-12-30.
 */
const APPROVED: Record<string, { title: string; description: string; line: string }> = {
  "index.html": {
    title: "Online team building game for 4 to 10 people | Wickwardens",
    description: `A virtual team event for remote teams: one co-op dungeon, 90 to 120 minutes. Nothing to install. Free trial.`,
    line: "A virtual team event for remote and hybrid teams.",
  },
  "de/index.html": {
    title: "Online-Teamevent für 4 bis 10 Personen | Wickwardens",
    description: `Virtuelles Teamevent für Remote-Teams: ein Dungeon, 90 bis 120 Minuten. Nichts zu installieren. Kostenlos testen.`,
    line: "Ein virtuelles Teamevent für Remote- und Hybrid-Teams.",
  },
};

describe("what search engines are told", () => {
  it.each(Object.entries(APPROVED))("is what the owner approved on %s", (page, said) => {
    const html = read(page).replace(/\s+/g, " ");
    expect(html).toContain(`<title>${said.title}</title>`);
    expect(html).toContain(`property="og:title" content="${said.title}"`);
    expect(html).toContain(`name="description" content="${said.description}"`);
    expect(html).toContain(`property="og:description" content="${said.description}"`);
    expect(html).toContain(`</h1> <p class="kind">${said.line}</p>`);
  });

  it("lists the website's four pages in the sitemap, and robots.txt names it", () => {
    const listed = all(read("sitemap.xml"), /<loc>([^<]+)<\/loc>/g);
    const own = pages.map((page) => read(page).match(/<link rel="canonical" href="([^"]+)"/)![1]!);
    expect(listed.sort()).toEqual(own.sort());
    const robots = read("robots.txt");
    expect(robots).toContain("Sitemap: https://wickwardens.com/sitemap.xml");
    // A page that may not be fetched cannot say that it is not to be listed.
    expect(robots).not.toMatch(/^Disallow: *\S/m);
  });

  it.each(["index", "account", "operator", "overview"])("not to list admin/%s.html", (page) => {
    expect(read(`../admin/${page}.html`)).toContain('<meta name="robots" content="noindex" />');
  });
});

describe("the first screen on a slow phone", () => {
  it.each([...pages, ...appPages])("asks for every font at once on %s", (page) => {
    const preloaded = all(read(page), /rel="preload"\s+href="([^"]+)"\s+as="font"/g);
    const used = all(read("site.css"), /src: url\("([^"]+\.woff2)"\)/g);
    expect(preloaded.map((link) => fromRoot(page, link)).sort()).toEqual(
      used.map((link) => normalize(link)).sort(),
    );
  });

  it("has letters of the same width until the fonts are there", () => {
    const css = read("site.css");
    for (const [face, near] of [
      ["Alegreya Sans", ["Near Arial", "Near Roboto"]],
      ["Grenze Gotisch", ["Near Times", "Near Noto Serif"]],
    ] as const) {
      expect(css).toContain(`"${face}", ${near.map((name) => `"${name}"`).join(", ")}, `);
      for (const name of near)
        expect(css).toMatch(new RegExp(`font-family: "${name}";[^}]*local\\([^}]*size-adjust: `));
    }
  });

  it("sends phones smaller files of the large pictures", () => {
    const size = (file: string): number => readFileSync(join(SITE, "img", file)).length;
    for (const page of pages)
      for (const [, small, large] of read(page).matchAll(
        /<source[^>]*srcset="[^"]*\/(small-[^"]+)"[^>]*>\s*<img[^>]*?src="[^"]*\/([^"/]+)"/g,
      )) {
        expect(small).toBe(`small-${large}`);
        expect(size(small!)).toBeLessThan(size(large!) / 2);
      }
    for (const page of ["index.html", "de/index.html"])
      expect(all(read(page), /(<source\b)/g), page).toHaveLength(4);
    for (const page of ["story.html", "de/story.html"])
      expect(all(read(page), /(<source\b)/g), page).toHaveLength(1);
  });
});

/** AI-made key art (docs/art/keyart): the owner wants it on the website, 2026-12-29. */
describe("the paintings of the heroes", () => {
  const homes = ["index.html", "de/index.html"];
  const images = (page: string): string[] => read(page).match(/<img\b[^>]*>/g) ?? [];
  const paintings = (page: string): string[] =>
    images(page).filter((tag) => /\/key-\w+-\d+\.webp/.test(tag));
  const attribute = (tag: string, name: string): string =>
    tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? "";
  /** Width and height of a lossy WebP, from its first frame. */
  const size = (file: string): [number, number] => {
    const bytes = readFileSync(join(SITE, file));
    expect(bytes.toString("latin1", 12, 16), file).toBe("VP8 ");
    return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  };

  it.each(homes)("are each hero alone, the fight with the King and the group on %s", (page) => {
    expect(paintings(page).map((tag) => attribute(tag, "src").match(/key-(\w+)-/)![1])).toEqual([
      "warrior",
      "cleric",
      "ranger",
      "battlemage",
      "rogue",
      "king",
      "group",
    ]);
  });

  it.each(homes)("say under the King that it is a painting on %s", (page) => {
    const html = read(page);
    const king = html.slice(html.indexOf('<section class="king">'));
    const line = king.search(
      page === "index.html"
        ? /A painting of the last fight\./
        : /Ein Gemälde des letzten Kampfes\./,
    );
    expect(line).toBeGreaterThan(king.indexOf("<img"));
    expect(line).toBeLessThan(king.indexOf("<h2"));
  });

  it.each(homes)("load late, small, and without a jump on %s", (page) => {
    for (const tag of paintings(page)) {
      expect(attribute(tag, "loading"), tag).toBe("lazy");
      expect(attribute(tag, "sizes"), tag).not.toBe("");
      const files = attribute(tag, "srcset").split(",");
      expect(files, tag).toHaveLength(2);
      for (const one of files) {
        const [link = "", said] = one.trim().split(/\s+/);
        const file = fromRoot(page, link);
        const [width, height] = size(file);
        expect(said).toBe(`${width}w`);
        // The room kept free has the shape of every file.
        const ratio = Number(attribute(tag, "width")) / Number(attribute(tag, "height"));
        expect(Math.abs(width / height - ratio)).toBeLessThan(0.005);
        // Width times height times one eighth of a byte: more would be a file that was not made smaller.
        expect(readFileSync(join(SITE, file)).length, file).toBeLessThan((width * height) / 8);
      }
    }
  });

  it.each([
    [
      "index.html",
      /^Painted: |, painted: /,
      "A painting of three of the five classes: Warrior, Cleric and Ranger.",
    ],
    [
      "de/index.html",
      /^Gemalt: |, gemalt: /,
      "Ein Gemälde von drei der fünf Klassen: Warrior, Cleric und Ranger.",
    ],
  ])("are called paintings, not pictures of the game, on %s", (page, painted, caption) => {
    for (const tag of paintings(page))
      expect(attribute(tag, "alt").replace(/\s+/g, " ")).toMatch(painted);
    const text = words(page);
    // Under the group, where the team photo of game figures was (the owner, 2026-12-29).
    const closer = read(page).match(/<div class="closer">\s*(<figure>[\s\S]*?<\/figure>)/)![1]!;
    expect(closer).toContain("key-group");
    const said = closer.match(/<figcaption>([\s\S]*?)<\/figcaption>/)![1]!;
    expect(said.replace(/\s+/g, " ").trim()).toBe(caption);
    expect(text).toMatch(
      page === "index.html"
        ? /The windows show paintings\. The small figures are those of the game\./
        : /Die Fenster zeigen Gemälde\. Die kleinen Figuren sind die aus dem Spiel\./,
    );
    // The list of what comes from the game leaves out all that is painted.
    const about = read(page).match(/<div class="note">([\s\S]*?)<\/div>/)![1]!;
    expect(about).toMatch(/<b>(Rendered|Mit den eigenen)/);
    expect(about).not.toMatch(/\b(King|Königs?|team photo|Teamfoto)\b/);
    // No notice about AI: the owner had it taken out, 2026-12-29.
    expect(text).not.toMatch(/Painted with AI|Mit KI gemalt/);
  });

  it.each(homes)("stand beside the pictures of the game, not in their place, on %s", (page) => {
    const html = read(page);
    for (const file of [
      "video/montage.mp4",
      ...["hero", "step-explore", "step-quest-cage", "step-quest-winch", "step-puzzle"],
      ...["step-fight", "step-boss", "hero-warrior", "hero-cleric", "hero-ranger"],
      ...["hero-battlemage", "hero-rogue"],
    ])
      expect(html).toContain(file.includes("/") ? file : `/img/${file}.webp"`);
    // The first screen and the film show the game: every painting comes after them.
    const film = html.indexOf("video/montage.mp4");
    expect(film).toBeGreaterThan(html.indexOf('class="sill"'));
    expect(html.indexOf('class="sill"')).toBeGreaterThan(-1);
    expect(html.indexOf("/key-")).toBeGreaterThan(film);
    // What is painted is said before the heroes are seen.
    const line = html.search(/The windows show paintings|Die Fenster zeigen Gemälde/);
    expect(line).toBeGreaterThan(-1);
    expect(html.indexOf("key-warrior")).toBeGreaterThan(line);
  });
});

describe("a link pasted into a chat", () => {
  const SHARED = "https://wickwardens.com/img/share.jpg";
  const attribute = (tag: string, name: string): string | undefined =>
    tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
  /** The tags of the head, by name or property. */
  const meta = (page: string): Record<string, string> =>
    Object.fromEntries(
      (read(page).match(/<meta\b[^>]*>/g) ?? []).flatMap((tag) => {
        const name = attribute(tag, "name") ?? attribute(tag, "property");
        return name ? [[name, attribute(tag, "content") ?? ""]] : [];
      }),
    );
  const canonical = (page: string): string | undefined =>
    read(page).match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const JOINING = "../game/index.html";
  const TEST = "../admin/check.html";

  it.each([...pages, JOINING, TEST])("shows title, sentence and picture of %s", (page) => {
    const tags = meta(page);
    const title = read(page).match(/<title>([^<]+)<\/title>/)![1]!;
    expect(title.startsWith(tags["og:title"]!)).toBe(true);
    expect(tags["og:title"]).not.toBe("");
    expect(tags["og:description"]).toBe(tags.description);
    expect(tags["og:description"]!.length).toBeGreaterThan(50);
    expect(tags["og:image"]).toBe(SHARED);
    expect(tags["twitter:card"]).toBe("summary_large_image");
    expect(tags["og:locale"]).toBe(german.includes(page) ? "de_DE" : "en_US");
    // One picture, so the same words for it on every page of a language.
    const home = german.includes(page) ? "de/index.html" : "index.html";
    expect(tags["og:image:alt"]).toMatch(/^(Six heroes|Sechs Helden) .*Hoarfrost Hog/);
    expect(tags["og:image:alt"]).toBe(meta(home)["og:image:alt"]);
  });

  it("has a picture that is there, small, and as large as the tags say", () => {
    const picture = readFileSync(join(SITE, "img/share.jpg"));
    expect(picture.length).toBeLessThan(200_000);
    // The frame of a JPEG: marker, length, depth, height, width.
    const frame = picture.indexOf(Buffer.from([0xff, 0xc0]));
    const size = [picture.readUInt16BE(frame + 7), picture.readUInt16BE(frame + 5)];
    expect(size).toEqual([1200, 630]);
    for (const page of [...pages, JOINING, TEST]) {
      const tags = meta(page);
      expect([tags["og:image:width"], tags["og:image:height"]].map(Number)).toEqual(size);
    }
  });

  it.each([...pages, TEST])("names the one address of %s", (page) => {
    const path = page.replace("../", "").replace("index.html", "");
    expect(canonical(page)).toBe(`https://wickwardens.com/${path}`);
    expect(meta(page)["og:url"]).toBe(canonical(page));
    expect(meta(page).robots).toBeUndefined();
  });

  it("keeps the code of a session out of previews and search engines", () => {
    // An address here would take the place of the link in some chats, without its code.
    expect(canonical(JOINING)).toBeUndefined();
    expect(meta(JOINING)["og:url"]).toBeUndefined();
    expect(meta(JOINING).robots).toBe("noindex");
  });
});

/** An amount of money, as a page would write it. */
const AMOUNT = /\d\s*(?:EUR|Euro|€)|(?:EUR|€)\s*\d/;

// No prices on the website: a price is asked for (owner, 2026-12-30).
describe("the price on the website", () => {
  it.each([...pages, ...appPages])("is not named on %s", (page) => {
    expect(read(page).replace(/&nbsp;/g, " ")).not.toMatch(AMOUNT);
  });

  it.each([
    ["index.html", "Price Free Inquire for quote", `People ${TRIAL_PLAYERS} 4 to 10`],
    ["de/index.html", "Preis Kostenlos Angebot anfragen", `Personen ${TRIAL_PLAYERS} 4 bis 10`],
  ])("is asked for in the table of %s", (page, price, people) => {
    const text = words(page);
    expect(text).toContain(price);
    expect(text).toContain(people);
  });
});

describe("what a buyer copies into a mail to get it approved", () => {
  const letter = (page: string): string =>
    read(page)
      .match(/<div class="letter">([\s\S]*?)<button/)![1]!
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;|\s+/g, " ");

  it.each([
    ["index.html", "Price for the whole team: inquire for quote."],
    ["de/index.html", "Preis für das ganze Team: Angebot anfragen."],
  ])("asks for a quote, and says how one pays, on %s", (page, price) => {
    const text = letter(page);
    expect(text).toContain(price);
    // Stripe is told so (services/account/src/stripe/payments.ts).
    const stripe = readFileSync(
      join(SITE, "../../services/account/src/stripe/payments.ts"),
      "utf8",
    );
    expect(stripe).toContain('payment_method_types: ["card"]');
    expect(text).toMatch(/by card|mit Karte/);
  });

  it.each(["index.html", "de/index.html"])("spells out addresses that exist on %s", (page) => {
    const html = read(page).match(/<div class="letter">([\s\S]*?)<button/)![1]!;
    const links = [...html.matchAll(/<a href="([^"]+)"\s*>\s*([^<]+?)\s*<\/a\s*>/g)];
    expect(links).toHaveLength(3);
    for (const [, href, said] of links)
      expect(new URL(href!, `https://wickwardens.com/${page.replace("index.html", "")}`).href).toBe(
        said,
      );
  });
});

/** The German page is the English one in other words: whatever changes on one is due on the other. */
describe.each([...german, ...appPages.filter(isGerman)])(
  "%s says what the English page says",
  (page) => {
    const other = page.slice("de/".length);
    /** Without what is said for the German reader alone, and without what each language has of its own. */
    const bare = (file: string): string =>
      read(file)
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/<(\w+)[^>]* data-only="de"[^>]*>[\s\S]*?<\/\1>/g, "")
        .replace(/<span class="lang"[\s\S]*?<\/span\s*>/, "")
        // Checked below: each page names itself and the other.
        .replace(/<link\s+rel="(?:alternate|canonical)"[^>]*>/g, "")
        // The sheet for the IT department in the other language.
        .replace(/<a href="[^"]+\.pdf" hreflang="\w+">/g, "<a>")
        // Invitations from before the game moved name the root, never the German page.
        .replace(/<script>\s*if \(\/\[\?&\][\s\S]*?<\/script>/, "")
        .replace(/&nbsp;/g, " ");
    /** Each element with what it shows or leads to. */
    const tags = (file: string): string[] =>
      [...bare(file).matchAll(/<(\/?[a-z]\w*)((?:"[^"]*"|[^">])*)>/gi)].map(
        ([, name, attributes]) => {
          const kept = [...attributes!.matchAll(/([\w-]+)="([^"]*)"/g)]
            .filter(
              ([, key]) => !["alt", "aria-label", "content", "lang", "hreflang"].includes(key!),
            )
            .map(([, key, value]) =>
              ["href", "src", "srcset", "poster"].includes(key!)
                ? `${key}=${named(key!, value!)
                    .map((link) =>
                      fromRoot(file, link).replace(isGerman(file) ? /^de\// : /^\.\//, ""),
                    )
                    .join(" ")} ${value!.match(/\s\d+w\b/g) ?? ""}`
                : `${key}=${value!.replace(/\s+/g, " ")}`,
            );
          return [
            name,
            ...kept,
            /\sopen\b/.test(attributes!.replace(/"[^"]*"/g, "")) ? "open" : "",
          ].join(" ");
        },
      );
    /** The text of each paragraph, list item, cell and heading, and the descriptions of pictures. */
    const blocks = (file: string): string[] =>
      bare(file)
        .replace(/<script[\s\S]*?<\/script>/g, "")
        .replace(/<img[^>]*?\balt="([^"]*)"[^>]*>/g, "<p>$1</p>")
        .replace(/<\/?(?:a|b|strong|small)\b[^>]*>/g, "")
        .split(/<[^>]+>/)
        .map((text) => text.replace(/\s+/g, " ").trim())
        .filter((text) => text !== "");
    /** Numbers, articles of the law and names of others: these are facts, not words. */
    const facts = (text: string): string[] =>
      text
        .replace(
          /Art\. 6\(1\)((?:\(\w\)| and )+)/g,
          (_, letters: string) =>
            `Art. 6 1 ${all(letters, /\((\w)\)/g)
              .map((letter) => `letter-${letter}`)
              .join(" ")} `,
        )
        .replace(
          /Art\. 6 Abs\. 1 Buchst\. (\w)(?: und (\w)\b)?/g,
          (_, one: string, two?: string) => `Art. 6 1 letter-${one} ${two ? `letter-${two}` : ""}`,
        )
        .match(
          /letter-\w|\d+|%|\bEUR\b|§|UStG|\bStripe\b|Amazon SES|Amazon Web Services|Frankfurt|Dublin|\bUSA\b|BayLDA|iPhone|iPadOS|iPad|iOS|Dungeon Run|Casting Hall|Old Foundry|Firefox|Safari|Chrome\b|Chromium|Edge|WebGL|HTTPS|WebSockets|UDP|TCP|on\.aws|DerSchweigert|Warrior|Cleric|Ranger|\bCrypt\b|Mossworks|Icehouse|Old Clapper|Mother Morel|Hoarfrost Hog|Lantern King/gi,
        )
        ?.map((fact) => fact.toLowerCase())
        .sort() ?? [];

    it("has every section, picture, link and row, in the same order", () => {
      expect(tags(page)).toEqual(tags(other));
    });

    it("has a text for each text, with the same numbers and names in it", () => {
      const [de, en] = [blocks(page), blocks(other)];
      expect(de).toHaveLength(en.length);
      de.forEach((text, i) => {
        expect(facts(text), `${en[i]} | ${text}`).toEqual(facts(en[i]!));
      });
    });

    it("has nothing left in English", () => {
      // Names and what is the same in both languages.
      const same =
        /^(Wickwardens|Browser|Tracking|Hosting|Installation|Chat|Proxy:|Download:|Quests|Warrior|Cleric|Ranger|Battlemage|Rogue|Old Clapper|Mother Morel|Hoarfrost Hog|Mudlings|Puffcaps|Boulderbacks|Bramblets|Bogbellies|Stumphorns|Frostlings|Rime Spitters|Snowrollers|Amazon Web Services\.|[\d ]+(EUR)?|[,.])$/;
      const [de, en] = [blocks(page), blocks(other)];
      for (const [i, text] of de.entries()) if (!same.test(text)) expect(text).not.toBe(en[i]);
      expect(words(page)).not.toMatch(/\b(the|and|with|your|you)\b/);
      for (const text of all(read(page), /(?:alt|aria-label|content)="([^"]+)"/g))
        expect(text).not.toMatch(/\b(the|and|with|your|you)\b/);
    });

    it("names its language and the page in the other", () => {
      const address = (file: string): string =>
        `https://wickwardens.com/${file.replace("index.html", "")}`;
      for (const [file, lang] of [
        [page, "de"],
        [other, "en"],
      ] as const) {
        const html = read(file);
        expect(html).toContain(`<html lang="${lang}">`);
        for (const [name, target] of [
          ["en", other],
          ["de", page],
          ["x-default", other],
        ])
          expect(html).toContain(
            `<link rel="alternate" hreflang="${name}" href="${address(target!)}" />`,
          );
        const menu = html.match(/<nav aria-label="Men[uü]">([\s\S]*?)<\/nav>/)![1]!;
        const [link = ""] = all(menu, /<a href="([^"]+)" lang="\w+" hreflang/g);
        const there = lang === "de" ? other : page;
        expect(
          fromRoot(file, link)
            .replace(/(^\.|\/)$/, "$1/index.html")
            .replace("//", "/"),
        ).toBe(there === "index.html" ? "./index.html" : there);
        // By choice only.
        expect(html).not.toContain("navigator.language");
      }
    });
  },
);

describe("the pages of the app", () => {
  const WRITE = "mailto:info@wickwardens.com";

  it("are help and privacy, in both languages", () => {
    expect(appPages.sort()).toEqual(
      ["app-privacy.html", "app-support.html"].flatMap((file) => [file, `de/${file}`]).sort(),
    );
  });

  // The app links to them, and it neither names nor links the team sessions (docs/04-monetization.md).
  it.each(appPages)("%s leads to no page of the team product and does not speak of it", (page) => {
    for (const link of all(read(page), /<a\b[^>]*?href="([^"]+)"/g))
      expect(ofTheApp(link) || link === WRITE || link.startsWith("https://"), link).toBe(true);
    expect(read(page)).not.toMatch(/\b(team|session|book(ing)?|trial|buchen|Teamleitung)\b/i);
  });

  it.each(appPages)("%s says who is behind it, and is not listed before the app is out", (page) => {
    const html = read(page);
    expect(html).toContain("DerSchweigert");
    expect(html).toContain('href="https://derschweigert.de/impressum"');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toContain(`<link rel="canonical" href="https://wickwardens.com/${page}" />`);
  });

  it.each(appPages.filter((page) => page.includes("support")))("%s gives our address", (page) => {
    expect(read(page)).toContain(`<a href="${WRITE}">info@wickwardens.com</a>`);
  });

  it("warn of flashing lights in the owner's words", () => {
    const [warning, warnung] = [CONTROLS, KONTROLLEN].map(
      (text) => text.match(/(?:The game contains|Das Spiel enthält) .*$/)![0],
    );
    expect(words("app-support.html")).toContain(warning);
    expect(words("de/app-support.html")).toContain(warnung);
  });
});

describe("the German website", () => {
  it("states the conditions of cancelling, the details closed", () => {
    const html = read("de/index.html").replaceAll("&nbsp;", " ");
    const from = html.indexOf('id="cancelling"');
    const [open = "", closed = ""] = html
      .slice(from, html.indexOf("</details>", from))
      .replace(/\s+/g, " ")
      .split(/<details class="\w+">/);
    for (const text of STUFEN) expect(open).toContain(text);
    for (const text of EINZELHEITEN) {
      expect(closed).toContain(text);
      expect(open).not.toContain(text);
    }
  });

  it("answers for accessibility and warns of flashing lights as the English page does", () => {
    const html = read("de/index.html").replace(/\s+/g, " ").replaceAll("&shy;", "");
    expect(html).toContain(`<dt>Barrierefreiheit</dt> <dd> ${KONTROLLEN} </dd>`);
  });

  it("says that account, booking and mails are in English where one asks for them", () => {
    const html = read("de/index.html").replace(/\s+/g, " ");
    for (const id of ["price", "start"]) {
      const from = html.indexOf(`id="${id}"`);
      const section = html.slice(from, html.indexOf("</section>", from));
      expect(section, id).toMatch(/Kontoseite, Buchung und (unsere )?E-Mails sind auf Englisch/);
    }
  });

  it("is answered at its address with the slash (S3 has no index pages below the root)", () => {
    const script = readFileSync(join(SITE, "../../infra/aws/publish.sh"), "utf8");
    const folders = all(script, /for folder in ([^;]+); do\s+aws s3api put-object/g)[0]!;
    expect(folders.split(" ")).toEqual(expect.arrayContaining(["de", "play", "playphone"]));
  });
});
