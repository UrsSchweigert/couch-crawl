/**
 * The operator signs in, sets opening times, grants and takes back credits, confirms, declines,
 * marks as paid, moves and cancels a team lead's requests, and reads the mails with them; somebody
 * else gets nothing. At the width of a phone, an iPad and of a desktop.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { noCredits } from "../packages/protocol/src/tariffs";

import { accessible, reachable } from "./access";
import { MemoryDatabase } from "../services/account/src/database";
import type { Mail } from "../services/account/src/mail";
import { INBOX, MemoryMails } from "../services/account/src/mails";
import { startAccountServer, type AccountServer } from "../services/account/src/server";
import { fakeStore } from "../services/account/src/store";
import { MemoryWatch } from "../services/account/src/watch";

const DAY = 24 * 60 * 60 * 1000;
const OPERATOR = "operator@example.test";
const mails: { address: string; mail: Mail }[] = [];
const errors: string[] = [];
let accounts: AccountServer;
let database: MemoryDatabase;
let received: MemoryMails;
let watch: MemoryWatch;
let ports: { account: number; admin: number };

// Playwright wants the fixtures as a pattern, also where none is used.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  database = new MemoryDatabase();
  received = new MemoryMails();
  watch = new MemoryWatch();
  accounts = await startAccountServer({
    port: ports.account,
    database,
    mail: { send: async (address, mail) => void mails.push({ address, mail }) },
    store: fakeStore,
    key: "test key",
    operators: [OPERATOR],
    received,
    watch,
    replyDomain: "reply.example.test",
    site: "http://game.example.test/",
  });
});
test.afterEach(async () => {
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
  ["tablet", { width: 820, height: 1180 }],
  ["laptop", { width: 1280, height: 720 }],
  ["desktop", { width: 1920, height: 1080 }],
] as const) {
  test(`opening times, credits and bookings on a ${size}`, async ({ browser }) => {
    const open = async (): Promise<Page> => {
      // Without summer time and not UTC, so that the conversion shows.
      const context = await browser.newContext({
        ...{ viewport, timezoneId: "Asia/Kolkata", hasTouch: size === "tablet" },
      });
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
    // Everything that is set once in a while is behind the wheel.
    await expect(operator.locator("#settings-view")).toBeHidden();
    await operator.getByRole("button", { name: "Settings" }).click();
    await expect(operator.locator("#bookings")).toBeHidden();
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

    // The how-to guides, as files with names of their own.
    const guides = operator.locator("#guides");
    await expect(guides.getByRole("button")).toHaveCount(4);
    await expect(guides).toContainText("Not for customers");
    const hosts = operator.waitForEvent("download");
    await guides.getByRole("button", { name: "Download PDF: Host" }).click();
    const file = await hosts;
    expect(file.suggestedFilename()).toBe("Wickwardens-guide-host.pdf");
    expect(
      readFileSync((await file.path())!)
        .subarray(0, 5)
        .toString(),
    ).toBe("%PDF-");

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
    await operator.getByRole("button", { name: "Back to the bookings" }).click();
    await operator.reload();
    const future = operator.locator("#future");
    const booking = future.locator("tr.line", { hasText: /Play, / });
    const trial = future.locator("tr.line", { hasText: "Trial" });
    await expect(booking).toContainText("Play, 6 to 7");
    await expect(booking).toContainText("Kick-off");
    await expect(operator.locator("#waiting")).toHaveText("2 wait for your answer");
    await shot(operator, `${size}-operator-1`);
    await fits(operator);
    await trial.getByRole("button", { name: "Decline" }).click();
    await trial.getByRole("button", { name: "Confirm: decline" }).click();
    await expect(operator.locator("#notice")).toContainText("Declined");
    expect(mail().subject).toContain("declined");
    // A medium credit pays the session; the host is still to pay.
    await booking.getByRole("button", { name: "Confirm" }).click();
    await expect(booking).toContainText("50 EUR open");
    expect(mail().subject).toContain("payment");
    await shot(operator, `${size}-operator-1b`);
    await fits(operator);

    // What happened, in the same line's fold: the request is from before this was written down.
    await booking.getByRole("button", { name: "Awaiting payment" }).click();
    const steps = future.getByRole("region", { name: /^History/ }).locator("li");
    await expect(steps).toHaveCount(2);
    await expect(steps.first()).toContainText(
      /\d\d:\d\dWe confirmed it for .*After credit, 50 EUR left/,
    );
    await expect(steps.last()).toHaveText("Time not recordedThe team lead requested this session.");
    await shot(operator, `${size}-operator-history`);
    await fits(operator);
    await booking.getByRole("button", { name: "Awaiting payment" }).click();

    // The invoice: looked at first, and not sendable without the issuer's details.
    await booking.getByRole("button", { name: "Invoice", exact: true }).click();
    await operator.locator("#draft-company").fill("Muster Testfirma GmbH");
    await operator.locator("#draft-street").fill("Beispielweg 1");
    await operator.locator("#draft-zip").fill("00000");
    await operator.locator("#draft-city").fill("Musterstadt");
    await operator.getByRole("button", { name: "Preview", exact: true }).first().click();
    await expect(operator.locator("#draft-missing")).toContainText("iban");
    await expect(operator.getByRole("button", { name: "Send invoice" })).toBeDisabled();
    await operator.getByRole("button", { name: "Settings" }).click();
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
    expect(mail().replyTo).toContain("@reply.example.test>");
    await operator.getByRole("button", { name: "Back to the bookings" }).click();
    await booking.getByRole("button", { name: "-0001" }).click();
    await expect(future.getByRole("button", { name: "Open PDF" })).toBeVisible();
    await booking.getByRole("button", { name: "-0001" }).click();
    await expect(future.getByRole("button", { name: "Open PDF" })).toHaveCount(0);

    // The operator's own words for the mail with the link.
    await operator.getByRole("button", { name: "Settings" }).click();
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

    // The way back of the browser leads out of the settings too.
    await operator.goBack();
    await booking.getByRole("button", { name: "Mark as paid" }).click();
    const arrived = future.getByLabel("Day the money arrived");
    await expect(arrived).toHaveValue(/^\d{4}-\d\d-\d\d$/);
    await expect(arrived).toHaveValue((await arrived.getAttribute("max"))!);
    await shot(operator, `${size}-operator-1p`);
    await fits(operator);
    await future.getByRole("button", { name: "Confirm: mark as paid" }).click();
    await expect(booking).toContainText("Confirmed");
    expect(mail().subject).toBe("Your link is here");
    expect(mail().text).toContain("?code=ABCDE");
    await expect(booking.getByRole("link", { name: "ABCDE" })).toBeVisible();
    // Only here: whoever opens it is the host.
    await expect(booking.getByRole("button", { name: "Host link" })).toBeVisible();
    expect(mail().text).not.toContain("#host=");

    // The mails: what went out, and an answer that tries to be more than text.
    await booking.getByRole("button", { name: "Sent 3" }).click();
    const sent = future.getByRole("region", { name: "Mails sent to" });
    await expect(sent.locator("details")).toHaveCount(3);
    await sent.getByText("Your link is here").click();
    await expect(sent.locator("pre").first()).toContainText("?code=ABCDE");
    const answered = mails.filter((m) => m.address === address).at(-1)!.mail.replyTo!;
    expect(answered).toContain("@reply.example.test");
    const asked: string[] = [];
    operator.on("request", (request) => asked.push(request.url()));
    await received.put(
      `${INBOX}one`,
      Buffer.from(
        `From: <${address}>\r\nTo: ${answered}\r\nSubject: <b>Re: link</b>\r\n` +
          "Content-Type: text/plain\r\n\r\n" +
          'See <img src="http://evil.example.test/x.png" onerror="document.title=1"> it',
      ),
    );
    await accounts.sweep();
    expect(mails.at(-1)!.address).toBe("reply@example.test");
    await operator.reload();
    await booking.getByRole("button", { name: "Received 1" }).click();
    const answers = future.getByRole("region", { name: "Mails received from" });
    await answers.getByText("<b>Re: link</b>").click();
    await expect(answers.locator("pre")).toContainText('See <img src="http://evil');
    await expect(answers.locator("img, a, b img")).toHaveCount(0);
    expect(asked.filter((url) => url.includes("evil"))).toEqual([]);
    await booking.getByRole("button", { name: "Sent 3" }).click();
    await shot(operator, `${size}-operator-1e`);
    await fits(operator);
    // Drawn again by a tap on a button: the keyboard is still on it.
    await expect(booking.getByRole("button", { name: "Sent 3" })).toBeFocused();
    await booking.getByRole("button", { name: "Sent 3" }).press("Enter");
    await booking.getByRole("button", { name: "Received 1" }).click();
    await expect(future.locator(".under")).toHaveCount(0);

    await booking.getByRole("button", { name: "Move" }).click();
    const day = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10);
    await future.getByLabel("New start").fill(`${day}T21:15`);
    await future.getByRole("button", { name: "Move booking" }).click();
    await expect(operator.locator("#notice")).toContainText("Moved");
    await expect(booking).toContainText("21:15 to 01:15");
    expect(mail().subject).toContain("new time");

    await booking.getByRole("button", { name: "Cancel" }).click();
    await shot(operator, `${size}-operator-2`);
    await booking.getByRole("button", { name: "Confirm: cancel" }).click();
    await expect(operator.locator("#notice")).toContainText("Cancelled");
    expect(mail().subject).toContain("cancelled");

    // What was billed did not happen: the panel says so, and the cancellation invoice follows.
    await operator.locator("#archive").click();
    const over = operator.locator("#archived");
    const gone = over.locator("tr.line", { hasText: /Play, / });
    await expect(gone).toContainText("Cancellation owed");
    await gone.getByRole("button", { name: "-0001" }).click();
    const issued = over.locator(".cards li").first();
    await expect(issued).toContainText("send a cancellation invoice");
    await issued.getByRole("button", { name: "Cancellation invoice" }).click();
    await expect(operator.locator("#draft-subject")).toContainText("cancellation invoice");
    await operator.getByRole("button", { name: "Send cancellation invoice" }).click();
    await operator.getByRole("button", { name: "Confirm: send cancellation invoice" }).click();
    await expect(operator.locator("#notice")).toContainText("-0002 sent");
    await expect(over.locator(".cards li")).toHaveCount(2);
    await shot(operator, `${size}-operator-2b`);
    await fits(operator);
    await expect(over).toContainText("Cancelled");
    await expect(over.locator("tr.line")).toHaveCount(2);

    // Search and order.
    await operator.locator("body").press("/");
    await operator.locator("#search").fill("muster 6 to 7");
    await expect(over.locator("tr.line")).toHaveCount(1);
    await operator.locator("#search").fill("");
    await expect(over.locator("tr.line")).toHaveCount(2);
    // Narrower, each booking is a card and there are no columns to order by.
    if (viewport.width > 1270) {
      await operator.getByRole("button", { name: "Session", exact: true }).click();
      await expect(over.locator("tr.line .session")).toContainText([/^Play/, /^Trial/]);
      await operator.getByRole("button", { name: "Session", exact: true }).click();
      await expect(over.locator("tr.line .session")).toContainText([/^Trial/, /^Play/]);
      const head = operator.getByRole("columnheader", { name: "Session" });
      await expect(head).toHaveAttribute("aria-sort", "descending");
    }
    await gone.getByRole("button", { name: "Credits" }).click();
    await expect(operator.locator("#credit-email")).toHaveValue(address);
    await shot(operator, `${size}-operator-settings`);
    await fits(operator);
    await operator.getByRole("button", { name: "Back to the bookings" }).click();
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

test("the pages open although AWS lets only two calls run at once", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  let running = 0;
  let most = 0;
  let refused = 0;
  // The first calls find the places taken, as by another tab or the timer.
  let taken = 3;
  await context.route(`http://localhost:${ports.account}/**`, async (route) => {
    if (route.request().method() === "OPTIONS") return route.continue();
    if (running >= 2 || (signedIn && taken-- > 0)) {
      refused++;
      const json = { Reason: "ReservedFunctionConcurrentInvocationLimitExceeded" };
      const headers = { "Access-Control-Allow-Origin": "*" };
      return route.fulfill({ status: 429, json, headers });
    }
    most = Math.max(most, ++running);
    await new Promise((done) => setTimeout(done, 200));
    const response = await route.fetch();
    running--;
    await route.fulfill({ response });
  });
  let signedIn = false;
  const page = await context.newPage();
  await page.goto(`http://localhost:${ports.admin}/operator.html`);
  await signIn(page, OPERATOR);
  signedIn = true;
  await expect(page.locator("#operator")).toBeVisible();
  await expect(page.locator("#problem")).toBeEmpty();
  await page.reload();
  await expect(page.locator("#operator")).toBeVisible();
  await page.goto(`http://localhost:${ports.admin}/account.html`);
  await expect(page.locator("#who")).toContainText(OPERATOR);
  expect(most).toBe(2);
  // Only those that others had taken, none of the pages' own making.
  expect(refused).toBe(3);
  // Else what is under way fails into the next test.
  await context.unrouteAll({ behavior: "wait" });
  await context.close();
});

test("a panel that does not open says which part failed, and opens by itself later", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const page = await context.newPage();
  await page.goto(`http://localhost:${ports.admin}/operator.html`);
  let broken = true;
  const headers = { "Access-Control-Allow-Origin": "*" };
  await context.route("**/operator/opening", (route) =>
    broken && route.request().method() === "GET"
      ? route.fulfill({ status: 500, json: { error: "failed" }, headers })
      : route.continue(),
  );
  await signIn(page, OPERATOR);
  const loading = page.locator("#loading");
  await expect(loading.locator(".what")).toContainText("Could not load the opening times.");
  // The flame stays below the bar at the top.
  for (const size of [
    { width: 1024, height: 768 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(size);
    const flame = (await loading.locator(".brazier").boundingBox())!;
    const bar = (await page.locator("header").first().boundingBox())!;
    expect(flame.y).toBeGreaterThanOrEqual(bar.y + bar.height + 30);
    await shot(page, `panel-does-not-open-${size.width}`);
  }
  broken = false;
  await expect(page.locator("#operator")).toBeVisible({ timeout: 20_000 });
  await expect(loading).toBeHidden();
  await context.unrouteAll({ behavior: "wait" });
  await context.close();
});

