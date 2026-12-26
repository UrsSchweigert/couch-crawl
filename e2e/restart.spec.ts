/// <reference types="node" />
/** The game server is restarted in the middle of a run: the pages come back by themselves. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { startGameServer, type GameServer } from "../services/game/src/server";

const CODE = "RESTARTS";
const ADMIN_KEY = "admin-key";

type Seen = Window & { couchNet?: { status: string; slot: number; heroClass: number } };
const net = (page: Page) =>
  page.evaluate(() => {
    const { status, slot, heroClass } = (window as Seen).couchNet!;
    return { status, slot, heroClass };
  });

test("a run goes on after a restart of the game server", async ({ browser }, info) => {
  const { server: port, game, admin } = info.config.metadata as Record<string, number>;
  const folder = mkdtempSync(join(tmpdir(), "restart-"));
  const endsAt = Date.now() + 3_600_000;
  const start = (): Promise<GameServer> =>
    startGameServer({
      port: port!,
      runFolder: folder,
      bookings: async () => ({
        ...{ plan: "team", start: new Date().toISOString(), startsIn: 0, pictures: "none" },
        ...{ endsIn: endsAt - Date.now(), adminKey: ADMIN_KEY },
      }),
    });
  let server = await start();
  const errors: string[] = [];
  const open = async (viewport: { width: number; height: number }): Promise<Page> => {
    const page = await (await browser.newContext({ viewport })).newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  };
  try {
    const ada = await open({ width: 1280, height: 720 });
    await ada.goto(`http://localhost:${game}/?code=${CODE}&lights=off`);
    await ada.locator("#join input[name=name]").fill("Ada");
    await ada.locator("#join .classes").getByText("Cleric", { exact: true }).click();
    await ada.locator("#join input[name=name]").press("Enter");
    await expect.poll(async () => (await net(ada)).status).toBe("playing");
    const before = { status: "playing", slot: 0, heroClass: 1 };
    await expect.poll(() => net(ada)).toEqual(before);

    const lead = await open({ width: 390, height: 844 });
    await lead.addInitScript(
      ([code, adminKey]) => {
        localStorage.setItem("cc.lead.email", "lead@example.test");
        localStorage.setItem("cc.lead.session", JSON.stringify({ code, adminKey }));
      },
      [CODE, ADMIN_KEY] as const,
    );
    await lead.goto(`http://localhost:${admin}/`);
    await lead.getByRole("button", { name: "Start" }).first().click();
    await expect.poll(() => server.sessions.get(CODE)!.phase).toBe("running");
    for (const level of [1, 2]) {
      const { world } = server.sessions.get(CODE)!;
      Object.assign(world, { campTicks: 0, enemies: [], travel: 1, clearedTicks: 1 });
      await expect.poll(() => world.room.level).toBe(level);
    }

    await server.close();
    await expect(ada.locator("#trouble")).toContainText("Connection lost");
    server = await start();
    await expect.poll(async () => (await net(ada)).status).toBe("playing");
    const words = "The game server was restarted. The run goes on from the start of floor 2.";
    await expect(ada.locator("#mercy")).toHaveText(words);
    // In a camp it stands there instead of over the game.
    await expect(ada.locator("#camp .story")).toHaveText(words);
    await expect(ada.locator("#mercy")).toBeHidden();
    await expect.poll(() => net(ada)).toEqual(before);
    await expect(lead.getByText(words)).toBeVisible();
    await expect(lead.getByText("Ada").first()).toBeVisible();
    await ada.screenshot({ path: info.outputPath("player.png") });
    await lead.screenshot({ path: info.outputPath("lead.png") });
    server.sessions.get(CODE)!.world.campTicks = 1;
    await expect(ada.locator("#camp")).toBeHidden();
    await expect(ada.locator("#mercy")).toBeVisible();
    await ada.screenshot({ path: info.outputPath("after.png") });
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
    rmSync(folder, { recursive: true });
  }
});

test("each way the game fails on a page is counted once", async ({ browser }, info) => {
  const { server: port, game } = info.config.metadata as Record<string, number>;
  const folder = mkdtempSync(join(tmpdir(), "failures-"));
  const start = (): Promise<GameServer> =>
    startGameServer({
      port: port!,
      runFolder: folder,
      bookings: async () => ({
        ...{ plan: "team", start: new Date().toISOString(), startsIn: 0, pictures: "none" },
        ...{ endsIn: 3_600_000, adminKey: ADMIN_KEY },
      }),
      played: async () => true,
    });
  let server = await start();
  const counts = () => server.sessions.get(CODE)?.tally?.stays.counts;
  const page = await (
    await browser.newContext({ viewport: { width: 1280, height: 720 } })
  ).newPage();
  const playing = () =>
    expect.poll(async () => (await net(page).catch(() => undefined))?.status).toBe("playing");
  try {
    await fetch(`http://localhost:${port}/sessions/${CODE}`);
    // The program does not arrive: nobody is let in, and it is said all the same.
    await page.route("**/src/main.ts*", (route) => route.abort());
    await page.goto(`http://localhost:${game}/?code=${CODE}&lights=off`);
    await expect(page.locator("#loading")).toContainText("The game could not start");
    await expect.poll(counts).toMatchObject({ n: 1, failed: 1, kinds: { start: 1 } });

    await page.unroute("**/src/main.ts*");
    await page.reload();
    await page.locator("#join input[name=name]").fill("Ada");
    await page.locator("#join input[name=name]").press("Enter");
    await playing();
    await expect.poll(() => counts()?.n).toBe(1);

    // An error in the loop of the game, after which nothing is drawn.
    // From a file of ours: those of a browser's extensions do not count.
    await page.route("**/broken.js", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: "couchNet.sendInput = () => { throw new Error('broken for Ada'); };",
      }),
    );
    await page.addScriptTag({ url: "/broken.js" });
    await expect.poll(counts).toMatchObject({ failed: 1, kinds: { start: 1, error: 1 } });
    await page.reload();
    await playing();

    // The picture goes and does not come back; the player loads the page again, as it says.
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>("#game canvas")!;
      const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      context!.getExtension("WEBGL_lose_context")!.loseContext();
    });
    await expect(page.locator("#loading")).toContainText("The picture is gone");
    await page.reload();
    await playing();
    await expect.poll(counts).toMatchObject({ kinds: { start: 1, error: 1, graphics: 1 } });

    // The game server is gone for more than a minute, and the account service answers.
    await page.route("**/link/*", (route) =>
      route.fulfill({
        ...{ contentType: "application/json", body: JSON.stringify({ start: new Date() }) },
        headers: { "Access-Control-Allow-Origin": "*" },
      }),
    );
    await server.close();
    await page.waitForTimeout(65_000);
    server = await start();
    await playing();
    const all = { start: 1, error: 1, graphics: 1, restart: 1, out: 1 };
    await expect.poll(counts).toMatchObject({ n: 1, failed: 1, crashes: 0, kinds: all });
    expect(Object.keys(counts()!.kinds).sort()).toEqual(Object.keys(all).sort());
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
    rmSync(folder, { recursive: true });
  }
});
