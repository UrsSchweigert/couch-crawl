/// <reference types="node" />
/**
 * A browser that cannot run the game says so before a name is typed, a tablet hears first that a
 * computer is better, and the browser of this test can draw the game at all.
 */
import { expect, test, type Page } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";
const LINK = `${GAME}/?online`;

/** What the page loads of the game itself. */
function gameFiles(page: Page): string[] {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  return new Proxy(asked, {
    get: (all, key) =>
      Reflect.get(
        all.filter((url) => /phaser|\/src\/main\.ts|\/sessions/.test(url)),
        key,
      ) as unknown,
  });
}

/** For looking at the pages: `SHOTS=<folder>`. */
async function shot(page: Page, name: string): Promise<void> {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
}

const noWebGL = (): void => {
  const real = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown;
  HTMLCanvasElement.prototype.getContext = function (this: unknown, kind: string, ...rest: []) {
    return /webgl/.test(kind) ? null : real.call(this, kind, ...rest);
  } as never;
};
const noHas = (): void => {
  const real = CSS.supports.bind(CSS) as (...args: string[]) => boolean;
  CSS.supports = (...args: string[]) => !args[0]!.includes(":has") && real(...args);
};
const noTimeout = (): void => void delete (AbortSignal as { timeout?: unknown }).timeout;

test("this browser draws the game", async ({ page, browserName }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${LINK}&lights=off`);
  const chip = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const names = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  });
  // For the log of CI, where this is the first thing to know.
  console.log(`${browserName} ${page.context().browser()!.version()} draws with: ${chip}`);
  await expect(page.locator("#unable")).toBeHidden();
  await expect(page.locator("#join")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(1);
  expect(errors).toEqual([]);
});

/** Several players share one screen here. A browser may stop drawing a window that others hide. */
test("a page behind another window is still drawn", async ({ browser }) => {
  const behind = await (
    await browser.newContext({ viewport: { width: 600, height: 400 } })
  ).newPage();
  await behind.goto("about:blank");
  const above = await (
    await browser.newContext({ viewport: { width: 1440, height: 900 } })
  ).newPage();
  await above.goto("about:blank");
  const drawn = await behind.evaluate(
    () =>
      new Promise<number>((done) => {
        let count = 0;
        const next = (): void => void requestAnimationFrame(() => (count++, next()));
        next();
        setTimeout(() => done(count), 3000);
      }),
  );
  expect(drawn).toBeGreaterThan(10);
  for (const page of [behind, above]) await page.context().close();
});

for (const [lack, take, words] of [
  ["WebGL", noWebGL, "allow WebGL"],
  ["the look of the page", noHas, "Update it"],
  ["a call the game makes", noTimeout, "Update it"],
] as const) {
  test(`a browser without ${lack} says so before a name is typed`, async ({ browser }) => {
    const viewport = { width: 1280, height: 720 };
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    await context.addInitScript(take);
    const page = await context.newPage();
    const loaded = gameFiles(page);
    await page.goto(LINK);
    const panel = page.locator("#unable");
    await expect(panel.locator("h1")).toHaveText("This browser cannot run the game");
    await expect(panel).toContainText("a current Chrome or Edge on a laptop or desktop computer");
    // `innerText`: only what can be seen.
    expect(await panel.innerText()).toContain(words);
    await expect(panel.locator(".old, .webgl").filter({ visible: true })).toHaveCount(1);
    await expect(panel.locator("input")).toHaveValue(LINK);
    await shot(page, `unable-${lack.replaceAll(" ", "-")}`);
    await panel.getByRole("button", { name: "Copy the link" }).click();
    await expect(panel.locator(".note")).toContainText(/Copied|Copy the selected link/);
    const again = panel.getByRole("button", { name: "Reload" });
    if (lack === "WebGL") {
      await Promise.all([page.waitForEvent("load"), again.click()]);
      await expect(panel).toBeVisible();
    } else await expect(again).toBeHidden();
    await expect(page.locator("#join")).toBeHidden();
    await expect(page.locator("#loading")).toBeHidden();
    await expect(page.locator("#help-hint")).toBeHidden();
    expect([...loaded]).toEqual([]);
    await context.close();
  });
}

test("a browser too old for the game's code is told all the same", async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(noTimeout);
  const page = await context.newPage();
  // As if it could not read a word of it.
  await page.route("**/src/entry.ts*", (route) => route.abort());
  await page.goto(LINK);
  await expect(page.locator("#unable")).toBeVisible();
  await context.close();
});

test("a tablet hears first that a computer is better, and can go on", async ({ browser }) => {
  for (const [way, viewport] of [
    ["upright", { width: 820, height: 1180 }],
    ["sideways", { width: 1180, height: 820 }],
  ] as const) {
    const context = await browser.newContext({
      ...{ viewport, screen: viewport, deviceScaleFactor: 2, hasTouch: true },
      userAgent:
        "Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const loaded = gameFiles(page);
    await page.goto(LINK);
    const notice = page.locator("#phone");
    await expect(notice.locator("h1")).toHaveText("Open this on your computer");
    const words = await notice.innerText();
    expect(words).toContain("to play well you need a computer");
    expect(words).toContain("run your session from this tablet");
    expect(words).not.toContain("phone");
    await expect(page.locator("#join")).toBeHidden();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide).toBeLessThanOrEqual(0);
    await shot(page, `tablet-${way}`);
    expect([...loaded]).toEqual([]);

    await notice.getByRole("button", { name: "Play on this tablet anyway" }).tap();
    await expect(page.locator("#join")).toBeVisible();
    await expect(notice).toBeHidden();
    await shot(page, `tablet-${way}-join`);
    // A reload of the same tab does not ask again.
    await page.reload();
    await expect(page.locator("#join")).toBeVisible();
    await expect(notice).toBeHidden();
    expect(errors).toEqual([]);
    await context.close();
  }
});
