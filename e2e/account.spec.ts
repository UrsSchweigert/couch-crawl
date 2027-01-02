/// <reference types="node" />
/**
 * A team lead signs in with the mailed code and requests sessions, the operator confirms them, the
 * lead pays, moves and cancels, and a player joins by the link once its time has come; at the width
 * of a phone and of a desktop.
 */
import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import type { Booking } from "../apps/admin/src/account/api";
import { accessible, reachable } from "./access";
import { MemoryDatabase } from "../services/account/src/database";
import type { Mail } from "../services/account/src/mail";
import { MemoryPictures } from "../services/account/src/pictures";
import { startAccountServer, type AccountServer } from "../services/account/src/server";
import { fakeStore } from "../services/account/src/store";
import { writeFileSync } from "node:fs";
import { EnemyType, addEnemy } from "@couch-crawl/sim";
import { accountBookings, accountPictures } from "../services/game/src/bookings";
import { PLAYED, tellPlayed } from "./played";
import { startGameServer, type GameServer } from "../services/game/src/server";

const DAY = 24 * 60 * 60 * 1000;
/** What the account service's clock is ahead of the real one. */
let ahead = 0;
const mails: { address: string; mail: Mail }[] = [];
const errors: string[] = [];
const pictures = new MemoryPictures();
let accounts: AccountServer;
let games: GameServer;
let ports: { server: number; account: number; game: number; admin: number };
const OPERATOR = "operator@example.test";
let operator = "";

/** The operator's calls, made as the panel would (`operator.spec.ts` drives the panel). */
async function ask(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<Record<string, unknown>> {
  const response = await fetch(`http://127.0.0.1:${ports.account}${path}`, {
    method,
    headers: operator ? { Authorization: `Bearer ${operator}` } : {},
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  expect(response.ok).toBe(true);
  return response.status === 204 ? {} : ((await response.json()) as Record<string, unknown>);
}

async function confirmRequest(email: string): Promise<void> {
  const { bookings } = await ask("/operator/bookings");
  const found = (bookings as { id: string; email: string; state: string }[]).find(
    (b) => b.email === email && b.state === "requested",
  );
  await ask("/operator/confirm", { booking: found!.id });
}

// Playwright wants the fixtures as a pattern, also where none is used.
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
    mail: { send: async (address, mail) => void mails.push({ address, mail }) },
    store: fakeStore,
    pictures,
    key: "test key",
    serverKey: "test server key",
    operators: [OPERATOR],
    source: (request) => request.headers["x-test-source"] as string | undefined,
    site: `http://localhost:${ports.game}/`,
    accountPage: `http://localhost:${ports.admin}/account.html`,
    now: () => Date.now() + ahead,
  });
  const { ticket } = await ask("/signin/code", { email: OPERATOR });
  const code = /\d{6}/.exec(mail().text)![0];
  operator = (await ask("/signin", { email: OPERATOR, code, ticket })).token as string;
  games = await startGameServer({
    port: ports.server,
    bookings: accountBookings(`http://127.0.0.1:${ports.account}`, "test server key"),
    pictures: accountPictures(`http://127.0.0.1:${ports.account}`, "test server key"),
  });
});
test.afterAll(async () => {
  await games?.close();
  await accounts?.close();
});

/** Every screen is checked for who cannot see or click well; to look at them: `SHOTS=<folder>`. */
async function shot(page: Page, name: string): Promise<void> {
  await accessible(page, name);
  await reachable(page, name);
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  }
}

const mail = () => mails.at(-1)!.mail;
const dayIn = (days: number): string => new Date(Date.now() + days * DAY).toLocaleDateString("sv");

/** Nothing sticks out to the side. */
const fits = async (page: Page): Promise<void> =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

async function chooseStart(page: Page, days: number, time: string): Promise<void> {
  await page.locator("#day").fill(dayIn(days));
  await page.locator("#start").selectOption({ label: time });
}

/** The screens of the booking area: from any of them home, and on from there. */
async function home(page: Page): Promise<void> {
  // The title is on the home screen alone.
  const title = page.getByRole("heading", { name: "Your bookings" });
  await expect(page.locator("#account")).toBeVisible();
  await expect(async () => {
    if (!(await title.isVisible()))
      await page.locator("main button:visible", { hasText: "‹" }).first().click({ timeout: 500 });
    await expect(title).toBeVisible({ timeout: 500 });
    // Without a limit a way that is not there shows only as the whole test running out of time.
  }).toPass({ timeout: 30_000 });
}
/**
 * The address changes with the click, the screen a moment after it. Until it has, home is still
 * there to be seen: the next step would begin on a screen that is about to go.
 */
const arrived = (page: Page, title: string): Promise<void> =>
  expect(page.getByRole("heading", { name: title, level: 1, exact: true })).toBeVisible();
async function to(page: Page, screen: "Request a session" | "Account" | "Past sessions") {
  await home(page);
  await page.getByRole("button", { name: new RegExp(`^${screen}`) }).click();
  await arrived(page, screen);
}
/** All about one booking. */
async function about(page: Page, words: string | RegExp): Promise<void> {
  await home(page);
  await page.locator("#bookings > li", { hasText: words }).getByRole("button").last().click();
  await arrived(page, "Your booking");
}

/** What leads back from the screen of that name can be seen. */
async function waysBack(page: Page, screen: string, words: string): Promise<void> {
  await page.evaluate((to) => (location.hash = to), screen);
  const back = page.locator("button:visible, a:visible").filter({ hasText: words });
  await expect(back, `the way back from "${screen}"`).toHaveCount(1);
}

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

