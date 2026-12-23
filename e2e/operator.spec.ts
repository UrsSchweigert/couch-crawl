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
    await operator.getByLabel("Day", { exact: true }).selectOption("2");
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

    // The invoice: looked at first, and not sendable without the issuer's details.
    await booking.getByRole("button", { name: "Invoice", exact: true }).click();
    await operator.locator("#draft-company").fill("Muster Testfirma GmbH");
    await operator.locator("#draft-street").fill("Beispielweg 1");
    await operator.locator("#draft-zip").fill("00000");
    await operator.locator("#draft-city").fill("Musterstadt");
    await operator.getByRole("button", { name: "Preview" }).first().click();
    await expect(operator.locator("#draft-missing")).toContainText("iban");
    await expect(operator.getByRole("button", { name: "Send invoice" })).toBeDisabled();
    await operator.getByText("Invoice details", { exact: true }).click();
    for (const [name, value] of Object.entries({
      name: "Erika Mustermann Spiele",
      street: "Musterweg 2",
      zip: "00000",
      city: "Musterstadt",
      email: "billing@example.test",
      replyTo: "reply@example.test",
      taxNumber: "000/000/00000",
      iban: "DE02 1203 0000 0000 2020 51",
    })) {
      await operator.locator(`#set-${name}`).fill(value);
    }
    await operator.getByRole("button", { name: "Save invoice details" }).click();
    await expect(operator.locator("#settings-note")).toHaveText("Saved.");
    await operator.locator("#draft-preview").click();
    await expect(operator.locator("#draft-subject")).toContainText("invoice");
    await expect(operator.locator("#draft-pdf")).toHaveAttribute("href", /^blob:/);
    await shot(operator, `${size}-operator-1c`);
    await fits(operator);
    await operator.getByRole("button", { name: "Send invoice" }).click();
    await operator.getByRole("button", { name: "Confirm: send invoice" }).click();
    await expect(operator.locator("#notice")).toContainText("-0001 sent");
    expect(mail().attachments![0]!.data.subarray(0, 5).toString()).toBe("%PDF-");
    expect(mail().replyTo).toBe("reply@example.test");
    await expect(booking).toContainText("issued");

    // The operator's own words for the mail with the link.
    await operator.getByText("Mail and invoice texts").click();
    await operator.locator("#template").selectOption("released");
    await operator.locator("#template-subject").fill("Your link is here");
    await operator.locator("#template-body").fill("No link");
    await operator.locator("#template-save").click();
    await expect(operator.locator("#problem")).toContainText("placeholder is missing");
    await operator.locator("#template-body").fill("Go: {link}\nStart: {time}");
    await operator.locator("#template-try").click();
    await expect(operator.locator("#template-preview")).toContainText("Go: https://example.com");
    await operator.locator("#template-save").click();
    await expect(operator.locator("#template-note")).toContainText("Saved");
    await shot(operator, `${size}-operator-1d`);
    await fits(operator);

    await booking.getByRole("button", { name: "Mark as paid" }).click();
    await booking.getByRole("button", { name: "Confirm: mark as paid" }).click();
    await expect(booking).toContainText("Confirmed.");
    expect(mail().subject).toBe("Your link is here");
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

    // What was billed did not happen: the panel says so, and the cancellation invoice follows.
    const issued = operator.locator("#invoices li").first();
    await expect(issued).toContainText("send a cancellation invoice");
    await issued.getByRole("button", { name: "Cancellation invoice" }).click();
    await expect(operator.locator("#draft-subject")).toContainText("cancellation invoice");
    await operator.getByRole("button", { name: "Send cancellation invoice" }).click();
    await operator.getByRole("button", { name: "Confirm: send cancellation invoice" }).click();
    await expect(operator.locator("#notice")).toContainText("-0002 sent");
    await expect(operator.locator("#invoices li")).toHaveCount(2);
    await shot(operator, `${size}-operator-2b`);
    await fits(operator);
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
