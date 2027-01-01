import { afterEach, describe, expect, it } from "vitest";
import { speak } from "../src/language";
import { WELCOME, Welcome, welcomeWords } from "../src/welcomeText";

afterEach(() => speak("en"));

/** The page as somebody has it who has read it already, or not. */
function page(due = true) {
  let kept = 0;
  const welcome = new Welcome(due, () => kept++);
  return { welcome, kept: () => kept };
}

describe("the short page on entering", () => {
  it("is there where the run begins, until somebody has got it", () => {
    const { welcome, kept } = page();
    expect(welcome.frame(undefined, true)).toBe(false);
    for (let t = 0; t < 1000; t++) expect(welcome.frame(0, true)).toBe(true);
    expect(welcome.close()).toBe(true);
    expect([welcome.frame(0, true), kept()]).toEqual([false, 1]);
    // The key that closes it is for others then.
    expect([welcome.close(), kept()]).toEqual([false, 1]);
  });

  it("closes by itself as the party goes down, and does not count as read then", () => {
    const { welcome, kept } = page();
    welcome.frame(0, true);
    expect([welcome.frame(1, false), welcome.frame(0, true), kept()]).toEqual([false, false, 0]);
  });

  it("does not come by itself to who has read it, or who joins further down", () => {
    expect(page(false).welcome.frame(0, true)).toBe(false);
    const { welcome } = page();
    expect([welcome.frame(4, false), welcome.frame(5, false)]).toEqual([false, false]);
  });

  it("is still due if the party went down while the intro was there", () => {
    const { welcome } = page();
    expect([welcome.frame(0, true, true), welcome.open]).toEqual([false, false]);
    expect(welcome.frame(1, false)).toBe(false);
    // In the next run, or back in the yard.
    expect(welcome.frame(0, true)).toBe(true);
    const after = page().welcome;
    after.frame(0, true, true);
    expect(after.frame(0, true)).toBe(true);
  });

  it("can be had again on any floor", () => {
    const { welcome } = page(false);
    welcome.frame(4, false);
    welcome.again(4);
    expect(welcome.frame(4, false)).toBe(true);
    expect(welcome.frame(5, false)).toBe(false);
  });

  it("is short, and speaks the language of the player", () => {
    for (const language of ["en", "de"] as const) {
      speak(language);
      const { title, lines, button } = welcomeWords();
      expect(lines).toHaveLength(WELCOME.lines.length);
      expect([title, ...lines, button].join(" ").split(" ").length).toBeLessThan(80);
    }
  });
});
