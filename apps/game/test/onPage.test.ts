import { describe, expect, it } from "vitest";
import { hide, inPixels, style, write } from "../src/onPage";

/** Counts how often something is written to it. */
function counted<T extends object>(target: T): { target: T; writes: () => number } {
  let writes = 0;
  const proxy = new Proxy(target, {
    set(on, key, value) {
      writes++;
      return Reflect.set(on, key, value);
    },
  });
  return { target: proxy, writes: () => writes };
}

describe("writing to the page", () => {
  it("writes a text or hides only when that changes something", () => {
    const { target, writes } = counted({ textContent: "" as string | null, hidden: false });
    write(target, "Grit 65");
    write(target, "Grit 65");
    hide(target, true);
    hide(target, true);
    expect(target).toEqual({ textContent: "Grit 65", hidden: true });
    expect(writes()).toBe(2);
    write(target, "Grit 66");
    expect(target.textContent).toBe("Grit 66");
  });

  it("writes a style once, however the browser would give it back", () => {
    const set: string[] = [];
    const element = {
      style: {
        setProperty: (name: string, value: string | null) => void set.push(`${name}: ${value}`),
      },
    };
    for (const color of ["#ffffff", "#ffffff", "#000000"])
      style(element, "background-color", color);
    style(element, "width", "10%");
    expect(set).toEqual(["background-color: #ffffff", "background-color: #000000", "width: 10%"]);
  });

  it("rounds to whole pixels of the screen, and keeps empty and full", () => {
    expect(inPixels(0, 75, 2)).toBe(0);
    expect(inPixels(1, 75, 2)).toBe(1);
    expect(inPixels(0.5, 75, 2) * 150).toBeCloseTo(75);
    expect(inPixels(0.5001, 75, 2)).toBe(inPixels(0.5, 75, 2));
    expect(inPixels(0.51, 75, 2)).not.toBe(inPixels(0.5, 75, 2));
    expect(inPixels(0.4, 0, 1)).toBe(0);
  });
});
