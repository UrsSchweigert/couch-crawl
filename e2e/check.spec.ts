/// <reference types="node" />
/**
 * The connection test: a lead with a request tests the game and gets the text for the IT department, a
 * colleague tests only their computer, and a WebSocket that does not get through is told as such.
 */
import { expect, test, type Page } from "@playwright/test";
import { accessible, reachable } from "./access";
import { MemoryDatabase } from "../services/account/src/database";
import type { Mail } from "../services/account/src/mail";
import { startAccountServer, type AccountServer } from "../services/account/src/server";
import { startGameServer, type GameServer } from "../services/game/src/server";

const LEAD = "lead@example.test";
const KEY = "test server key";
const mails: Mail[] = [];
/** Whether the account service reaches the game server. */
let reached = true;
let accounts: AccountServer;
let games: GameServer;
let ports: { server: number; account: number; game: number; admin: number };

async function ask(path: string, body: unknown, token = ""): Promise<Record<string, unknown>> {
  const response = await fetch(`http://127.0.0.1:${ports.account}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });
  expect(response.ok).toBe(true);
  return (await response.json()) as Record<string, unknown>;
}
async function signIn(email: string): Promise<string> {
  const { ticket } = await ask("/signin/code", { email });
  const code = /\d{6}/.exec(mails.at(-1)!.text)![0];
  return (await ask("/signin", { email, code, ticket })).token as string;
}

// eslint-disable-next-line no-empty-pattern
test.beforeAll(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  const database = new MemoryDatabase();
  const windows = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
  const opening = { windows, hosting: windows, closed: [], capacity: 5 };
  await database.atomically((tx) => tx.putOpening(opening));
  accounts = await startAccountServer({
    port: ports.account,
    database,
    mail: { send: async (_address, mail) => void mails.push(mail) },
    key: "test key",
    serverKey: KEY,
    answers: async () => reached,
    operators: [],
    site: `http://localhost:${ports.game}/`,
  });
  games = await startGameServer({ port: ports.server, checkKey: KEY });
});
test.afterAll(async () => {
  await games?.close();
  await accounts?.close();
});
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

const url = (): string => `http://localhost:${ports.admin}/check.html`;
const run = (page: Page) => page.getByRole("button", { name: "Start the test" }).click();
const fits = async (page: Page): Promise<void> =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

test("a lead with a request tests the game, and can do so a few times a day", async ({
  browser,
}) => {
  const token = await signIn(LEAD);
  const quarter = 15 * 60_000;
  const start = new Date(Math.ceil((Date.now() + 86_400_000) / quarter) * quarter).toISOString();
  await ask("/bookings", { kind: "trial", start }, token);
  const page = await (
    await browser.newContext({ viewport: { width: 375, height: 812 } })
  ).newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://localhost:${ports.admin}/account.html`);
  await page.evaluate((mine) => localStorage.setItem("cc.account.token", mine), token);
  await page.reload();
  await page.getByRole("button", { name: /^Connection test/ }).click();
  await expect(page.locator("#scope")).toContainText("3 more tests today");
  await fits(page);
  await run(page);
  await expect(page.locator("#doing")).toHaveText("Testing the connection to the game");
  // This server has no voice chat, so nothing is claimed about it.
  await expect(page.locator("#answer")).toHaveText("The game works, voice could not be tested");
  await expect(page.locator("#lines")).toContainText("ms there and back");
  await expect(page.locator("#it-text")).toHaveValue(/UDP 7882/);
  await expect(page.locator("#again-note")).toContainText("2 more tests today");
  await accessible(page, "an answer");
  await reachable(page, "an answer");
  await fits(page);
  // Nobody came into a session by it, and nothing of the result stays.
  expect(games.sessions.size).toBe(0);
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((k) => /check/.test(k))),
  ).toEqual([]);

  // The page that measures the game tells its answer to this one.
  await page.setViewportSize({ width: 1440, height: 900 });
  const opened = page.waitForEvent("popup");
  await page.evaluate(() => (document.getElementById("frames")!.hidden = false));
  await page.locator("#measure").click();
  const game = await opened;
  await game.waitForLoadState("domcontentloaded");
  expect(game.url()).toContain("?measure");
  await game.evaluate(() =>
    (window.opener as Window).postMessage({ measured: "60 frames a second: yes" }, "*"),
  );
  await expect(page.locator("#frames-said")).toHaveText("60 frames a second: yes.");
  await expect(page.locator("#it-text")).toHaveValue(/- 60 frames a second: yes/);
  await game.close();

  // Something on the way that lets web pages through and WebSockets not.
  await page.routeWebSocket(/\/check$/, (socket) => socket.close());
  await page.locator("#again").click();
  await expect(page.locator("#answer")).toHaveText("The game is blocked");
  await expect(page.locator("#it-text")).toHaveValue(/WebSocket \(HTTP Upgrade\) does not/);

  // Our own server saying no is not the network's fault.
  await page.routeWebSocket(/\/check$/, (socket) => socket.close({ code: 4429 }));
  await page.locator("#again").click();
  await expect(page.locator("#answer")).toHaveText("The game could not be tested now");
  await expect(page.locator("#lines")).toContainText("too many tests at once");
  // That was the third.
  await expect(page.locator("#again-note")).toContainText("used up");
  expect(errors).toEqual([]);
});