for (const [size, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["desktop", { width: 1440, height: 900 }],
] as const) {
  test(`sign in, request, pay, move, cancel and join on a ${size}`, async ({ browser }) => {
    ahead = 0;
    const open = async (): Promise<Page> => {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      return page;
    };
    const lead = await open();
    const address = `lead-${size}@example.test`;
    await lead.goto(`http://localhost:${ports.admin}/account.html`);
    await lead.locator("#email").fill(address);
    await lead.getByRole("button", { name: "Send me a code" }).click();
    await expect(lead.locator("#enter-code")).toBeVisible();
    await shot(lead, `${size}-1-code`);
    await lead.locator("#code").fill("000000x".slice(0, 6));
    await lead.getByRole("button", { name: "Sign in" }).click();
    await expect(lead.locator("#problem")).toContainText("not right");
    await lead.locator("#code").fill(/\d{6}/.exec(mail().text)![0]);
    await lead.getByRole("button", { name: "Sign in" }).click();
    await expect(lead.locator("#who")).toContainText(address);

    // A play session is requested; nothing is charged yet.
    await to(lead, "Request a session");
    const request = lead.locator("#book-button");
    await lead.getByRole("radio", { name: /Play session/ }).check();
    await lead.getByRole("radio", { name: "4 to 5 players, 99 EUR" }).check();
    await lead.getByRole("radio", { name: /kick-off.*50 EUR/ }).check();
    await chooseStart(lead, 3, "10:00");
    // Another host keeps the chosen time.
    await lead.getByRole("radio", { name: /whole session/ }).check();
    await expect(lead.locator("#price")).toContainText("249 EUR");
    await expect(lead.locator("#start option:checked")).toHaveText("10:00");
    await lead.getByRole("radio", { name: /kick-off.*50 EUR/ }).check();
    await expect(lead.locator("#price")).toContainText("149 EUR");
    await expect(lead.locator("#price")).toContainText("Nothing is charged now");
    await expect(lead.locator("#conditions")).toContainText("money or credit until");
    await expect(lead.locator("#start option:checked")).toHaveText("10:00");
    await expect(request).toHaveText(/4 to 5 players, host for the kick-off: 149 EUR$/);
    await shot(lead, `${size}-1b-price`);
    await fits(lead);
    await lead.locator("#company").fill("Muster Testfirma GmbH");
    await lead.locator("#street").fill("Beispielweg 1");
    await lead.locator("#zip").fill("00000");
    await lead.locator("#city").fill("Musterstadt");
    await request.click();
    // Its own screen, at once.
    const play = lead.locator("#booking", { hasText: "Play session" });
    await expect(play).toContainText("Waiting for our answer; we mail you");
    await expect(play).toContainText("4 to 5 players, host for the kick-off");
    await expect(play.getByLabel("Session link")).toHaveCount(0);
    expect(mails.at(-1)!.address).toBe(OPERATOR);
    expect(mail().subject).toContain("request");
    // It reads as the lead's request, also after a reload, and is in sight without scrolling.
    await expect(play.locator(".steps li")).toHaveText(
      /\d\d:\d\dYou requested a session for .*10:00/,
    );
    await expect(play.getByRole("button", { name: "Cancel request" })).toBeVisible();
    await shot(lead, `${size}-1b-requested`);
    await fits(lead);
    await lead.reload();
    await expect(play.locator(".steps li")).toContainText("You requested a session for");
    await expect(play.locator(".steps li")).toBeInViewport();
    // In the list of them there is nothing to cancel by accident.
    await home(lead);
    await expect(lead.locator("#bookings")).toContainText("Play session");
    await expect(lead.getByRole("button", { name: "Cancel request" })).toBeHidden();
    await about(lead, "Play session");

    await confirmRequest(address);
    expect(mail().subject).toContain("payment");
    await lead.reload();
    await expect(play).toContainText("once 149 EUR are paid");
    await expect(play.getByLabel("Session link")).toHaveCount(0);
    await shot(lead, `${size}-1c-payment`);
    await fits(lead);
    await play.getByRole("button", { name: /^Pay 149 EUR/ }).click();
    await play.getByRole("button", { name: /Confirm: pay 149 EUR/ }).click();
    await expect(play.getByLabel("Session link")).toBeVisible();
    expect(mail().subject).toContain("link");

    // A trial needs the confirmation only.
    await to(lead, "Request a session");
    await lead.getByRole("radio", { name: /Free trial/ }).check();
    await chooseStart(lead, 1, "14:00");
    await request.click();
    const trial = lead.locator("#booking", { hasText: "Free trial" });
    await expect(trial).toContainText("Waiting for our answer; we mail you");
    await confirmRequest(address);
    await lead.reload();
    const link = await trial.getByLabel("Session link").inputValue();
    // The lead's own, to the controls: without it only the mail had it.
    await expect(trial.getByLabel("Your own link")).toHaveValue(/account\.html\?session=./);
    await shot(lead, `${size}-2-booked`);
    await fits(lead);

    // A new time has to be confirmed again.
    await trial.getByRole("button", { name: "Change time" }).click();
    await expect(lead.locator("#form-title")).toContainText("New time");
    // Its own time does not stand in the way.
    await chooseStart(lead, 1, "14:15");
    await shot(lead, `${size}-3-moving`);
    await lead.getByRole("button", { name: "Request the new time" }).click();
    await expect(trial).toContainText("14:15 to 15:15");
    await expect(trial).toContainText("Waiting for our answer; we mail you");
    await expect(trial.getByLabel("Session link")).toHaveCount(0);
    await confirmRequest(address);
    await lead.reload();
    expect(await trial.getByLabel("Session link").inputValue()).toBe(link);
    await expect(trial.locator(".steps li")).toContainText([
      /We confirmed it for .*14:15 and released the link/,
      /You asked for a new time: .*14:15/,
      /We confirmed it for .*14:00 and released the link/,
      /You requested a session for .*14:00/,
    ]);
    await shot(lead, `${size}-3a-history`);
    await fits(lead);

    // The trial comes first; the other one is a line under it, which opens by key as well.
    await home(lead);
    await lead.locator("#bookings > li").nth(1).getByRole("button").press("Enter");
    const cancelled = await play.getByLabel("Session link").inputValue();
    await expect(play.getByRole("button", { name: "Cancel for the money" })).toBeVisible();
    await play.getByRole("button", { name: "Cancel for a credit" }).press("Enter");
    const confirm = play.getByRole("button", {
      name: "Confirm: cancel for a credit, all of it comes back as credit, no money",
    });
    // Drawn anew, it keeps the focus.
    await expect(confirm).toBeFocused();
    await confirm.press("Enter");
    await expect(play).toContainText("Cancelled");
    await expect(play).toContainText("You cancelled it. What was paid is back as credit.");
    await shot(lead, `${size}-3c-cancelled`);
    await to(lead, "Past sessions");
    await expect(lead.locator("#past > li")).toContainText("Cancelled");
    await to(lead, "Account");
    await expect(lead.locator("#credits")).toContainText("1 × Session, 4 to 5 players");
    await expect(lead.locator("#credits")).toContainText("1 × Host for the kick-off");
    expect(mail().subject).toContain("cancelled");

    // A dead link says why, and what to do.
    const player = await open();
    const waiting = player.locator("#waiting");
    await player.goto(`${cancelled}&lights=off`);
    await expect(waiting).toContainText("This session does not take place");
    await player.goto(`${link.slice(0, -2)}&lights=off`);
    await expect(waiting).toContainText("This link does not work");
    await expect(waiting).toContainText("ask your team lead");
    await shot(player, `${size}-3b-dead`);

    // Before the start the link says when it begins.
    await player.goto(`${link}&lights=off`);
    await expect(player.locator("#waiting")).toContainText("Your session begins");
    await expect(player.locator("#join")).toBeHidden();
    await shot(player, `${size}-4-waiting`);

    await expect(player.locator("#waiting")).toContainText("You can join 10 minutes before");

    // From 10 minutes before the start everybody can come; the run waits for the booked start.
    const start = new Date(`${dayIn(1)}T14:15:00`).getTime();
    ahead = start - Date.now() - 5 * 60_000;
    await player.locator("#join input[name=name]").fill("Ada");
    await player.locator("#join input[name=name]").press("Enter");
    await expect
      .poll(() =>
        player.evaluate(
          () => (window as { couchNet?: { view(): unknown } }).couchNet?.view() !== undefined,
        ),
      )
      .toBe(true);

    // In the corner, or on the page that lies over it: one of the two can be seen.
    const notice = player.locator(":is(#place, #briefing) .notice").filter({ visible: true });
    await expect(notice).toContainText("You are early");
    await expect(notice).toContainText("begins at 14:15");
    // The story ends, and the page after it covers the corner.
    await player.locator("#prologue button").click();
    await expect(player.locator("#briefing")).toBeVisible();
    await expect(player.locator("#briefing .notice")).toBeVisible();
    await expect(notice).toContainText("You are early");

    await home(lead);
    await lead.reload();
    const running = lead.locator("#bookings > li", { hasText: "Free trial" });
    await expect(running).toContainText("Open for joining");
    await expect(running).toContainText("The run can start at 14:15");
    await shot(lead, `${size}-4c-early-home`);
    // It can still be called off, by the same rules as before.
    await about(lead, "Free trial");
    await expect(trial.getByRole("button", { name: /^Cancel/ })).toBeVisible();
    await expect(trial.getByRole("link", { name: "Open the session" })).toBeVisible();
    await shot(lead, `${size}-4d-early-booking`);
    await trial.getByRole("link", { name: "Open the session" }).click();
    const lobby = lead.locator("#session .screens");
    await expect(lobby).toContainText("Ada");
    await expect(lobby).toContainText("The session begins at 14:15");
    const go = lead.getByRole("button", { name: /^Start the run/ });
    await expect(go).toBeDisabled();
    await expect(go).toContainText("From 14:15 on");
    await shot(lead, `${size}-4e-early-controls`);
    await fits(lead);
    // The clock of the game server is not the one that is turned here.
    const session = games.sessions.get(new URL(link).searchParams.get("code")!)!;
    session.holdUntil(0, new Date(start).toISOString());
    await expect(go).toBeEnabled();
    await expect(notice).toContainText("Waiting for the team lead");
    ahead = start - Date.now() + 60_000;

    await lead.goto(`http://localhost:${ports.admin}/account.html`);
    await lead.reload();
    await home(lead);
    await expect(running).toContainText("Your booked time is running");
    await shot(lead, `${size}-5-running`);
    // Whom a mail went to: a list whose session is over goes with the next page, this one's stays.
    const code = new URL(link).searchParams.get("code")!;
    const invited = () => lead.evaluate(() => localStorage.getItem("cc.lead.invited"));
    const keep = (of: string, ends: number) =>
      lead.evaluate(
        (list) => localStorage.setItem("cc.lead.invited", list),
        JSON.stringify({
          ...{ code: of, ends, from: "Urs" },
          players: [{ name: "Eve", address: "eve@example.test" }],
        }),
      );
    await keep("OLDONE", Date.now() - 1000);
    await lead.reload();
    await expect.poll(invited).toBeNull();
    await keep(code, Date.now() + 60 * 60_000);
    await running.getByRole("link", { name: "Open the session" }).click();
    const controls = lead.locator("#session .screens");
    const tab = (name: string) =>
      controls.getByRole("navigation").getByRole("button", { name, exact: true }).click();
    await expect(controls).toContainText("In the village, not started");
    await expect(controls).toContainText("Ada");
    await lead.getByRole("button", { name: /^Start/ }).click();
    await expect(controls.getByRole("heading")).toContainText("The Surface");
    await expect(controls.getByRole("button", { name: /^Pause/ })).toBeVisible();
    // A screen of the controls survives a reload, and the browser's way back leads through them.
    await tab("Setup");
    await controls.getByRole("button", { name: "Link and invitations" }).click();
    await lead.reload();
    await expect(lead.locator("#invitations")).toContainText("Invite by email");
    await expect(lead.locator("#invitations")).toContainText("Eve, eve@example.test");
    await fits(lead);
    await lead.goBack();
    await expect(controls.getByRole("heading").first()).toHaveText("Setup");
    // Opened from a phone's home screen there is no browser around them: each has a way back itself.
    const deep = ["link", "quests", "reward", "decorations", "website", "pictures", "run", "end"];
    for (const screen of [
      "",
      "party",
      "party/0",
      "chronicle",
      "setup",
      ...deep.map((d) => `setup/${d}`),
    ])
      await waysBack(lead, screen, screen.includes("/") ? "‹ Back" : "‹ Leave");
    await lead.evaluate(() => (location.hash = "setup"));
    await tab("Now");
    await shot(lead, `${size}-6-controls`);
    await fits(lead);

    // A short loss of the connection: the player is back by itself, with the same hero.
    type Net = { status: string; slot: number; cut(): void };
    const net = () =>
      player.evaluate(() => {
        const { status, slot } = (window as never as { couchNet: Net }).couchNet;
        return { status, slot };
      });
    await player.context().setOffline(true);
    await player.evaluate(() => (window as never as { couchNet: Net }).couchNet.cut());
    await expect(player.locator("#trouble")).toContainText("your hero stays with the party");
    await shot(player, `${size}-7-lost`);
    await player.context().setOffline(false);
    await expect.poll(net).toEqual({ status: "playing", slot: 0 });
    await expect(player.locator("#trouble")).toBeHidden();
    await expect(controls.getByRole("heading").first()).toHaveText("The Surface");
    await expect(controls).not.toContainText("away");

    // The website's address at the end: on unless the lead switches it off.
    await tab("Setup");
    await expect(controls.getByRole("button", { name: /^Website at the end/ })).toContainText("On");
    await shot(lead, `${size}-7a-setup`);
    await controls.getByRole("button", { name: /^Website at the end/ }).click();
    const named = controls.getByRole("checkbox", { name: "The website's address" });
    await expect(named).toBeChecked();
    await expect(controls).toContainText('"For a team of your own: wickwardens.com"');
    await shot(lead, `${size}-7b-address`);
    await fits(lead);
    // What the player's page is told; the end below shows the line itself.
    const allowed = () =>
      player.evaluate(
        () => (window as never as { couchNet: { website: boolean } }).couchNet.website,
      );
    for (const on of [false, true]) {
      await named.click();
      await expect(named).toBeChecked({ checked: on });
      await expect.poll(allowed).toBe(on);
    }

    // As if the party had been down there: a run that never left the surface has no awards.
    games.sessions.get(new URL(link).searchParams.get("code")!)!.world.deepest = 3;
    // The end is asked about first, shows the awards also to who comes later, and can be undone.
    await tab("Setup");
    await lead.getByRole("button", { name: "End session" }).click();
    await expect(controls).toContainText("This ends your booking for everybody");
    await shot(lead, `${size}-8-ending`);
    await fits(lead);
    await lead.getByRole("button", { name: "Keep playing" }).click();
    await expect(controls).not.toContainText("This ends your booking");
    await tab("Setup");
    await lead.getByRole("button", { name: "End session" }).click();
    await lead.getByRole("button", { name: "End my booking" }).click();
    await expect(player.locator("#summary")).toContainText("The session has ended");
    const website = player.locator("#summary .website");
    await expect(website).toHaveText("For a team of your own: wickwardens.com");
    await expect(website.getByRole("link")).toHaveAttribute("href", "https://wickwardens.com/");
    await expect(website.getByRole("link")).toHaveAttribute("rel", "noopener noreferrer");
    await expect.poll(invited).toBeNull();
    await expect(lead.locator("#invitations")).not.toContainText("Eve");
    await shot(player, `${size}-9-ended`);
    // Behind the awards the game is hardly drawn any more, but still follows the window.
    await expect.poll(() => drawn(player), { intervals: [0] }).toBeLessThanOrEqual(5);
    expect(await drawn(player)).toBeGreaterThan(0);
    const { width, height } = player.viewportSize()!;
    const wide = async (): Promise<number> => (await player.locator("canvas").boundingBox())!.width;
    const before = await wide();
    await player.setViewportSize({ width: Math.round(width * 0.7), height });
    await expect.poll(wide).toBeLessThan(before);
    await player.setViewportSize({ width, height });
    await player.reload();
    await expect(player.locator("#summary")).toContainText("The session has ended");
    const late = await open();
    await late.goto(`${link}&lights=off`);
    await expect(late.locator("#summary")).toContainText("The session has ended");
    await expect(late.locator("#join")).toBeHidden();
    await lead.getByRole("button", { name: "Open it again" }).click();
    await expect(controls).toContainText("not started");

    // A phone with the link leads to the controls of this booking.
    const phone = await browser.newContext({
      ...devices["Pixel 7"],
      storageState: await lead.context().storageState(),
    });
    const small = await phone.newPage();
    await small.goto(link);
    await small.getByRole("link", { name: "Open the controls" }).click();
    await expect(small.locator("#session .screens")).toContainText("not started");
    await shot(small, `${size}-10-phone`);
    await phone.close();

    await lead.getByRole("button", { name: "Leave" }).click();
    await to(lead, "Account");
    await lead.getByRole("button", { name: "Delete account", exact: true }).click();
    await lead.getByRole("button", { name: "Confirm: delete account" }).click();
    await expect(lead.locator("#problem")).toContainText("deleted");
    await expect(lead.locator("#ask-code")).toBeVisible();
    expect(errors).toEqual([]);
  });
}

