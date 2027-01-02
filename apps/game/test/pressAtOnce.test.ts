import { describe, expect, it } from "vitest";
import { isEcho, press, type Pressed } from "../src/pressAtOnce";

/** Something inside of what these selectors name, and how often it was clicked. */
function inside(...names: string[]) {
  let clicks = 0;
  const target: Pressed = {
    closest: (selector) =>
      selector.split(", ").some((one) => names.includes(one)) ? target : null,
    click: () => void clicks++,
  };
  return { target, clicks: () => clicks };
}
const ALL = [
  ...["#help-hint", "#map-open", "#help .close", "#story"],
  ...["#deed button", "#practice button", "#quests button"],
];

describe("a button that works beside a held stick", () => {
  it.each(ALL)("%s: with the press, and not once more with the click after it", (name) => {
    const { target, clicks } = inside(name);
    press(target);
    expect(clicks()).toBe(1);
    expect(isEcho(target, 1)).toBe(true);
    // Its own click, and that of a screen reader, go through.
    expect(isEcho(target, 0)).toBe(false);
  });

  it.each(["#deed button", "#practice button"])("%s waits in a panel just opened", (name) => {
    const { target, clicks } = inside(name, "[data-fresh]");
    press(target);
    expect(clicks()).toBe(0);
  });

  it("leaves a quest in the pause to the browser: the press may begin a swipe", () => {
    const { target, clicks } = inside("#quests button", "#help #quests button");
    press(target);
    expect(clicks()).toBe(0);
    expect(isEcho(target, 1)).toBe(false);
  });

  it("leaves everything else to the browser", () => {
    const { target, clicks } = inside("#camp button");
    press(target);
    expect(clicks()).toBe(0);
    expect(isEcho(target, 1)).toBe(false);
  });
});
