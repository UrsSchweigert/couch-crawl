/**
 * The operator signs in, sets opening times, grants and takes back credits, confirms, declines,
 * marks as paid, moves and cancels a team lead's requests; somebody else gets nothing. At the width of a phone and of a desktop.
 */
import { expect, test, type Page } from "@playwright/test";
import { MemoryDatabase } from "../services/account/src/database";
import type { Mail } from "../services/account/src/mail";
import { startAccountServer, type AccountServer } from "../services/account/src/server";
import { fakeStore } from "../services/account/src/store";

const DAY = 24 * 60 * 60 * 1000;
const OPERATOR = "operator@example.test";
const mails: { address: string; mail: Mail }[] = [];
const errors: string[] = [];
let accounts: AccountServer;
let database: MemoryDatabase;
let ports: { account: number; admin: number };

// Playwright wants the fixtures as a pattern, also where none is used.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  database = new MemoryDatabase();
  accounts = await startAccountServer({
    port: ports.account,
    database,
    mail: { send: async (address, mail) => void mails.push({ address, mail }) },
    store: fakeStore,
    key: "test key",
    operators: [OPERATOR],
    site: "http://game.example.test/",
  });
});
test.afterEach(async () => {
  await accounts?.close();
});

/** For looking at the pages: `SHOTS=<folder>`. */
async function shot(page: Page, name: string): Promise<void> {
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  }
}

const mail = () => mails.at(-1)!.mail;

/** Nothing sticks out to the side. */
const fits = async (page: Page): Promise<void> =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