test("a fault on our side is not called one of the network", async ({ browser }) => {
  const token = await signIn("other@example.test");
  const quarter = 15 * 60_000;
  const start = new Date(Math.ceil((Date.now() + 86_400_000) / quarter) * quarter).toISOString();
  await ask("/bookings", { kind: "trial", start }, token);
  const context = await browser.newContext();
  await context.addInitScript((mine) => localStorage.setItem("cc.account.token", mine), token);
  const page = await context.newPage();
  let gone = false;
  await page.route(/\/health$/, (route) => (gone ? route.abort() : route.continue()));
  // The server takes the test and goes away under it.
  await page.routeWebSocket(/\/check$/, (socket) => {
    socket.onMessage(() => {
      socket.send(JSON.stringify({ type: "ready" }));
      gone = true;
      reached = false;
      setTimeout(() => void socket.close(), 500);
    });
  });
  await page.goto(url());
  await expect(page.locator("#scope")).toContainText("more tests today");
  await run(page);
  await expect(page.locator("#answer")).toHaveText("The game could not be tested now");
  await expect(page.locator("#meaning")).toContainText("did not start, or it has stopped");

  gone = false;
  reached = true;
  await page.routeWebSocket(/\/check$/, (socket) => void socket.close({ code: 4403 }));
  await page.locator("#again").click();
  await expect(page.locator("#lines")).toContainText("a fault on our side");
  await expect(page.locator("#answer")).toHaveText("The game could not be tested now");
});

test("a colleague without an account tests the computer alone", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const asked: string[] = [];
  page.on("request", (request) => asked.push(`${request.method()} ${new URL(request.url()).port}`));
  await page.goto(url());
  await expect(page.locator("#scope")).toContainText("tested by your team lead");
  await accessible(page, "before the test");
  await run(page);
  await expect(page.locator("#answer")).toHaveText("This computer can show the game");
  await expect(page.locator("#meaning")).toContainText("is not tested yet");
  // Nothing is sent, and the game server is left alone.
  expect(asked.filter((what) => !what.startsWith("GET"))).toEqual([]);
  expect(asked).not.toContain(`GET ${ports.server}`);
});

test("an old browser is not taken for a blocked network, nor one without voice for a useless one", async ({
  browser,
}) => {
  const open = async (without: () => void): Promise<Page> => {
    const page = await (await browser.newContext()).newPage();
    await page.addInitScript(without);
    await page.goto(url());
    await run(page);
    return page;
  };
  const old = await open(() => void delete (AbortSignal as { timeout?: unknown }).timeout);
  await expect(old.locator("#answer")).toHaveText("This browser cannot show the game");
  await expect(old.locator("#meaning")).toContainText("It is too old.");
  await expect(old.locator("#lines")).not.toContainText("do not arrive");
  const mute = await open(
    () => void delete (window as Partial<Window & typeof globalThis>).RTCPeerConnection,
  );
  await expect(mute.locator("#answer")).toHaveText("This computer can show the game");
  await expect(mute.locator("#lines")).toContainText("the game goes on without");
});