test("a test session: one button, its links, and no line in the table", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto(`http://localhost:${ports.admin}/operator.html`);
  await signIn(page, OPERATOR);
  await expect(page.locator("#bookings")).toBeVisible();
  const tests = page.locator("#tests");
  await expect(tests).toBeHidden();
  const mailed = mails.length;
  await page.getByRole("button", { name: "New test session" }).click();
  const players = tests.getByRole("link", { name: "http://game.example.test/?code=" });
  await expect(players).toBeVisible();
  const lead = tests.getByRole("link", { name: /account\.html\?session=/ });
  await expect(lead).toBeVisible();
  await fits(page);
  await expect(page.locator("#bookings tr.line")).toHaveCount(0);
  expect(mails).toHaveLength(mailed);

  // Folded after a reload, and out of the way of the settings.
  await page.reload();
  await expect(tests.locator("summary")).toHaveText("Test sessions (1)");
  await expect(players).toBeHidden();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("button", { name: "New test session" })).toBeHidden();
  await page.getByRole("button", { name: "Back to the bookings" }).click();
  await tests.locator("summary").click();

  // The lead's link knows the session for the operator, and only as long as there is one.
  const address = (await lead.getAttribute("href"))!;
  const controls = await context.newPage();
  await controls.goto(address);
  await expect(controls.locator("#session-about")).not.toBeEmpty();
  await expect(controls.locator("#session-about")).not.toContainText("no longer exists");
  await controls.close();
  await tests.getByRole("button", { name: "End it" }).click();
  await tests.getByRole("button", { name: "Confirm: end it" }).click();
  await expect(tests).toBeHidden();
  const after = await context.newPage();
  await after.goto(address);
  await expect(after.locator("#session-about")).toContainText("no longer exists");
  await context.close();

  // Somebody else is told nothing about it.
  const other = await (await browser.newContext()).newPage();
  await other.goto(address);
  await signIn(other, "lead-other@example.test");
  await expect(other.locator("#session-about")).toContainText("no longer exists");
});

