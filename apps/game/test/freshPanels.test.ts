import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FreshPanels, PANELS } from "../src/freshPanels";

/** A panel, and `wait` for the moment after which it is ready. */
function opened() {
  const panels = new FreshPanels<string>();
  const waiting: (() => void)[] = [];
  const marks: boolean[] = [];
  const show = (look: string | undefined): void =>
    panels.shows(
      "camp",
      look,
      (then) => waiting.push(then),
      (fresh) => marks.push(fresh),
    );
  const wait = (): void => waiting.splice(0).forEach((then) => then());
  const tap = (): boolean => {
    panels.press();
    return panels.takes("camp");
  };
  return { panels, marks, show, wait, tap };
}

describe("a panel that opens under a finger", () => {
  it("takes no tap at first, and one a moment later", () => {
    const { marks, show, wait, tap } = opened();
    show("");
    expect(tap()).toBe(false);
    wait();
    expect(tap()).toBe(true);
    expect(marks).toEqual([true, false]);
  });

  it("takes no press that began before it was ready, however long it lasts", () => {
    const { panels, show, wait } = opened();
    panels.press();
    show("");
    wait();
    expect(panels.takes("camp")).toBe(false);
  });

  it("begins anew when other buttons come under the finger, not when it stays the same", () => {
    const { show, wait, tap } = opened();
    show("");
    wait();
    show("");
    expect(tap()).toBe(true);
    show("chosen");
    expect(tap()).toBe(false);
    wait();
    expect(tap()).toBe(true);
  });

  it("does not become ready by the wait of an earlier opening", () => {
    const { show, wait, tap } = opened();
    show("");
    show(undefined);
    wait();
    expect(tap()).toBe(false);
  });
});

describe("the intro, the page that says what to do and the first minute", () => {
  it("are there from the start: a panel made later would never take a press", () => {
    expect(PANELS.split(", ")).toEqual(
      expect.arrayContaining(["#prologue", "#welcome", "#practice"]),
    );
    for (const app of ["game", "solo"]) {
      const html = readFileSync(new URL(`../../${app}/index.html`, import.meta.url), "utf8");
      expect(html, app).toContain('id="welcome"');
      expect(html, app).toContain('id="prologue"');
      expect(html, app).toContain('id="practice"');
    }
  });
});
