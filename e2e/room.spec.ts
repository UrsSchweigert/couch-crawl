/// <reference types="node" />
/** Ten players and the team lead's page play a session against a local server. */
import { expect, test, type Page } from "@playwright/test";

const PLAYERS = 10;

/** The part of the game's netcode this test reads. */
interface Net {
  status: string;
  phase: string;
  roster: unknown[];
  others(): { kind: number }[];
  view(): { x: number; y: number } | undefined;
}

interface Seen {
  status: string;
  phase: string;
  heroes: number;
  enemies: number;
  x: number;
  y: number;
}

/** What the page's netcode knows; the game draws on a canvas, which says nothing. */
const seen = (page: Page): Promise<Seen | undefined> =>
  page.evaluate(() => {
    const net = (window as never as { couchNet?: Net }).couchNet;
    if (!net) return undefined;
    const others = net.others();
    const own = net.view();
    return {
      status: net.status,
      phase: net.phase,
      heroes: net.roster.length,
      // Entity kind 2 is an enemy.
      enemies: others.filter((e) => e.kind === 2).length,
      x: own?.x ?? 0,
      y: own?.y ?? 0,
    };
  });

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("10 players and the lead play a session", async ({ browser }) => {
  const errors: string[] = [];
  const open = async (url: string): Promise<Page> => {
    // Its own context: its own storage, like its own computer.
    const page = await (await browser.newContext()).newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url);
    return page;
  };

  const lead = await open("http://localhost:5174");
  await lead.locator("input[name=email]").fill("lead@example.test");
  await lead.locator("#sign-in button").click();
  await lead.getByRole("button", { name: "Create session" }).click();
  const tab = (name: string) =>
    lead.getByRole("navigation").getByRole("button", { name, exact: true }).click();
  // Nobody is there yet: the first thing to do is to invite.
  await lead.getByRole("button", { name: "Invite players" }).click();
  const invite = await lead.locator("#controls input[readonly]").inputValue();

  // All at once: one after another, each waits for every page opened before it.
  const players = await Promise.all(
    Array.from({ length: PLAYERS }, async (_, i) => {
      const page = await open(`${invite}&lights=off`);
      await page.locator("#join input[name=name]").fill(`Player ${i + 1}`);
      await page.locator("#join input[name=name]").press("Enter");
      await expect.poll(async () => (await seen(page))?.status).toBe("playing");
      return page;
    }),
  );
  await tab("Party");
  await expect(lead.getByText(`${PLAYERS} of 10 players`)).toBeVisible();
  await tab("Now");
  await expect(lead.getByText(`${PLAYERS} of 10 are here`)).toBeVisible();

  await lead.getByRole("button", { name: "Start" }).click();
  for (const page of players) {
    await expect.poll(async () => (await seen(page))?.phase).toBe("running");
    expect((await seen(page))?.heroes).toBe(PLAYERS);
  }

  // Everybody walks and swings.
  const first = players[0]!;
  const before = (await seen(first))!;
  for (const page of players) {
    await page.keyboard.down("d");
    await page.keyboard.down("Space");
  }
  await expect
    .poll(async () => {
      const now = (await seen(first))!;
      return Math.hypot(now.x - before.x, now.y - before.y);
    })
    .toBeGreaterThan(40);
  for (const page of players) {
    await page.keyboard.up("d");
    await page.keyboard.up("Space");
  }

  await lead.getByRole("button", { name: "Pause" }).click();
  await expect.poll(async () => (await seen(first))?.phase).toBe("paused");
  await lead.getByRole("button", { name: "Resume" }).click();
  await expect.poll(async () => (await seen(first))?.phase).toBe("running");

  await tab("Setup");
  await lead.getByRole("button", { name: "End session" }).click();
  await lead.getByRole("button", { name: "End for everybody" }).click();
  for (const page of players) {
    await expect.poll(async () => (await seen(page))?.status).toBe("ended");
  }
  expect(errors).toEqual([]);
});
