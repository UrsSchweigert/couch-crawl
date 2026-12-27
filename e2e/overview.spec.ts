/**
 * The operator's overview on a phone: the way there and back, what goes on now, the tables in short,
 * and that it asks the game server and never starts it. Made-up people and companies only.
 */
import { expect, test, type Page } from "@playwright/test";
import { accessible, reachable } from "./access";
import { MemoryDatabase, type Booking } from "../services/account/src/database";
import { startAccountServer, type AccountServer } from "../services/account/src/server";
import { FakeStripe } from "../services/account/src/stripe/fake";
import { MemoryWatch, type ServerHealth } from "../services/account/src/watch";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const OPERATOR = "operator@example.test";
const PHONE = { width: 390, height: 844 };
const mails: string[] = [];
let accounts: AccountServer;
let stripe: FakeStripe;
let database: MemoryDatabase;
let watch: MemoryWatch;
let ports: { account: number; admin: number };
let health: ServerHealth | null;
let woken = 0;

// Playwright wants the fixtures as a pattern, also where none is used.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  database = new MemoryDatabase();
  watch = new MemoryWatch();
  woken = 0;
  mails.length = 0;
  stripe = await new FakeStripe({
    webhook: `http://127.0.0.1:${ports.account}/stripe`,
    mode: "live",
  }).start();
  accounts = await startAccountServer({
    ...{ port: ports.account, database, watch, key: "test key", operators: [OPERATOR] },
    mail: { send: async (_, mail) => void mails.push(mail.text) },
    stripe: { mode: "live", url: stripe.url, keys: async () => stripe.keys },
    serverKey: "server key",
    site: "http://game.example.test/",
    accountPage: `http://localhost:${ports.admin}/account.html`,
    wake: async () => void woken++,
    glance: async () => health,
  });
});
test.afterEach(async () => {
  await accounts?.close();
  await stripe?.close();
});

