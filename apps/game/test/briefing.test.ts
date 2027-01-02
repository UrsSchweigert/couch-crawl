/// <reference types="node" />
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  BRIEFING,
  BUTTONS,
  Briefing,
  PARTS,
  PICTURE,
  PLACES,
  ROLES,
  briefingWords,
  type BriefingState,
} from "../src/briefingText";
import { LOOKS } from "../src/hudState";
import { say } from "../src/keymap";
import { speak } from "../src/language";
import { Prologue, type PrologueState } from "../src/prologueText";
import { Voice } from "../src/voice";
import { micLabel } from "../src/voiceView";

afterEach(() => speak("en"));

const yard: BriefingState = {
  run: 7,
  level: 0,
  lobby: false,
  due: true,
  covered: false,
  busy: false,
};
const story: BriefingState = { ...yard, due: false };
const below: BriefingState = { ...yard, level: 1, due: false };

function pages(kept = "") {
  const store = { kept };
  return { store, briefing: new Briefing(kept, (now) => (store.kept = now)) };
}

describe("the two pages after the story", () => {
  it("come after it, one after the other, until they are closed", () => {
    const { briefing } = pages();
    expect(briefing.frame(undefined)).toBeUndefined();
    expect([briefing.frame(story), briefing.open]).toEqual([undefined, false]);
    expect(briefing.frame(yard)).toBe("screen");
    for (let t = 0; t < 1000; t++) expect(briefing.frame(yard)).toBe("screen");
    expect(briefing.next()).toBe(true);
    expect(briefing.frame(yard)).toBe("classes");
    briefing.back();
    expect(briefing.frame(yard)).toBe("screen");
    briefing.next();
    expect(briefing.next()).toBe(true);
    expect([briefing.frame(yard), briefing.open]).toEqual([undefined, false]);
    // The key that closes them is for others then.
    expect(briefing.next()).toBe(false);
    // The next run tells the story again, but who has closed them knows where they are.
    expect(briefing.frame({ ...story, run: 8 })).toBeUndefined();
    expect([briefing.frame({ ...yard, run: 8 }), briefing.open]).toEqual([undefined, false]);
    briefing.again("screen");
    expect(briefing.frame({ ...yard, run: 8 })).toBe("screen");
  });

  it("are both gone with one press, and as the party goes down", () => {
    const skipped = pages().briefing;
    skipped.frame(yard);
    skipped.skip();
    expect([skipped.open, skipped.frame(yard)]).toEqual([false, undefined]);
    const left = pages().briefing;
    left.frame(yard);
    expect([left.frame(below), left.open]).toEqual([undefined, false]);
    // Nor when they come up again, but in the next run: nobody has closed them.
    expect(left.frame(yard)).toBeUndefined();
    expect(left.frame({ ...yard, run: 8 })).toBe("screen");
  });

  it("stay closed for good when somebody leaves a floor with one from the help", () => {
    const { briefing, store } = pages("closed");
    briefing.frame(yard);
    briefing.again("classes");
    expect(briefing.frame(yard)).toBe("classes");
    briefing.frame(below);
    expect([store.kept, briefing.open]).toEqual(["closed", false]);
  });

  it("do not come to who joins further down, but after the story when they come up", () => {
    const { briefing } = pages();
    expect([briefing.frame(below), briefing.open]).toEqual([undefined, false]);
    expect(briefing.frame(yard)).toBe("screen");
  });

  it("are read in the lobby for the run that begins there", () => {
    const lobby = { ...yard, lobby: true };
    const read = pages();
    read.briefing.frame(lobby);
    read.briefing.skip();
    expect(read.briefing.frame({ ...yard, run: 8 })).toBeUndefined();
    expect(read.store.kept).toBe("closed");
    // The start does not turn the page either.
    const reading = pages().briefing;
    reading.frame(lobby);
    reading.next();
    expect(reading.frame({ ...yard, run: 8 })).toBe("classes");
  });

  it("come again after a reload, unless they were closed", () => {
    const { briefing, store } = pages();
    briefing.frame(yard);
    expect(pages(store.kept).briefing.frame(yard)).toBe("screen");
    briefing.skip();
    expect(pages(store.kept).briefing.frame(yard)).toBeUndefined();
  });

  it("wait behind what covers them, and no key closes them there", () => {
    const { briefing } = pages();
    expect(briefing.frame({ ...yard, covered: true })).toBeUndefined();
    expect([briefing.open, briefing.next()]).toEqual([true, false]);
    expect(briefing.frame(yard)).toBe("screen");
  });

  it("do not come while somebody writes, and stay when somebody begins to", () => {
    const { briefing } = pages();
    const writes = { ...yard, busy: true };
    // What comes after them waits all the same.
    expect([briefing.frame(writes), briefing.open]).toEqual([undefined, true]);
    expect(briefing.frame(yard)).toBe("screen");
    expect(briefing.frame(writes)).toBe("screen");
  });

  it("can be had again on any floor, each of them, until it is left", () => {
    const { briefing } = pages("closed");
    briefing.frame(below);
    briefing.again("classes");
    expect(briefing.frame({ ...below, busy: true })).toBe("classes");
    expect(briefing.next()).toBe(true);
    expect(briefing.frame(below)).toBeUndefined();
    briefing.again("screen");
    expect(briefing.frame(below)).toBe("screen");
    expect(briefing.frame({ ...below, level: 2 })).toBeUndefined();
  });

  it("know from the story when that is over, also after a reload", () => {
    const scene: PrologueState = {
      ...{ run: 7, level: 0, lobby: false, begins: true },
      ...{ covered: false, calm: false, waits: false },
    };
    let kept = "";
    const prologue = new Prologue("", (now) => (kept = now));
    expect(prologue.past).toBe(false);
    prologue.frame(scene, 16);
    expect(prologue.past).toBe(false);
    prologue.close();
    expect(prologue.past).toBe(true);
    const reloaded = new Prologue(kept);
    reloaded.frame(scene, 16);
    expect(reloaded.past).toBe(true);
    reloaded.frame({ ...scene, run: 8 }, 16);
    expect(reloaded.past).toBe(false);
  });
});