/** Signs in on a new page. */
async function leadPage(browser: Browser, address: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://localhost:${ports.admin}/account.html`);
  await page.locator("#email").fill(address);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(/\d{6}/.exec(mail().text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#who")).toContainText(address);
  return page;
}

/** How often the game is drawn in four seconds. */
const drawn = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      new Promise((done) => {
        type Events = { on(event: string, then: () => void): void };
        const { events } = (window as never as { couchScene: { events: Events } }).couchScene;
        let count = 0;
        events.on("prerender", () => count++);
        setTimeout(() => done(count), 4000);
      }),
  );

test("the free trial can be asked for again and again, and never becomes a paid session (#86)", async ({
  browser,
}) => {
  ahead = 0;
  const address = "trials@example.test";
  const lead = await leadPage(browser, address);
  const stored = async (): Promise<Booking[]> =>
    ((await ask("/operator/bookings")).bookings as (Booking & { email: string })[]).filter(
      (b) => b.email === address,
    );
  const trial = lead.getByRole("radio", { name: /Free trial/ });
  const request = lead.locator("#book-button");
  const before = mails.length;

  await to(lead, "Request a session");
  await expect(trial).toBeChecked();
  await expect(request).toHaveText("Request a free trial: 0 EUR");
  await shot(lead, "trial-1-first");
  await chooseStart(lead, 3, "10:00");
  await request.click();
  await expect(lead.locator("#notice")).toContainText("Requested");

  // The same button once more: another trial, not a session for 4 to 5 players.
  await to(lead, "Request a session");
  await expect(trial).toBeEnabled();
  await expect(trial).toBeChecked();
  await expect(lead.locator("#price")).toContainText("The trial is free");
  await expect(request).toHaveText("Request a free trial: 0 EUR");
  await shot(lead, "trial-2-again");
  await chooseStart(lead, 4, "10:00");
  await request.click();
  await expect(lead.locator("#bookings > li")).toHaveCount(2);

  // One is booked, and there is a credit for a paid session: a new page still offers the trial.
  await confirmRequest(address);
  await ask("/operator/credits", { email: address, product: "medium", change: 1 });
  await lead.reload();
  await expect(lead.locator("#credits")).toContainText("1 × Session, 6 to 7 players");
  await to(lead, "Request a session");
  await expect(trial).toBeEnabled();
  await expect(trial).toBeChecked();
  await chooseStart(lead, 5, "10:00");
  await request.click();
  await expect(lead.locator("#bookings > li")).toHaveCount(3);

  const kept = await stored();
  expect(kept.map((b) => b.kind)).toEqual(["trial", "trial", "trial"]);
  expect(kept.map((b) => b.due)).toEqual([undefined, undefined, undefined]);
  for (const { mail } of mails.slice(before)) {
    expect(`${mail.subject}\n${mail.text}`).not.toMatch(/EUR|\bpa(y|id)|invoice/i);
  }
  await expect(lead.locator("#bookings")).not.toContainText(/EUR|\bpa(y|id)|invoice/i);

  await to(lead, "Request a session");
  // What is asked for changes only by the lead's hand, and the button says it.
  await lead.getByRole("radio", { name: /Play session/ }).check();
  await expect(request).toHaveText(/^Request a play session, 6 to 7 players: covered by/);
  await lead.getByRole("radio", { name: /^8 to 10 players/ }).check();
  await expect(request).toHaveText(/^Request a play session, 8 to 10 players: 199 EUR$/);
  await expect(lead.locator("#price")).toContainText("No VAT is charged (§ 19 UStG)");
  await expect(lead.locator("body")).not.toContainText("VAT included");
  await shot(lead, "trial-3-play");

  // The page of another day, with other prices: it is told to reload, and nothing is booked.
  await home(lead);
  // What was just asked for stands last.
  await lead.locator("#bookings > li").last().getByRole("button").last().click();
  await lead.getByRole("button", { name: "Cancel request" }).click();
  await lead.getByRole("button", { name: "Confirm: cancel request" }).click();
  await expect(lead.locator("#notice")).toContainText("Cancelled");
  await to(lead, "Request a session");
  await lead.getByRole("radio", { name: /^6 to 7 players/ }).check();
  await chooseStart(lead, 6, "10:00");
  for (const [name, value] of Object.entries({
    company: "Muster Testfirma GmbH",
    street: "Beispielweg 1",
    zip: "00000",
    city: "Musterstadt",
  })) {
    await lead.locator(`#${name}`).fill(value);
  }
  await lead.route("**/bookings", (route) =>
    route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), prices: {} }) }),
  );
  await request.click();
  await expect(lead.locator("#problem")).toContainText("out of date. Reload it");
  expect((await stored()).filter((b) => b.kind === "play")).toEqual([]);
  await lead.unroute("**/bookings");

  // The one credit is promised once.
  await request.click();
  await expect(lead.locator("#booking")).toContainText("Price: 149 EUR");
  await to(lead, "Request a session");
  await expect(request).toHaveText("Request a play session, 6 to 7 players: 149 EUR");
  await shot(lead, "trial-4-promised");
  await fits(lead);
  await trial.check();
  await expect(request).toHaveText("Request a free trial: 0 EUR");
  expect(errors).toEqual([]);
});

