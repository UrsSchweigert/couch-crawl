/// <reference types="node" />
/** The page that measures the game begins by itself, and a session shows frame times if asked to. */
import { expect, test } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";

test("?measure begins by itself, sends nothing and keeps nothing", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") sent.push(request.url());
  });
  await page.goto(`${GAME}/?measure`);
  const panel = page.locator("#measure");
  await expect(panel).toContainText("Measuring the game on this computer");
  await expect(panel).toContainText("Floor 1, lights on");
  // The first of the six parts is through, and the fight has begun anew with it. Both are looked at
  // in the page, at each frame: asked from outside, a slow machine has played on by the answer.
  await page.waitForFunction(
    () => {
      const scene = (window as Window & { couchScene?: { world: { tick: number } } }).couchScene;
      const words = document.querySelector("#measure")?.textContent ?? "";
      return words.includes("Floor 1, lights off") && scene!.world.tick < 200;
    },
    undefined,
    { polling: "raf", timeout: 120_000 },
  );
  // Its options would change what is measured.
  await expect(page.locator("#hints")).toBeHidden();
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test("?measure=why switches off one thing after another", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${GAME}/?measure=why`);
  const panel = page.locator("#measure");
  await expect(panel).toContainText(/1 of \d+: Nothing changed/);
  await expect(panel).toContainText(/2 of \d+: Lights off/, { timeout: 120_000 });
  await expect(panel).toContainText(/3 of \d+: 4 lights at most/);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test("?measure=hall measures the hall of all four bosses", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${GAME}/?measure=hall`);
  await expect(page.locator("#measure")).toContainText("Floor 13, lights on");
  await expect(page.locator("#boss li")).toHaveCount(4, { timeout: 60_000 });
  // One after the other is lit before it attacks.
  await expect(page.locator("#boss li.next")).toHaveCount(1, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test("&figures shows frame times in a session, and only then", async ({ browser }) => {
  const ada = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  ada.on("pageerror", (error) => errors.push(error.message));
  await ada.goto(`${GAME}/?online&floor=7&figures&lights=off`);
  await ada.locator("#join input[name=name]").fill("Ada");
  await ada.locator("#join input[name=name]").press("Enter");
  const host = ada.locator("#host");
  await host.locator("summary").click();
  await host.getByRole("button", { name: "Start" }).click();
  await expect(ada.locator("#figures")).toContainText(/Floor 7, lights off: mean \d+\.\d ms/);

  const bo = await (await browser.newContext()).newPage();
  const url = new URL(ada.url());
  url.searchParams.delete("figures");
  await bo.goto(url.href);
  await expect(bo.locator("#join")).toBeVisible();
  await expect(bo.locator("#figures")).toHaveCount(0);
  if (process.env.SHOTS) {
    await ada.setViewportSize({ width: 1536, height: 730 });
    await ada.waitForTimeout(8000);
    await ada.screenshot({ path: `${process.env.SHOTS}/4-session-figures.png` });
  }
  expect(errors).toEqual([]);
  await Promise.all(browser.contexts().map((context) => context.close()));
});
