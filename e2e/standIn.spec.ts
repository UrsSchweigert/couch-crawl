/// <reference types="node" />
/** The team lead lets a bot play for somebody, who comes back with a key, the button or the lead. */
import { expect, test, type Page } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";

/** The part of the game's netcode this test reads. */
interface Net {
  slot: number;
  roster: { slot: number; bot: boolean }[];
  view(): { x: number; y: number } | undefined;
}
type Seen = Window & { couchNet?: Net };

const place = (page: Page): Promise<{ x: number; y: number }> =>
  page.evaluate(() => (window as Seen).couchNet!.view()!);
/** Whether a bot plays for the player in this slot, as this page knows it. */
const bot = (page: Page, slot: number): Promise<boolean | undefined> =>
  page.evaluate((s) => (window as Seen).couchNet!.roster.find((p) => p.slot === s)?.bot, slot);

async function join(page: Page, url: string, name: string): Promise<void> {
  await page.goto(url);
  await page.locator("#join input[name=name]").fill(name);
  await page.locator("#join input[name=name]").press("Enter");
  await expect
    .poll(() => page.evaluate(() => (window as Seen).couchNet?.view() !== undefined))
    .toBe(true);
}

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("a bot stands in for a player", async ({ browser }) => {
  const errors: string[] = [];
  const open = async (viewport: { width: number; height: number }): Promise<Page> => {
    const page = await (await browser.newContext({ viewport })).newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  };
  const size = { width: 1440, height: 900 };
  const [ada, bo] = [await open(size), await open(size)];
  /** How often the controls have heard how the party does. */
  let news = 0;
  ada.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => {
      if (typeof payload === "string" && payload.includes('"type":"lead"')) news++;
    }),
  );
  await join(ada, `${GAME}/?online&lights=off`, "Ada");
  await join(bo, `${ada.url()}&lights=off`, "Bo");
  // Ada leads the session from the controls beside her game.
  await ada.locator("#host summary").click();
  const row = ada.locator("#host li").nth(1);
  const panel = bo.locator("#stand-in");
  const letBot = async (): Promise<void> => {
    await row.getByRole("button", { name: "Let a bot play" }).click();
    await expect(panel).toBeVisible();
    await expect(row).toContainText("(a bot plays)");
    await expect(ada.locator("#party .bot")).toContainText("Bo");
    expect(await bot(ada, 1)).toBe(true);
  };
  await expect(panel).toBeHidden();

  // It follows Ada, while nobody touches Bo's computer.
  await letBot();
  // The controls are not drawn anew by each of those: a button stays the one it was.
  const stop = row.getByRole("button", { name: "Stop the bot" });
  await stop.evaluate((node) => (node.dataset.same = "yes"));
  const heard = news;
  await ada.locator("#game canvas").click({ position: { x: 300, y: 300 } });
  await ada.keyboard.down("d");
  await ada.waitForTimeout(3000);
  await ada.keyboard.up("d");
  expect(news).toBeGreaterThan(heard);
  await expect(stop).toHaveAttribute("data-same", "yes");
  await expect
    .poll(async () => {
      const [a, b] = [await place(ada), await place(bo)];
      return Math.hypot(a.x - b.x, a.y - b.y);
    })
    .toBeLessThan(75);

  // A key of the game: the hero is Bo's again, and goes where Bo wants.
  const before = await place(bo);
  await bo.keyboard.down("a");
  await expect(panel).toBeHidden();
  await expect.poll(async () => (await place(bo)).x).not.toBe(before.x);
  await bo.keyboard.up("a");
  await expect.poll(() => bot(ada, 1)).toBe(false);
  await expect(row.getByRole("button", { name: "Let a bot play" })).toBeVisible();

  await letBot();
  await bo.getByRole("button", { name: "I am back" }).click();
  await expect(panel).toBeHidden();
  await expect.poll(() => bot(ada, 1)).toBe(false);

  await letBot();
  await row.getByRole("button", { name: "Stop the bot" }).click();
  await expect(panel).toBeHidden();
  expect(errors).toEqual([]);
});