for (const [size, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["laptop", { width: 1280, height: 800 }],
] as const) {
  test(`trouble stands above everything on a ${size}, and a sample can be sent`, async ({
    browser,
  }) => {
    const page = await (await browser.newContext({ viewport })).newPage();
    await page.goto(`http://localhost:${ports.admin}/operator.html`);
    await signIn(page, OPERATOR);
    const alerts = page.locator("#alerts");
    await expect(page.locator("#bookings")).toBeVisible();
    await expect(alerts).toBeHidden();
    const at = Date.now();
    const open = {
      "server-silent": { since: at, last: at, told: true as const },
      "mails-refused": { since: at - 60_000, last: at },
    };
    await watch.save({ open, notes: {} }, 0);
    await page.reload();
    await expect(alerts.getByRole("heading", { level: 3 })).toHaveText([
      "The game server does not answer",
      "Mails are refused",
    ]);
    await expect(alerts).toContainText("You got a mail about it.");
    await expect(alerts).toContainText("has not gone out yet");
    await fits(page);
    await shot(page, `${size}-alerts`);

    // Also in the settings, where the sample is.
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(alerts).toBeVisible();
    await page.getByRole("button", { name: "Send me a sample" }).click();
    await expect(page.locator("#notice")).toContainText("A sample is on its way");
    expect(mails.at(-1)!.address).toBe(OPERATOR);
    expect(mail().subject).toContain("sample");
    if (process.env.SHOTS) {
      const block = page.locator("section", { has: page.locator("#alert-sample") });
      await block.last().screenshot({ path: `${process.env.SHOTS}/${size}-alert-sample.png` });
    }
    await watch.save({ open: {}, notes: {} }, 1);
    await page.reload();
    await expect(page.locator("#operator")).toBeVisible();
    await expect(alerts).toBeHidden();
    await page.context().close();
  });
}

