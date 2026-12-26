/// <reference types="node" />
/** The party above the game, the chat beside it and the skills below, in the windows of laptops. */
import { expect, test } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";
const WINDOWS = [
  [1072, 588],
  [1280, 600],
  [1366, 588],
  [1366, 650],
  [1536, 730],
  [1366, 759],
  [1366, 760],
  [1920, 1080],
] as const;

test("nothing overlaps around the game, and a card keeps its size", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${GAME}/?floor=2&healers=9&lights=off`);
  await expect(page.locator("#party li")).toHaveCount(10);
  await expect(page.locator("#purse")).toBeVisible();
  for (const [width, height] of WINDOWS) {
    await page.setViewportSize({ width, height });
    await expect(page.locator("body")).toHaveAttribute("data-around", "both");
    // In one go: the next drawn frame may write the cards anew.
    const seen = await page.evaluate(() => {
      const cards = [...document.querySelectorAll<HTMLElement>("#party li")];
      const sizes = () => cards.map((c) => [c.offsetWidth, c.offsetHeight].join(" by "));
      const before = sizes();
      for (const card of cards) {
        card.classList.add("plight");
        card.querySelector("small")!.textContent = "CONFUSED";
        card.querySelector("em")!.textContent = "Rescue needed";
        card.querySelector("div span")!.textContent = "bot, 100 / 100";
      }
      const after = sizes();
      const names = ["#game", "#party li", "#purse", "#bar", "#hints", "#chat"];
      const parts = names.flatMap((name) =>
        [...document.querySelectorAll(name)]
          .filter((e) => e.getClientRects().length > 0)
          .map((e) => ({ name, box: e.getBoundingClientRect() })),
      );
      const wrong: string[] = [];
      parts.forEach(({ name, box: a }, i) => {
        if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight)
          wrong.push(`${name} leaves the window`);
        for (const { name: other, box: b } of parts.slice(i + 1))
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            wrong.push(`${name} and ${other}`);
      });
      for (const word of document.querySelectorAll("#party :is(small, em, span)"))
        if (word.scrollWidth > word.clientWidth && word.clientWidth > 0)
          wrong.push(`cut: ${word.textContent}`);
      const rows = new Set(cards.map((c) => c.offsetTop)).size;
      return { before, after, wrong, rows };
    });
    expect(seen.wrong, `${width} by ${height}`).toEqual([]);
    expect(seen.after).toEqual(seen.before);
    expect(new Set(seen.after).size).toBe(1);
    expect(seen.rows).toBe(2);
  }
  // The class guide is shown on the surface of an online session only: stand in for its text here.
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(page.locator("body")).toHaveClass(/low/);
  const shown = await page.evaluate(() => {
    const guide = document.querySelector<HTMLElement>("#guide")!;
    guide.hidden = false;
    const text = document.createElement("div");
    text.style.height = "600px";
    guide.append(text);
    return guide.clientHeight;
  });
  expect(shown).toBeGreaterThan(160);
  expect(errors).toEqual([]);
});

/** Its size and its number of pixels once chased each other, and the page stayed black. */
test("the game appears at every size on a scaled screen", async ({ browser }) => {
  for (const [scale, size] of [
    [1.5, "large"],
    [1.5, "fill"],
    [1.25, "large"],
    [2, "large"],
  ] as const) {
    const context = await browser.newContext({
      deviceScaleFactor: scale,
      viewport: { width: 1280, height: 720 },
    });
    await context.addInitScript((kept) => localStorage.setItem("cc.size", kept), size);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${GAME}/?floor=0&lights=off`);
    await expect(page.locator("#party li").first()).toBeVisible();
    for (const [width, height] of [[1707, 900], [1440, 900], [1024, 768], ...WINDOWS] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      expect(errors, `${width} by ${height} at ${scale}, ${size}`).toEqual([]);
    }
    await context.close();
  }
});
