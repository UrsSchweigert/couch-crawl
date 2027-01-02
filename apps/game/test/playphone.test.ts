/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fillWith } from "../src/frameSize";
import { halfFrames } from "../src/halfPages";
import { USUAL, addressWith, choiceIn, soloAddress } from "../src/phoneChoice";
import { phoneScreen } from "../src/pixelScale";
import { SKILL_TEXT, STEP_TOUCH, TIP_TEXT } from "../src/storyText";
import { TOUCH, forFingers } from "../src/touch";

const read = (file: string): string => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const PAGE = "https://wickwardens.com/playphone/";

describe("what is chosen before a game on a phone", () => {
  it("is a Warrior with two healers on the first floor unless said otherwise", () => {
    expect(USUAL).toEqual({ heroClass: "warrior", healers: 2, floor: 1, hard: false });
    expect(choiceIn(PAGE)).toEqual(USUAL);
    expect(choiceIn(`${PAGE}?class=bard&healers=9&floor=0`)).toEqual(USUAL);
    expect(choiceIn(`${PAGE}?healers=&floor=2.5`)).toEqual(USUAL);
  });

  it("comes back from the address, no healers too", () => {
    const choice = { heroClass: "ranger", healers: 0, floor: 10, hard: true } as const;
    expect(choiceIn(addressWith(PAGE, choice))).toEqual(choice);
    // And goes from it again.
    const easier = { ...choice, hard: false };
    expect(choiceIn(addressWith(addressWith(PAGE, choice), easier))).toEqual(easier);
  });

  it("never joins a session, whatever the address says", () => {
    const address = addressWith(`${PAGE}?code=AB12&online&stats#key=secret`, USUAL);
    expect(address).toBe(`${PAGE}?stats=&class=warrior&healers=2&floor=1`);
    expect(soloAddress(`${PAGE}?online&code=AB12&watch#key`)).toBe(PAGE);
  });
});

describe("the phone page", () => {
  const html = read("playphone.html");

  it("asks not to be listed, and does not zoom", () => {
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).toMatch(/user-scalable=no, viewport-fit=cover/);
  });

  it("takes its body from the game's page, which is another one", () => {
    expect(html).toMatch(/<!-- the game: .*-->/);
    expect(html).toContain('class="playphone"');
    expect(read("index.html")).not.toMatch(/playphone/);
    expect(TOUCH).toBe(false);
  });

  it("is linked from nowhere on the website", () => {
    for (const page of ["index.html", "story.html", "de/index.html", "de/story.html"])
      expect(read(`../site/${page}`), page).not.toContain("playphone");
  });
});

describe("what texts say to fingers", () => {
  const files = ["stairs", "shrineText", "villageText", "placeText", "plight"].map(
    (name) => `src/${name}.ts`,
  );
  const german = ["stairs", "shrines", "village"].map((name) => `src/german/${name}.ts`);
  const texts = [...files, ...german].flatMap((file) =>
    [...read(file).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map(([, text]) => text!),
  );
  const KEYS = /\{(use|potion|skill\d|attack|close|help)\}/;

  it.each(texts.filter((text) => KEYS.test(text) || /\bclick\b|\bklick/i.test(text)))(
    "%s: no key and no click",
    (text) => {
      const said = forFingers(text);
      expect(said).not.toMatch(KEYS);
      expect(said).not.toMatch(/click|klick|drück|press /i);
    },
  );

  it("leaves other braces to who fills them", () => {
    expect(forFingers("{name}: {offer} ({nth} of {of}. {use} or click: again)")).toBe(
      "{name}: {offer} ({nth} of {of}. tap: again)",
    );
    expect(forFingers("Close ({close})")).toBe("Close");
  });
});

describe("the first minute for thumbs", () => {
  it.each(Object.values(STEP_TOUCH))("%s: no key and no click", (text) => {
    expect(text).not.toMatch(/\{(?!hand)|click|press /i);
  });

  it("says the same of every skill and of the potion, with the window for the key", () => {
    for (const text of Object.values(SKILL_TEXT).flat()) {
      const [, what] = text.split(": ");
      expect(forFingers(text)).toBe(`Tap the glowing window: ${what}`);
    }
    expect(forFingers(TIP_TEXT.potion)).toBe("Hurt? Tap the flask to drink a potion.");
    expect(forFingers(TIP_TEXT.revive)).toBe(TIP_TEXT.revive);
  });
});

describe("the room on a phone", () => {
  it("is as wide as the phone, however it is held as the game starts", () => {
    expect(phoneScreen(844, 390)).toEqual({ width: 1168, height: 540 });
    expect(phoneScreen(390, 844)).toEqual(phoneScreen(844, 390));
    // Not beyond what makes sense.
    expect(phoneScreen(640, 480).width).toBe(960);
    expect(phoneScreen(2000, 390).width).toBe(1404);
  });

  it("shows more of the room on a tablet, which is less wide", () => {
    expect(phoneScreen(1180, 820)).toEqual({ width: 1008, height: 700 });
    expect(phoneScreen(768, 1024)).toEqual({ width: 934, height: 700 });
    expect(phoneScreen(700, 700).width).toBe(934);
    // The largest phones are none.
    expect(phoneScreen(956, 440).height).toBe(540);
  });

  it("has the shape of the window in the app, whatever that is", () => {
    // Nearly square, and less wide than a phone: as wide as before, and more of the room above and below.
    expect(phoneScreen(800, 760, true)).toEqual({ width: 934, height: 886 });
    expect(phoneScreen(600, 500, true)).toEqual({ width: 960, height: 800 });
    // Low and wide: more of it at the sides.
    expect(phoneScreen(1376, 420, true)).toEqual({ width: 1770, height: 540 });
    // A phone or tablet with the whole screen is as on the phone page.
    for (const [width, height] of [
      [667, 375],
      [844, 390],
      [956, 440],
      [1133, 744],
      [1376, 1032],
    ] as const)
      expect(phoneScreen(width, height, true)).toEqual(phoneScreen(width, height));
  });

  it("fills the window, or as much of it as its shape allows", () => {
    expect(fillWith(800, 400, 2)).toMatchObject({ x: 0, y: 0, width: 800, height: 400 });
    expect(fillWith(800, 300, 2)).toMatchObject({ x: 100, y: 0, width: 600, height: 300 });
    expect(fillWith(800, 400, 2).around).toBe("none");
  });
});

it("halves the frames of a page and leaves the rest of them", () => {
  const box = { x: 560, y: 770, w: 117, h: 104 };
  const page = {
    frames: { a: { frame: box, sourceSize: { w: 640, h: 640 }, trimmed: true, under: ["a1"] } },
  };
  expect(halfFrames(page)).toEqual({
    frames: {
      a: {
        frame: { x: 280, y: 385, w: 58.5, h: 52 },
        sourceSize: { w: 320, h: 320 },
        trimmed: true,
        under: ["a1"],
      },
    },
  });
});