test("less than 24 hours before the start nothing comes back, and the page says so first (#115)", async ({
  browser,
}) => {
  ahead = 0;
  const address = "late@example.test";
  const lead = await leadPage(browser, address);
  await ask("/operator/credits", { email: address, product: "small", change: 1 });
  await lead.reload();
  const conditions = lead.locator("#conditions");
  const request = lead.locator("#book-button");
  await to(lead, "Request a session");
  await expect(conditions).toBeEmpty();
  const terms = lead.locator("#terms");
  await expect(terms).toBeHidden();
  await lead.getByRole("radio", { name: /Play session/ }).check();
  await chooseStart(lead, 5, "10:00");
  await expect(conditions).toContainText(
    /money or credit until .*10:00, only credit until .*10:00, then nothing/,
  );
  // The four steps are on the page; the rest is closed until somebody wants to read it.
  await expect(terms.getByRole("listitem")).toHaveCount(4);
  await expect(terms).toContainText("80% of what you paid as money, or 100% as credit");
  await expect(terms.getByText("flat-rate compensation")).toBeHidden();
  await terms.scrollIntoViewIfNeeded();
  await shot(lead, "cancel-1-request-free");
  await terms.getByText("Read more").click();
  await expect(terms.getByText("flat-rate compensation")).toBeVisible();
  await expect(terms.getByRole("heading", { name: "No statutory right" })).toBeVisible();
  // Less than a day ahead, and more than the quarter of an hour that a request needs.
  await chooseStart(lead, 1, new Date().getHours() < 23 ? "00:00" : "10:00");
  await expect(conditions).toContainText("nothing comes back if you cancel, and you cannot change");
  await shot(lead, "cancel-2-request-short-notice");
  for (const [name, value] of Object.entries({
    company: "Muster Testfirma GmbH",
    street: "Beispielweg 1",
    zip: "00000",
    city: "Musterstadt",
  })) {
    await lead.locator(`#${name}`).fill(value);
  }
  // A page from before the conditions books nothing.
  await lead.route("**/bookings", (route) => {
    const { freeHours, ...old } = route.request().postDataJSON();
    expect(freeHours).toBe(24);
    return route.continue({ postData: JSON.stringify(old) });
  });
  await request.click();
  await expect(lead.locator("#problem")).toContainText("out of date. Reload it");
  await lead.unroute("**/bookings");
  await request.click();
  const row = lead.locator("#booking");
  await expect(row).toContainText("Until you have paid, you can withdraw it at no cost");
  expect(mails.at(-2)!.mail.text).toContain("Until you have paid you can withdraw it at no cost");

  // Paid by the credit.
  await confirmRequest(address);
  expect(mail().text).toContain("if you cancel: nothing comes back any more");
  await lead.reload();
  await expect(row).toContainText("Binding: nothing comes back if you cancel now");
  await expect(row.getByRole("button", { name: "Change time" })).toHaveCount(0);
  await row.getByRole("button", { name: "Cancel booking" }).click();
  const second = row.getByRole("button", {
    name: "Confirm: cancel booking, nothing comes back",
  });
  await expect(second).toBeVisible();
  await shot(lead, "cancel-3-second-tap");
  await lead.setViewportSize({ width: 375, height: 812 });
  await shot(lead, "cancel-3b-second-tap-phone");
  await fits(lead);
  await lead.setViewportSize({ width: 1440, height: 900 });

  // A page that says nothing about it cancels nothing.
  await lead.route("**/bookings/*", (route) =>
    route.continue({ url: route.request().url().split("?")[0]! }),
  );
  await second.click();
  await expect(lead.locator("#problem")).toContainText("out of date. Reload it");
  await expect(row).toContainText("Confirmed");
  await lead.unroute("**/bookings/*");
  await row.getByRole("button", { name: "Cancel booking" }).click();
  await second.click();
  await expect(lead.locator("#notice")).toContainText("Cancelled");
  await expect(row).toContainText("What was paid does not come back");
  await to(lead, "Account");
  await expect(lead.locator("#credits")).toContainText("None.");
  expect(mail().text).toContain("so nothing comes back: the full price is due");
  await shot(lead, "cancel-4-cancelled-late");

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const panel = await context.newPage();
  await panel.addInitScript((token) => localStorage.setItem("cc.account.token", token), operator);
  await panel.goto(`http://localhost:${ports.admin}/operator.html`);
  await panel.locator("#search").fill(address);
  const line = panel.locator("#archived tr.line");
  await expect(line).toContainText("Cancelled late");
  await expect(line).toContainText("Paid, kept");
  await expect(line.getByRole("button", { name: "Invoice" })).toBeVisible();
  await line.getByRole("button", { name: "Cancelled late" }).click();
  await expect(panel.locator("#archived .history")).toContainText(
    "The team lead cancelled it less than 24 hours before the start.",
  );
  await shot(panel, "cancel-5-panel");
  expect(errors).toEqual([]);
});