async function shot(page: Page, name: string): Promise<void> {
  await accessible(page, name);
  await reachable(page, name);
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}-screen.png` });
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  }
}
const fits = async (page: Page): Promise<void> =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

async function signIn(page: Page, address: string): Promise<void> {
  await page.locator("#email").fill(address);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(/\d{6}/.exec(mails.at(-1)!)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const booking = (id: string, company: string, start: number, more: Partial<Booking>): Booking => ({
  ...{ id, email: `lead@${id}.example.test`, kind: "play", size: "medium", start },
  ...{ code: id.toUpperCase().padEnd(8, "X"), state: "booked", held: [], ...more },
  billing: {
    ...{ company, street: "Beispielweg 1", zip: "00000", city: "Musterstadt", country: "DE" },
  },
});

/** The full hour or a quarter before `ago` ms ago. */
const quarter = (time: number): number => Math.floor(time / (15 * MINUTE)) * 15 * MINUTE;

async function fill(running: boolean): Promise<void> {
  const now = Date.now();
  const all = [
    booking("nord", "Nordlicht Testfirma GmbH", quarter(now + DAY + 3 * HOUR), {}),
    booking("sued", "Südwind Beispiel AG", quarter(now + 4 * DAY), { size: "full" }),
    booking("west", "Westhafen Muster GmbH", quarter(now + 6 * DAY), { state: "requested" }),
    booking("ost", "Ostpark Beispiel KG", quarter(now + 9 * DAY), { state: "requested" }),
    booking("alt", "Altstadt Muster GmbH", quarter(now - 3 * DAY), {}),
    booking("berg", "Bergwerk Testfirma AG", quarter(now - 5 * DAY), {}),
    booking("see", "Seeblick Beispiel GmbH", quarter(now - 6 * DAY), { state: "declined" }),
    ...(running
      ? [
          booking("mitte", "Mittelpunkt Beispiel GmbH", quarter(now - HOUR), {}),
          booking("hafen", "Hafenkante Muster AG", quarter(now - 20 * MINUTE), { size: "small" }),
        ]
      : []),
  ];
  await database.atomically((tx) => all.forEach((one) => tx.putBooking(one)));
}

const awake = (): ServerHealth => ({
  ...{ idleSeconds: 0, players: 11, upSeconds: 4500 },
  sessions: [
    { code: "MITTEXXX", phase: "running", players: 6, host: true },
    { code: "HAFENXXX", phase: "lobby", players: 4, host: false },
  ],
});

const phone = { viewport: PHONE, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

test("from the panel to the overview: awake, two sessions, and each table", async ({ browser }) => {
  await fill(true);
  health = awake();
  const page = await (await browser.newContext(phone)).newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://localhost:${ports.admin}/operator.html`);
  await signIn(page, OPERATOR);
  await expect(page.locator("#operator")).toBeVisible();
  await fits(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/entry-in-panel.png` });
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page).toHaveURL(/overview\.html$/);

  const server = page.locator("#server");
  await expect(server.locator(".main")).toHaveText("Awake");
  await expect(server).toContainText("10 players are connected.");
  await expect(page.locator("#running li")).toHaveCount(2);
  await expect(page.locator("#running li").first()).toContainText("Mittelpunkt Beispiel GmbH");
  await expect(page.locator("#running li").first()).toContainText("6 of 7");
  await expect(page.locator("#running li").last()).toContainText("In the lobby");
  await expect(page.locator("#next")).toContainText("Nordlicht Testfirma GmbH");
  await expect(page.locator("#card-future")).toContainText("2 wait for your answer");
  await expect(page.locator("#card-stripe")).toContainText("Live: real money");
  await expect(page.locator("#age")).toContainText("just now");
  await fits(page);
  await shot(page, "phone-overview-awake");

  // Nothing on it but reading, loading again, the ways to the panel and signing out.
  await expect(page.locator("#overview").getByRole("button")).toHaveText(["Sign out", "Refresh"]);
  for (const target of await page.locator("#overview :is(#foot a, button)").all()) {
    expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }

  health = null;
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(server.locator(".main")).toHaveText("Does not answer");
  await expect(page.locator("#running .count")).toHaveCount(0);

  // A card leads to its table, unfolded; and from the panel back again.
  await page.locator("#card-archived a").click();
  await expect(page).toHaveURL(/operator\.html#archived$/);
  await expect(page.locator("#archived tr.line")).toHaveCount(3);
  await expect(page.locator("#archived")).toBeInViewport();
  await page.goBack();
  await expect(page.locator("#overview")).toBeVisible();
  await page.getByRole("link", { name: "Full panel" }).click();
  await expect(page.locator("#operator")).toBeVisible();
  expect(woken).toBe(0);
  expect(errors).toEqual([]);
});

test("asleep: nothing runs, trouble stands on top, and looking wakes nothing", async ({
  browser,
}) => {
  await fill(false);
  health = null;
  const at = Date.now() - 12 * MINUTE;
  const page = await (await browser.newContext(phone)).newPage();
  const address = `http://localhost:${ports.admin}/overview.html`;
  // Its own address, with the same sign-in.
  await page.goto(address);
  await signIn(page, OPERATOR);
  await expect(page.locator("#server .main")).toHaveText("Asleep");
  await expect(page.locator("#running")).toHaveText("No session is running.");
  await expect(page.locator("#alerts")).toBeHidden();
  await fits(page);
  await shot(page, "phone-overview-asleep");

  await watch.save(
    { open: { "mails-refused": { since: at, last: at, told: true } }, notes: {} },
    0,
  );
  await page.reload();
  await expect(page.locator("#alerts")).toContainText("Mails are refused");
  await fits(page);
  await shot(page, "phone-overview-trouble");

  // The figures stay when they cannot be loaded again, and the page says so.
  await page.route("**/operator/bookings", (route) => route.abort());
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.locator("#problem")).not.toBeEmpty({ timeout: 60_000 });
  await expect(page.locator("#card-future")).toBeVisible();
  await page.unroute("**/operator/bookings");
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.locator("#problem")).toBeEmpty();
  expect(woken).toBe(0);

  await page.setViewportSize({ width: 1280, height: 800 });
  await fits(page);
  await shot(page, "desktop-overview");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator("#ask-code")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("example.test");
});

test("an outage is tried again once a minute, not every few seconds", async ({ browser }) => {
  await fill(false);
  health = null;
  const page = await (await browser.newContext(phone)).newPage();
  await page.clock.install();
  await page.goto(`http://localhost:${ports.admin}/overview.html`);
  await signIn(page, OPERATOR);
  await expect(page.locator("#overview")).toBeVisible();
  let tries = 0;
  await page.route("**/operator/bookings", (route) => {
    if (route.request().method() === "GET") tries++;
    return route.abort();
  });
  await page.clock.runFor(61_000);
  await expect(page.locator("#problem")).not.toBeEmpty();
  const before = tries;
  expect(before).toBeGreaterThan(0);
  await page.clock.runFor(40_000);
  // Time for a try that should not be.
  await page.evaluate(() => fetch(location.href));
  expect(tries).toBe(before);
  await page.clock.runFor(21_000);
  await expect.poll(() => tries).toBeGreaterThan(before);
});

test("somebody who is no operator sees nothing of it", async ({ browser }) => {
  health = awake();
  const page = await (await browser.newContext(phone)).newPage();
  await page.goto(`http://localhost:${ports.admin}/overview.html`);
  await signIn(page, "lead@example.test");
  await expect(page.locator("#refused")).toBeVisible();
  await expect(page.locator("#overview")).toBeHidden();
});