for (const [size, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["laptop", { width: 1280, height: 800 }],
] as const) {
  test(`a session that may have failed is given back with a second tap on a ${size}`, async ({
    browser,
  }) => {
    const HOUR = DAY / 24;
    const at = Date.now();
    const start = Math.floor(at / HOUR) * HOUR - 5 * HOUR;
    const played = { signs: { asked: true, opened: true } } as const;
    await database.atomically((tx) => {
      const both = { start, state: "booked", ...played } as const;
      const lead = "lead@example.test";
      tx.putAccount({ email: lead, credits: noCredits(), created: 0 });
      tx.putBooking({
        ...{
          ...both,
          id: "play",
          email: lead,
          kind: "play",
          size: "small",
          code: "ABCDEFGH",
          held: ["small"],
        },
        judged: { at, look: { doubts: ["maybe"], away: [20, 35] } },
      });
      tx.putBooking({
        ...{ ...both, id: "trial", email: lead, kind: "trial", code: "BCDEFGHJ", held: [] },
        judged: { at, look: { doubts: ["not-opened"] } },
      });
    });
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await page.goto(`http://localhost:${ports.admin}/operator.html`);
    await signIn(page, OPERATOR);
    const looks = page.locator("#looks");
    await expect(looks.getByRole("listitem")).toHaveCount(2);
    await expect(looks).toContainText("between 20 and 35 minutes");
    await fits(page);
    await shot(page, `${size}-looks`);

    const sent = mails.length;
    await looks.getByRole("button", { name: "Give it back" }).click();
    const sure = looks.getByRole("button", { name: /^Confirm: give it back, all that was paid/ });
    await expect(sure).toBeVisible();
    expect(mails).toHaveLength(sent);
    if (process.env.SHOTS) {
      await looks.screenshot({ path: `${process.env.SHOTS}/${size}-looks-confirm.png` });
    }
    await sure.click();
    await expect(looks.getByRole("listitem")).toHaveCount(1);
    await expect(page.locator("#notice")).toContainText("The team lead got a mail");
    expect(mail().subject).toBe("We are sorry: your Wickwardens session failed");

    await looks.getByRole("button", { name: "Nothing comes back" }).click();
    await looks.getByRole("button", { name: /^Confirm: nothing comes back/ }).click();
    await expect(looks).toBeHidden();
    expect(mails).toHaveLength(sent + 1);
    await page
      .locator("#bookings")
      .getByRole("button", { name: /^Archived/ })
      .click();
    await expect(page.locator("#bookings")).toContainText("Failed, our fault");
    await shot(page, `${size}-looks-done`);
    await context.close();
  });
}