test("the lead chooses money or credit, and takes money for what we cancelled (#115)", async ({
  browser,
}) => {
  ahead = 0;
  const address = "choice@example.test";
  const lead = await leadPage(browser, address);
  const row = lead.locator("#booking");
  const request = async (days: number): Promise<void> => {
    await to(lead, "Request a session");
    await lead.getByRole("radio", { name: /Play session/ }).check();
    await chooseStart(lead, days, "10:00");
    for (const [name, value] of Object.entries({
      company: "Muster Testfirma GmbH",
      street: "Beispielweg 1",
      zip: "00000",
      city: "Musterstadt",
    })) {
      await lead.locator(`#${name}`).fill(value);
    }
    await lead.locator("#book-button").click();
    await expect(row).toContainText("Waiting for our answer");
    await confirmRequest(address);
    await lead.reload();
    await row.getByRole("button", { name: /^Pay / }).click();
    await row.getByRole("button", { name: /^Confirm: pay/ }).click();
    await expect(row).toContainText("Send the link to your team");
  };

  // Within the 14 days: all of it. The later steps are closed.
  await request(28);
  await expect(row).toContainText(/if you cancel until .*: everything you paid, as money or as/);
  await expect(row.getByText(/80% of what you paid as money/)).toBeHidden();
  await row.getByText("Read more").click();
  await expect(row.getByText(/80% of what you paid as money/)).toBeVisible();
  const money = row.getByRole("button", { name: "Cancel for the money" });
  await money.click();
  await expect(
    row.getByRole("button", {
      name: /^Confirm: cancel for the money, all of what you paid \(\d+\.00 EUR\) comes back/,
    }),
  ).toBeVisible();
  // What was opened stays open when the page is drawn again.
  await expect(row.getByText(/80% of what you paid as money/)).toBeVisible();

  // After them: the choice.
  ahead = 16 * 24 * 60 * 60 * 1000;
  await lead.clock.setFixedTime(Date.now() + ahead);
  await lead.reload();
  await expect(row).toContainText(/if you cancel until .*: 80% of what you paid as money, or/);
  const part = row.getByRole("button", { name: "Cancel for 80% as money" });
  await expect(part).toBeVisible();
  await expect(row.getByRole("button", { name: "Cancel for a credit" })).toBeVisible();
  await part.click();
  const second = row.getByRole("button", { name: /^Confirm: cancel for 80% as money, 80% of/ });
  await expect(second).toBeVisible();
  await second.scrollIntoViewIfNeeded();
  await shot(lead, "choice-1-account");
  await lead.setViewportSize({ width: 375, height: 812 });
  await shot(lead, "choice-1b-account-phone");
  await fits(lead);
  await lead.setViewportSize({ width: 1440, height: 900 });
  await second.click();
  await expect(lead.locator("#notice")).toContainText("Cancelled");
  await expect(row).toContainText(/\d+\.\d0 EUR goes back the way you paid, by /);
  await expect(row).toContainText("80% of what was paid with money goes back.");
  expect(mail().text).toContain("80% of what you paid with money, the way you paid");
  await shot(lead, "choice-2-money-on-its-way");
  await to(lead, "Account");
  await expect(lead.locator("#credits")).toContainText("None.");

  // We cancel one: it is there as credit, and the lead takes the money.
  ahead = 0;
  await lead.clock.setFixedTime(Date.now());
  await lead.reload();
  await request(9);
  const { bookings } = await ask("/operator/bookings");
  const mine = (bookings as { id: string; email: string; state: string }[]).find(
    (b) => b.email === address && b.state === "booked",
  )!;
  await ask(`/operator/bookings/${mine.id}`, undefined, "DELETE");
  await lead.reload();
  await expect(row).toContainText("It is back as credit.");
  await row.getByRole("button", { name: "Take the money instead" }).click();
  await shot(lead, "choice-3-instead");
  await row.getByRole("button", { name: /^Confirm: take the money instead/ }).click();
  await expect(row).toContainText("goes back the way you paid");
  await expect(row.getByRole("button", { name: /money instead/ })).toHaveCount(0);
  await to(lead, "Account");
  await expect(lead.locator("#credits")).toContainText("None.");
  expect(errors).toEqual([]);
});

test("older sessions have a screen of their own, and a service without histories takes nothing away", async ({
  browser,
}) => {
  ahead = 0;
  const lead = await leadPage(browser, "many@example.test");
  await lead.setViewportSize({ width: 375, height: 812 });
  // As a service from before the histories answers: one that runs, and five that are past.
  const booking = (id: string, days: number, more: object) => ({
    ...{ id, kind: "trial", pictures: { on: true, list: [] }, ...more },
    start: new Date(Date.now() + days * DAY - 60_000).toISOString(),
    end: new Date(Date.now() + days * DAY + 59 * 60_000).toISOString(),
  });
  const link = `http://localhost:${ports.game}/?code=ABCDE`;
  await lead.route("**/account?*", async (route) => {
    const answer = await (await route.fetch()).json();
    answer.bookings = [
      ...[5, 4, 3, 2, 1].map((n) => booking(`p${n}`, -n, { state: "over" })),
      booking("now", 0, { state: "booked", link, adminKey: "key" }),
    ];
    await route.fulfill({ json: answer });
  });
  await lead.reload();
  const rows = lead.locator("#bookings > li");
  const past = lead.locator("#past > li");
  // The running one; the five that are past are one line, until they are asked for.
  await expect(rows).toHaveCount(1);
  await expect(past.first()).toBeHidden();
  const way = lead.getByRole("button", { name: /^Past sessions 5/ });
  await way.press("Enter");
  await expect(past).toHaveCount(5);
  await expect(past.first()).toBeVisible();
  await expect(past.first()).toContainText("Over");
  await shot(lead, "past-sessions");
  await fits(lead);
  await about(lead, "Free trial");
  await expect(lead.getByRole("button", { name: "Switch pictures off" })).toBeVisible();
  await expect(lead.locator("#booking .steps")).toHaveCount(0);
  await home(lead);
  await expect(past.first()).toBeHidden();
  for (const screen of ["booking/now", "booking/p1", "past", "request", "account"])
    await waysBack(lead, screen, "‹ Your bookings");
  expect(errors).toEqual([]);
});

