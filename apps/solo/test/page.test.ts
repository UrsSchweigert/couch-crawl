/// <reference types="node" />
/**
 * The app's page has the parts of the game's page that are not of a session. A new part of the game's
 * page fails here until it is in the app's as well, or named as one of a session.
 */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { at } from "./built";

/** Only a session has them, or a page that is reached by a link. */
const OF_SESSIONS = [
  ...["#host", "#left", "#chat-open", "#mic", "#calls", "#guide", "#guide-open", "#chat"],
  ...["#stand-in", "#idle", "#mercy", "#pictures", "p.pictures", "#trouble", "#waiting"],
  ...["#no-link", "#unable", "#join", "#phone", "#briefing"],
];
/** The start screen, which the phone page has too. */
const START = ["#phone-start", "#turn"];
/** What only the app has: the title, what is read and set before a game, and the purchase. */
const OF_THE_APP = [...START, "#title", "#leaf", "#unlock"];
/** A new run begins at the top in the app, and it has the title to go back to. */
const FLOOR_CHOICE = [
  "#phone-start > fieldset",
  "#phone-start > fieldset > legend",
  "#phone-start > fieldset > div.floor",
];
/** And what only the app's has. */
const HARD_CHOICE = [
  "#phone-start > fieldset",
  "#phone-start > fieldset > legend",
  "#phone-start > fieldset > div.hard",
];

/** Every element as "place > in > the tree", by id, else by tag and class; without the `skipped`. */
function outline(html: string, skipped: readonly string[]): string[] {
  const body = /<body>([\s\S]*)<\/body>/.exec(html)![1]!.replace(/<!--[\s\S]*?-->/g, "");
  const path: string[] = [];
  const all: string[] = [];
  for (const [, end, tag, attributes] of body.matchAll(/<(\/?)([a-z][a-z\d]*)([^>]*)>/g)) {
    if (end) {
      path.pop();
      continue;
    }
    const of = (name: string): string | undefined =>
      new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes!)?.[1];
    const id = of("id");
    path.push(id ? `#${id}` : [tag, ...(of("class")?.split(" ") ?? [])].join("."));
    if (tag !== "script" && !path.some((part) => skipped.includes(part)))
      all.push(path.join(" > "));
    if (["img", "input", "br", "meta", "link"].includes(tag!)) path.pop();
  }
  return all;
}

const read = (file: string): string => readFileSync(at(file), "utf8");

it("has every part of the game's page but those of a session", () => {
  const game = outline(read("../game/index.html"), OF_SESSIONS);
  expect(game).toContain("#camp > div.barrow > div.wares");
  // The pause makes its own inside (pauseView.ts); a class is for a page without scripts.
  const plain = game
    .filter((part) => !part.startsWith("#help > "))
    .map((part) => part.replace(".unscripted", ""));
  expect(outline(read("index.html"), OF_THE_APP)).toEqual(plain);
});

it("has the phone page's start screen with the difficulty in place of the floor", () => {
  const start = (file: string): string[] =>
    outline(read(file), []).filter((part) => START.some((id) => part.startsWith(id)));
  const page = start("../game/playphone.html");
  const at = page.indexOf(FLOOR_CHOICE[2]!) - 2;
  expect(page.splice(at, 3)).toEqual(FLOOR_CHOICE);
  const app = start("index.html");
  expect(app).not.toContain(FLOOR_CHOICE[2]);
  expect(page).not.toContain(HARD_CHOICE[2]);
  expect(app.splice(app.indexOf(HARD_CHOICE[2]!) - 2, 3)).toEqual(HARD_CHOICE);
  expect(app.filter((part) => part !== "#phone-start > button.leads-back")).toEqual(page);
  expect(app.length).toBeGreaterThan(8);
});