async function signIn(page: Page, address: string): Promise<void> {
  await page.locator("#email").fill(address);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(/\d{6}/.exec(mail().text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const stored = () => database.atomically((tx) => tx.opening());

for (const [size, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["desktop", { width: 1440, height: 900 }],
] as const) {
  test(`opening times, credits and bookings on a ${size}`, async ({ browser }) => {
    const open = async (): Promise<Page> => {
      // Without summer time and not UTC, so that the conversion shows.
      const context = await browser.newContext({ viewport, timezoneId: "Asia/Kolkata" });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      return page;
    };
    const panel = `http://localhost:${ports.admin}/operator.html`;
    const address = `lead-${size}@example.test`;

    const other = await open();
    await other.goto(panel);
    await signIn(other, address);
    await expect(other.locator("#refused")).toBeVisible();
    await expect(other.locator("#operator")).toBeHidden();

    const operator = await open();
    await operator.goto(panel);
    await signIn(operator, OPERATOR);
    await expect(operator.locator("#who")).toContainText(OPERATOR);
    await expect(operator.locator("#windows")).toContainText("nothing can be booked");
    await expect(operator.locator("#closed-note")).toContainText("05:30 to 05:30 the day after");

    await operator.getByRole("button", { name: "Add a window" }).click();
    await operator.getByLabel("Day").selectOption("2");
    await operator.getByLabel("From", { exact: true }).fill("10:00");
    await operator.getByLabel("To", { exact: true }).fill("18:00");
    await operator.getByRole("button", { name: "Add a hosting time" }).click();
    const hosted = operator.locator("#hosting li");
    await hosted.getByLabel("Day").selectOption("2");
    await hosted.getByLabel("From", { exact: true }).fill("12:00");
    await hosted.getByLabel("To", { exact: true }).fill("14:00");
    const closed = new Date(Date.now() + 40 * DAY).toISOString().slice(0, 10);
    await operator.locator("#closed-date").fill(closed);
    await operator.getByRole("button", { name: "Add date" }).click();
    await operator.locator("#capacity").fill("2");
    await operator.getByRole("button", { name: "Save opening times" }).click();
    await expect(operator.locator("#hours-note")).toHaveText("Saved.");
    expect(await stored()).toEqual({
      windows: [{ day: 2, from: 270, to: 750 }],
      hosting: [{ day: 2, from: 390, to: 510 }],
      closed: [closed],
      capacity: 2,
    });
    await operator.reload();
    const opens = operator.locator("#windows");
    await expect(opens.getByLabel("From", { exact: true })).toHaveValue("10:00");
    await expect(hosted.getByLabel("From", { exact: true })).toHaveValue("12:00");
    await expect(operator.locator("#closed")).toContainText(closed);
    await operator.getByRole("button", { name: `Remove ${closed}` }).click();
    await operator.getByRole("button", { name: "Save opening times" }).click();
    await expect(operator.locator("#hours-note")).toHaveText("Saved.");
    expect((await stored()).closed).toEqual([]);

    // Credits for the lead, who signed in above.
    await operator.locator("#credit-email").fill(address);
    await operator.locator("#credit-product").selectOption("medium");
    await operator.locator("#credit-count").fill("3");
    await operator.getByRole("button", { name: "Grant" }).click();
    await expect(operator.locator("#credit-result")).toContainText("3 × Session, 6 to 7 players");
    await operator.locator("#credit-count").fill("1");
    await operator.getByRole("button", { name: "Take back" }).click();
    await operator.getByRole("button", { name: "Confirm: take back" }).click();
    await expect(operator.locator("#credit-result")).toContainText("2 × Session, 6 to 7 players");
    await operator.locator("#credit-email").fill("nobody@example.test");
    await operator.getByRole("button", { name: "Grant" }).click();
    await expect(operator.locator("#problem")).toContainText("No account");

    // Two requests, made as the team lead's page would.
    const start = Math.ceil((Date.now() + 2 * DAY) / (15 * 60_000)) * 15 * 60_000;
    await database.atomically((tx) =>
      tx.putBooking({
        id: "b1",
        email: address,
        kind: "play",
        size: "medium",
        host: "kickoff",
        start,
        code: "ABCDE",
        state: "requested",
        held: [],
      }),
    );
    await database.atomically((tx) =>
      tx.putBooking({
        id: "b2",
        email: address,
        kind: "trial",
        start: start + DAY,
        code: "FGHJK",
        state: "requested",
        held: [],
      }),
    );
    await operator.reload();
    const booking = operator.locator("#bookings li", { hasText: "Play session" });
    const trial = operator.locator("#bookings li", { hasText: "Free trial" });
    await expect(booking).toContainText("6 to 7 players, host for the kick-off");
    await shot(operator, `${size}-operator-1`);
    await fits(operator);
    await trial.getByRole("button", { name: "Decline" }).click();
    await trial.getByRole("button", { name: "Confirm: decline" }).click();
    await expect(operator.locator("#notice")).toContainText("Declined");
    expect(mail().subject).toContain("declined");
    // A medium credit pays the session; the host is still to pay.
    await booking.getByRole("button", { name: "Confirm request" }).click();
    await expect(booking).toContainText("Awaiting payment of 50 EUR");
    expect(mail().subject).toContain("payment");
    await shot(operator, `${size}-operator-1b`);
    await fits(operator);
    await booking.getByRole("button", { name: "Mark as paid" }).click();
    await booking.getByRole("button", { name: "Confirm: mark as paid" }).click();
    await expect(booking).toContainText("Confirmed.");
    expect(mail().text).toContain("?code=ABCDE");
    await booking.getByRole("button", { name: "Change time" }).click();
    const day = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10);
    await booking.getByLabel("New start").fill(`${day}T21:15`);
    await booking.getByRole("button", { name: "Move booking" }).click();
    await expect(operator.locator("#notice")).toContainText("Moved");
    await expect(booking).toContainText("21:15 to 01:15");
    expect(mail().subject).toContain("new time");

    await booking.getByRole("button", { name: "Cancel booking" }).click();
    await shot(operator, `${size}-operator-2`);
    await booking.getByRole("button", { name: "Confirm: cancel booking" }).click();
    await expect(operator.locator("#notice")).toContainText("Cancelled");
    expect(mail().subject).toContain("cancelled");
    await operator.locator("#past-title").click();
    await expect(operator.locator("#past")).toContainText("Cancelled");
    await fits(operator);
    await shot(operator, `${size}-operator-3`);

    // The account page offers the panel to the operator only.
    await operator.getByRole("link", { name: "Your own account" }).click();
    await expect(operator.getByRole("link", { name: "Operator panel" })).toBeVisible();
    await operator.getByRole("link", { name: "Operator panel" }).click();
    await operator.getByRole("button", { name: "Sign out" }).click();
    await expect(operator.locator("#ask-code")).toBeVisible();
    await expect(operator.locator("body")).not.toContainText(address);
    expect(errors).toEqual([]);
  });
}