test("past sessions say how far the team got, and the best so far (#125)", async ({ browser }) => {
  ahead = 0;
  const address = "record@example.test";
  const lead = await leadPage(browser, address);
  await lead.setViewportSize({ width: 390, height: 844 });
  await ask("/operator/credits", { email: address, product: "full", change: PLAYED.length });
  const token = await lead.evaluate(() => localStorage.getItem("cc.account.token"));
  const own = async (path: string, body?: unknown): Promise<Record<string, unknown>> => {
    const response = await fetch(`http://127.0.0.1:${ports.account}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    expect(response.ok).toBe(true);
    return (await response.json()) as Record<string, unknown>;
  };
  const billing = {
    ...{ company: "Muster Testfirma GmbH", street: "Beispielweg 1", zip: "00000" },
    ...{ city: "Musterstadt", country: "DE" },
  };
  const starts = PLAYED.map((_, i) =>
    new Date(Date.now() + (i + 1) * DAY).setUTCHours(13, 0, 0, 0),
  );
  for (const start of starts) {
    const asked = { kind: "play", size: "full", start: new Date(start).toISOString() };
    await own("/bookings", { ...asked, billing, prices: { full: 199 }, freeHours: 24 });
    await confirmRequest(address);
  }
  const links = ((await own("/account?zone=UTC")).bookings as Booking[]).map(({ link }) => link!);
  const past = lead.locator("#past > li");
  const best = lead.locator("#best");
  for (const [i, played] of PLAYED.entries()) {
    ahead = starts[i]! + 60 * 60_000 - Date.now();
    if (played) expect((await tellPlayed(ports.account, links[i]!, played)).status).toBe(204);
    ahead += 4 * 60 * 60_000;
    if (i > 0) continue;
    // One alone is no best.
    await lead.reload();
    await to(lead, "Past sessions");
    await expect(past).toHaveCount(1);
    await expect(best).toBeHidden();
  }
  await lead.reload();
  await home(lead);
  await to(lead, "Past sessions");
  await expect(past).toHaveCount(4);
  for (const [i, words] of ["No result", "Floor 7", "Won", "Floor 4"].entries()) {
    await expect(past.nth(i)).toContainText(words);
  }
  await expect(best).toContainText("Sessions won1 of 3");
  await expect(best).toContainText("Secrets found6 of 9");
  await fits(lead);
  await shot(lead, "record-past-sessions");
  const booking = lead.locator("#booking");
  const open = async (at: number): Promise<void> => {
    await to(lead, "Past sessions");
    await past.nth(at).getByRole("button").click();
    await arrived(lead, "Your booking");
  };
  await open(1);
  await expect(booking).toContainText("How far your team got");
  await expect(booking).toContainText("Deepest floorFloor 7 of 9");
  await expect(booking).toContainText("Bosses beaten2 of 4");
  await expect(booking).toContainText("Time played2 h 52 min");
  await expect(booking).toContainText("deleted with it or with your account");
  await fits(lead);
  await shot(lead, "record-session");
  // From an older game server: what it has not counted is not said to be none.
  await open(3);
  await expect(booking).toContainText("Deepest floorFloor 4 of 9");
  await expect(booking).not.toContainText("Bosses beaten");
  await open(0);
  await expect(booking).toContainText("No result: nobody played, or it was not counted.");
  await shot(lead, "record-no-result");
  expect(errors).toEqual([]);
});

test("a picture of a fight reaches the lead, and the lead's mail", async ({ browser }) => {
  // Drawn without a graphics chip, and a picture is asked for once a minute at most.
  test.setTimeout(8 * 60_000);
  ahead = 0;
  const address = "pictures@example.test";
  const open = async (width: number, height: number): Promise<Page> => {
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  };
  await ask(
    "/operator/settings",
    {
      ...{ name: "Erika Muster", street: "Weg 2", zip: "00000", city: "Musterstadt" },
      ...{ country: "DE", email: "billing@example.test", taxNumber: "000/000/00000", vatId: "" },
      ...{ iban: "DE02120300000000202051", bic: "", accountHolder: "", paymentDays: 14 },
      ...{ replyTo: "reply@example.test", smallBusiness: true },
    },
    "PUT",
  );
  const lead = await open(375, 812);
  await lead.goto(`http://localhost:${ports.admin}/account.html`);
  await lead.locator("#email").fill(address);
  await lead.getByRole("button", { name: "Send me a code" }).click();
  await expect(lead.locator("#enter-code")).toBeVisible();
  await lead.locator("#code").fill(/\d{6}/.exec(mail().text)![0]);
  await lead.getByRole("button", { name: "Sign in" }).click();
  await to(lead, "Request a session");
  await lead.getByRole("radio", { name: /Free trial/ }).check();
  await chooseStart(lead, 1, "09:00");
  await lead.locator("#book-button").click();
  const trial = lead.locator("#booking", { hasText: "Free trial" });
  await expect(trial).toContainText("Pictures of the best fights are taken");
  await trial.getByRole("button", { name: "Switch pictures off" }).click();
  await expect(trial).toContainText("No pictures are taken.");
  await trial.getByRole("button", { name: "Take pictures" }).click();
  await expect(trial).toContainText("Pictures of the best fights are taken");
  await confirmRequest(address);
  await lead.reload();
  const link = await trial.getByLabel("Session link").inputValue();
  await shot(lead, "pictures-1-booking");
  await fits(lead);

  ahead = new Date(`${dayIn(1)}T09:00:00`).getTime() - Date.now() + 60_000;
  const player = await open(640, 400);
  await player.goto(`${link}&lights=off`);
  await expect(player.locator("#join .pictures")).toContainText(
    "They show no names, chat or voice",
  );
  await shot(player, "pictures-2-join");
  await player.locator("#join input[name=name]").fill("Ada Lovelace");
  await player.locator("#join input[name=name]").press("Enter");
  await expect(player.locator("#pictures")).toContainText("Your team lead can switch this off");
  await shot(player, "pictures-3-told");

  await lead.reload();
  await expect(trial).toContainText("Running now");
  await trial.getByRole("link", { name: "Open the session" }).click();
  await lead.getByRole("button", { name: /^Start/ }).click();
  await expect(lead.locator("#session .screens")).toContainText("The Surface");
  await shot(lead, "pictures-4-controls");
  const session = games.sessions.get(new URL(link).searchParams.get("code")!)!;
  await expect
    .poll(
      () => {
        // A fight that nobody loses, for as long as it takes to be drawn.
        const hero = session.world.heroes[0]!;
        hero.health = 100;
        const { enemies } = session.world;
        for (const enemy of enemies) if (enemy.health > 0) enemy.health = enemy.maxHealth;
        for (let i = enemies.length; i < 12; i++) {
          const angle = (i / 12) * Math.PI * 2;
          const [x, y] = [hero.x + Math.cos(angle) * 90, hero.y + Math.sin(angle) * 90];
          addEnemy(session.world, i % 3 ? EnemyType.Mudling : EnemyType.Puffcap, x, y);
        }
        return pictures.files.size;
      },
      { timeout: 4 * 60_000, intervals: [500] },
    )
    .toBe(1);
  if (process.env.SHOTS) {
    writeFileSync(`${process.env.SHOTS}/pictures-5-taken.jpg`, [...pictures.files.values()][0]!);
  }

  await lead.getByRole("button", { name: "Leave" }).click();
  await about(lead, "Free trial");
  await trial.getByRole("button", { name: "Look at the pictures (1)" }).click();
  const image = lead.locator("#pictures img");
  await expect(image).toBeVisible();
  const sides = (of: Page, list: string) =>
    of
      .locator(`${list} img`)
      .evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  await expect.poll(() => sides(lead, "#pictures")).toEqual([1280, 720]);
  await expect(lead.getByRole("link", { name: "Save picture 1" })).toBeVisible();
  await shot(lead, "pictures-6-lead");
  await fits(lead);

  const boss = await open(1440, 900);
  await boss.addInitScript((token) => localStorage.setItem("cc.account.token", token), operator);
  await boss.goto(`http://localhost:${ports.admin}/operator.html`);
  const theirs = boss.locator("#bookings tr.line", { hasText: address });
  await theirs.getByRole("button", { name: "Pictures (1)" }).click();
  await expect(boss.locator("#thanks-body")).toHaveValue(/Attached: 1 picture of your/);
  await expect.poll(() => sides(boss, "#thanks-pictures")).toEqual([1280, 720]);
  await boss.getByLabel("Attach picture 1").uncheck();
  await expect(boss.locator("#thanks-send")).toBeDisabled();
  await boss.getByLabel("Attach picture 1").check();
  await boss.locator("#thanks-subject").fill("Thank you, and a picture");
  await shot(boss, "pictures-7-operator");
  await fits(boss);
  const before = mails.length;
  await boss.getByRole("button", { name: "Send the mail" }).click();
  expect(mails).toHaveLength(before);
  await boss.getByRole("button", { name: "Confirm: send the mail" }).click();
  await expect(boss.locator("#notice")).toContainText(`The thank-you mail to ${address} is sent.`);
  expect(mails).toHaveLength(before + 1);
  expect(mails.at(-1)!.address).toBe(address);
  expect(mail().subject).toBe("Thank you, and a picture");
  expect(mail().attachments!.map(({ name }) => name)).toEqual(["wickwardens-1.jpg"]);
  await expect(theirs).toContainText("Thank-you mail sent");

  // Off deletes them, and the players hear of it.
  session.world.enemies = [];
  await lead.getByRole("button", { name: "Back to the booking" }).click();
  await trial.getByRole("button", { name: "Switch pictures off and delete them" }).click();
  await trial.getByRole("button", { name: "Confirm: switch pictures off" }).click();
  await expect(trial).toContainText("No pictures are taken.");
  await expect(lead.locator("#gallery")).toBeHidden();
  expect(pictures.files.size).toBe(0);
  await expect(player.locator("#pictures")).toContainText("Pictures are switched off");
  expect(errors).toEqual([]);
});

test("whoever reads the mails signs in, however many codes others ask for", async ({ browser }) => {
  ahead = 0;
  const address = "wanted@example.test";
  for (let place = 0; place < 5; place++) {
    const response = await fetch(`http://127.0.0.1:${ports.account}/signin/code`, {
      method: "POST",
      headers: { "X-Test-Source": `10.0.0.${place}` },
      body: JSON.stringify({ email: address }),
    });
    expect(response.status).toBe(202);
  }
  const long = /long code: (\S+)/.exec(mail().text)![1]!;
  const page = await (await browser.newContext()).newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const ask = async (): Promise<void> => {
    await page.locator("#email").fill(address);
    await page.getByRole("button", { name: "Send me a code" }).click();
    await expect(page.locator("#enter-code")).toBeVisible();
  };
  await page.goto(`http://localhost:${ports.admin}/account.html`);
  await ask();
  await expect(page.locator("#sent-to")).toContainText("The newest mail from us has a long code");
  await shot(page, "long-code");
  await page.getByLabel("The long code from the newest mail").fill(long);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#who")).toContainText(address);

  // Also where the field asks for the six digits, it takes the whole long code.
  await expect(page.locator("#code")).toHaveAttribute("maxlength", "24");

  // This browser is known now: it gets its codes, whatever others do.
  await to(page, "Account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await ask();
  await expect(page.locator("#sent-to")).toContainText("We mailed a code");
  await page.getByLabel("The 6 digits from the mail").fill(/\d{6}/.exec(mail().text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#who")).toContainText(address);
  expect(errors).toEqual([]);
});

test("the lead's own link from the mail leads through the sign-in to the controls", async ({
  browser,
}) => {
  ahead = 0;
  const email = "own-link@example.test";
  const service = `http://127.0.0.1:${ports.account}`;
  // A place of its own: the tests before have used up what one place may ask for in an hour.
  const place = { "X-Test-Source": "10.0.1.1" };
  const post = async (path: string, body: object, token = "") =>
    (
      await fetch(`${service}${path}`, {
        method: "POST",
        headers: { ...place, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      })
    ).json() as Promise<Record<string, string>>;
  const { ticket } = await post("/signin/code", { email });
  const code = /\d{6}/.exec(mail().text)![0];
  const { token } = await post("/signin", { email, code, ticket });
  const start = new Date(Math.ceil(Date.now() / DAY) * DAY + 2 * DAY).toISOString();
  await post("/bookings", { kind: "trial", start }, token);
  await confirmRequest(email);
  const own = /do not send it to your players\):\n(\S+)/.exec(mail().text)![1]!;

  // A browser that is not signed in.
  const page = await (await browser.newContext()).newPage();
  await page.route("**/signin/code", (route) =>
    route.continue({ headers: { ...route.request().headers(), ...place } }),
  );
  await page.goto(own);
  await page.locator("#email").fill(email);
  // Past the one code a minute.
  ahead += 61_000;
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#sent-to")).toContainText("We mailed a code");
  await page.locator("#code").fill(/\d{6}/.exec(mail().text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#session-about")).toContainText(
    "The controls open 10 minutes before the start.",
  );
  expect(page.url()).toBe(own);

  // Once its time has come the same address has the controls.
  ahead = Date.parse(start) - Date.now() + 60_000;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Nobody is here yet" })).toBeVisible();
  ahead = 0;
});

test("moved or cancelled while the first are early: lead and player read why it closed", async ({
  browser,
}) => {
  ahead = 0;
  const email = "early@example.test";
  const service = `http://127.0.0.1:${ports.account}`;
  const send = async (path: string, body: object, token = "") =>
    (
      await fetch(`${service}${path}`, {
        method: "POST",
        headers: {
          "X-Test-Source": "10.0.1.2",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      })
    ).json() as Promise<Record<string, string>>;
  const { ticket } = await send("/signin/code", { email });
  const code = /\d{6}/.exec(mail().text)![0];
  const { token } = await send("/signin", { email, code, ticket });
  const start = Math.ceil(Date.now() / DAY) * DAY + 2 * DAY;
  const asked = { kind: "trial", start: new Date(start).toISOString() };
  const { id } = await send("/bookings", asked, token);
  await confirmRequest(email);
  const link = /https?:\/\/\S+[?&]code=\S+/.exec(mail().text)![0];
  const early = (at: number): void => void (ahead = at - Date.now() - 5 * 60_000);

  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addInitScript((mine) => localStorage.setItem("cc.account.token", mine), token!);
  const lead = await context.newPage();
  const player = await context.newPage();
  early(start);
  await player.goto(`${link}&lights=off`);
  await player.locator("#join button[type=submit]").click();
  await expect(player.locator("#party li")).toHaveCount(1);
  await lead.goto(`http://localhost:${ports.admin}/account.html?session=${id}`);
  const title = (name: string) => lead.getByRole("heading", { name });
  await expect(title("1 of 2 is here")).toBeVisible();

  const later = start + 60 * 60_000;
  await ask(`/operator/bookings/${id}`, { start: new Date(later).toISOString() }, "PUT");
  await expect(title("This session was moved")).toBeVisible();
  await expect(player.getByText("This session was moved")).toBeVisible();
  await shot(lead, "early-lead-moved");
  await lead.getByRole("button", { name: "Connect again" }).click();
  await expect(lead.locator("#session-about")).toContainText("The controls open 10 minutes before");

  early(later);
  // Whoever was in before comes in again without the form.
  await player.reload();
  await expect(player.locator("#party li")).toHaveCount(1);
  await lead.reload();
  await expect(title("1 of 2 is here")).toBeVisible();
  await ask(`/operator/bookings/${id}`, undefined, "DELETE");
  await expect(title("This session is closed")).toBeVisible();
  await expect(player.getByText("This session does not take place")).toBeVisible();
  await shot(lead, "early-lead-closed");
  await context.close();
  ahead = 0;
});

test("on a phone's home screen the bookings open like an app, and no booking or key is saved", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chromium tells what it makes of the manifest.");
  const page = await (await browser.newContext()).newPage();
  const site = `http://localhost:${ports.admin}/`;
  const phone = await page.context().newCDPSession(page);
  // From wherever it is added: also from a running session, or as the link of one was opened.
  for (const from of [
    "account.html",
    "account.html?session=abc#setup/link",
    "account.html?code=ABCDE",
    "",
  ]) {
    await page.goto(site + from);
    const { url, errors: wrong, data } = await phone.send("Page.getAppManifest");
    expect(url).toBe(`${site}home/manifest.json`);
    expect(wrong).toEqual([]);
    const manifest = JSON.parse(data!) as Record<string, string> & {
      icons: { src: string; sizes: string }[];
    };
    const at = (path: string): string => new URL(path, url).href;
    expect(at(manifest.start_url!)).toBe(`${site}account.html`);
    expect(at(manifest.scope!)).toBe(site);
    expect(manifest).toMatchObject({ display: "standalone", orientation: "portrait" });
    // The browser's own word on whether it could be installed.
    const { installabilityErrors } = await phone.send("Page.getInstallabilityErrors");
    // What a test opens is a private window, which is the one thing it may mind.
    const minded = installabilityErrors.map(({ errorId }) => errorId);
    expect(minded.filter((id) => id !== "in-incognito")).toEqual([]);
    for (const { src, sizes } of manifest.icons) {
      const size = await page.evaluate(async (icon) => {
        const image = await createImageBitmap(await (await fetch(icon)).blob());
        return `${image.width}x${image.height}`;
      }, at(src));
      expect(size).toBe(sizes);
    }
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute(
      "content",
      "yes",
    );
    const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    expect((await page.request.get(new URL(touch!, page.url()).href)).ok()).toBe(true);
  }
  // The operator panel is for a desktop.
  await page.goto(`${site}operator.html`);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  await page.close();
});

test("the lead's pages are whole on an iPad, by touch, upright and sideways", async ({
  browser,
}) => {
  ahead = 0;
  const { id } = (await ask("/operator/tests", {})) as { id: string };
  const seen: string[] = [];
  const upright = { width: 820, height: 1180 };
  const context = await browser.newContext({ viewport: upright, hasTouch: true });
  await context.addInitScript((token) => localStorage.setItem("cc.account.token", token), operator);
  const page = await context.newPage();
  page.on("pageerror", (error) => seen.push(error.message));
  const bothWays = async (): Promise<void> => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await fits(page);
    await page.setViewportSize(upright);
    await fits(page);
  };
  const site = `http://localhost:${ports.admin}/`;
  await page.goto(`${site}account.html`);
  await expect(page.getByRole("heading", { name: "Your bookings" })).toBeVisible();
  await bothWays();
  await page.getByRole("button", { name: /^Request a session/ }).tap();
  await arrived(page, "Request a session");
  await bothWays();

  await page.goto(`${site}account.html?session=${id}`);
  const controls = page.locator("#session .screens");
  await expect(controls).toContainText("Nobody is here yet");
  await shot(page, "ipad-lead");
  for (const tab of ["Party", "Setup", "Now"]) {
    await controls.getByRole("navigation").getByRole("button", { name: tab, exact: true }).tap();
    await expect(controls.getByRole("navigation")).toBeInViewport();
    await bothWays();
  }

  await page.goto(`${site}operator.html`);
  await expect(page.locator("#who")).toContainText(OPERATOR);
  await bothWays();
  await shot(page, "ipad-operator");
  await page.goto(`${site}check.html`);
  await expect(page.getByRole("button", { name: "Start the test" })).toBeVisible();
  await bothWays();
  expect(seen).toEqual([]);
  await context.close();
});

test("while the game server is off, player and lead see that it starts, and go on by themselves", async ({
  browser,
}) => {
  ahead = 0;
  const { id, link } = (await ask("/operator/tests", {})) as { id: string; link: string };
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const page = async (): Promise<Page> => {
    const made = await context.newPage();
    made.on("pageerror", (error) => errors.push(error.message));
    return made;
  };
  await games.close();
  const player = await page();
  await player.goto(link, { waitUntil: "commit" });
  // Before any of the art is here.
  await expect(player.locator("#loading .brazier")).toBeVisible();
  await expect(player.locator("#loading h1")).toHaveText("The game server is starting");
  await shot(player, "waking-player");

  const lead = await page();
  await lead.addInitScript(
    ([token]) => localStorage.setItem("cc.account.token", token!),
    [operator],
  );
  await lead.goto(`http://localhost:${ports.admin}/account.html?session=${id}`);
  await expect(lead.locator("#waking h2")).toHaveText("The game server is starting");
  await expect(lead.locator("#wait-link input")).toHaveValue(link);
  await shot(lead, "waking-lead");

  games = await startGameServer({
    port: ports.server,
    bookings: accountBookings(`http://127.0.0.1:${ports.account}`, "test server key"),
    pictures: accountPictures(`http://127.0.0.1:${ports.account}`, "test server key"),
  });
  await expect(player.locator("#join")).toBeVisible();
  await expect(player.locator("#loading")).toBeHidden();
  await expect(lead.getByRole("heading", { name: "Nobody is here yet" })).toBeVisible();
  await player.locator("#join button[type=submit]").click();
  await expect(player.locator("#party li")).toHaveCount(1);
  await expect(player.locator("#loading")).toBeHidden();

  // Off again for longer: the controls are not given up.
  await games.close();
  await expect(
    lead.getByRole("heading", { name: "The game server does not answer" }),
  ).toBeVisible();
  games = await startGameServer({
    port: ports.server,
    bookings: accountBookings(`http://127.0.0.1:${ports.account}`, "test server key"),
    pictures: accountPictures(`http://127.0.0.1:${ports.account}`, "test server key"),
  });
  await expect(lead.getByRole("heading", { name: /here$/ })).toBeVisible();

  // Off for good after the end: nothing "may be starting" any more.
  const code = new URL(link).searchParams.get("code")!;
  games.sessions.get(code)!.cancel();
  await expect(lead.getByText("The time of this session is over.")).toBeVisible();
  await games.close();
  await expect(lead.getByRole("heading", { name: "This session is over" })).toBeVisible();
  await context.close();
});

test("a game that cannot start says so, and what to do", async ({ browser }) => {
  const address = `http://localhost:${ports.game}/`;
  const open = async (): Promise<Page> => (await browser.newContext()).newPage();

  const cut = await open();
  await cut.route("**/assets/atlas/atlas.webp", (route) => route.abort());
  await cut.goto(address);
  await expect(cut.locator("#loading h1")).toHaveText("Some pictures did not arrive");
  await expect(cut.locator("#loading button")).toBeVisible();
  // Nothing goes on behind it.
  const errorsBehind: string[] = [];
  cut.on("pageerror", (error) => errorsBehind.push(error.message));
  const frames = await cut.evaluate(async () => {
    let asked = 0;
    const real = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (call) => (asked++, real(call));
    await new Promise((done) => setTimeout(done, 500));
    return asked;
  });
  expect([frames, errorsBehind]).toEqual([0, []]);

  const half = await open();
  await half.route("**/src/main.ts*", (route) => route.abort());
  await half.goto(address);
  await expect(half.locator("#loading h1")).toHaveText("The game could not start");
  await expect(half.locator("#loading .what")).toContainText("laptop or desktop");

  // A tablet that runs out of graphics memory.
  const lost = await open();
  await lost.goto(address);
  await expect(lost.locator("#loading")).toBeHidden();
  await lost.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    gl!.getExtension("WEBGL_lose_context")!.loseContext();
  });
  await expect(lost.locator("#loading h1")).toHaveText("The picture is gone");
  // The game goes on behind it and must not take the words away.
  await lost.waitForTimeout(1000);
  await expect(lost.locator("#loading h1")).toHaveText("The picture is gone");
});