describe("what they say", () => {
  it("has a place in the picture and a name for every part", () => {
    expect(PARTS.slice().sort()).toEqual(Object.keys(BRIEFING.screen.parts).sort());
    for (const part of PARTS) {
      const [left, top, width, height] = PLACES[part];
      expect(Math.min(left, top, width, height), part).toBeGreaterThan(0);
      expect(Math.max(left + width, top + height), part).toBeLessThanOrEqual(100);
      expect(part in BUTTONS || part === "party" || part === "map", part).toBe(true);
    }
  });

  it("calls the buttons what stands on them, with their keys", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    for (const part of ["here", "rescue", "help"] as const)
      expect(html).toContain(`data-keys="${BUTTONS[part]}"`);
    // The chat has its name on the button and over the panel, and its key in the field.
    expect(BUTTONS.chat).toBe("Chat ({write})");
    expect(html).toMatch(/<button id="chat-open"[^>]*>Chat<\/button>/);
    expect(html).toContain('data-keys="Press {write} to write"');
    // The microphone's says whether it is on as well.
    const voice = new Voice({ connect: () => new Promise(() => {}), request: () => {} });
    voice.connected = true;
    expect(micLabel(voice)).toBe(say(BUTTONS.mic!).replace("Microphone", "Microphone off"));
  });

  it("calls the classes what the game calls them, in both languages", () => {
    const names = Object.values(LOOKS).map(({ name }) => name);
    expect(names.slice().sort()).toEqual(ROLES.slice().sort());
    for (const language of ["en", "de"] as const) {
      speak(language);
      expect(briefingWords().classes.roles).toHaveLength(ROLES.length);
    }
  });

  it("has a picture of that size, and a small one", () => {
    const file = readFileSync(new URL(`../public/${PICTURE.file}`, import.meta.url));
    expect(file.toString("latin1", 8, 16)).toBe("WEBPVP8 ");
    expect(file.readUInt16LE(26) & 0x3fff).toBe(PICTURE.width);
    expect(file.readUInt16LE(28) & 0x3fff).toBe(PICTURE.height);
    expect(file.length).toBeLessThan(80 * 1024);
  });
});
