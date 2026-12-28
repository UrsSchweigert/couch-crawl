/**
 * Feedback and a testimonial, in a browser: from the link in the thank-you mail over the sign-in to
 * the form, what follows a testimonial and only that, and the operator's list.
 */
import { expect, test, type Page } from "@playwright/test";
import { nothingPlayed } from "@couch-crawl/protocol";
import { accessible, reachable } from "./access";
import { jpeg } from "../packages/protocol/test/jpeg";
import { MemoryDatabase } from "../services/account/src/database";
import { MailRefused, type Mail } from "../services/account/src/mail";
import { MemoryPictures } from "../services/account/src/pictures";
import { startAccountServer, type AccountServer } from "../services/account/src/server";

const HOUR = 60 * 60 * 1000;
const OPERATOR = "operator@example.test";
const LEAD = "kim.muster@example.test";
const OTHER = "jo.beispiel@example.test";
const PICTURE = "0".repeat(32);
const HINT = /discount|gift|reward|thank-you|\d ?%/i;
const mails: { address: string; mail: Mail }[] = [];
/** The mail service refuses every mail. */
let mailDown = false;
let accounts: AccountServer;
let ports: { account: number; admin: number };

// eslint-disable-next-line no-empty-pattern
test.beforeEach(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  mails.length = 0;
  mailDown = false;
  const database = new MemoryDatabase();
  const start = Date.now() - 6 * HOUR;
  await database.atomically((tx) => {
    tx.putSettings({
      ...{ name: "Max Muster", street: "Musterweg 2", zip: "00000", city: "Musterstadt" },
      ...{ country: "DE", email: "", taxNumber: "00/000/00000", vatId: "", iban: "", bic: "" },
      ...{ accountHolder: "", paymentDays: 14, replyTo: "hello@example.test", smallBusiness: true },
    });
    for (const [i, email] of [LEAD, "sam@example.test"].entries()) {
      tx.putBooking({
        ...{ id: `b${i}`, email, kind: "trial", start, code: `ABCDEFG${i}H`, state: "booked" },
        ...{ held: [], pictures: [{ id: PICTURE, at: start + HOUR / 2, score: 1 }] },
        played: { a: { ...nothingPlayed(), players: 2, minutes: 40, floor: 3, runs: 1 } },
      });
    }
  });
  const pictures = new MemoryPictures();
  await pictures.put(`b0/${PICTURE}.jpg`, Buffer.from(jpeg([], undefined, 1)));
  accounts = await startAccountServer({
    ...{ port: ports.account, database, pictures, key: "test key", operators: [OPERATOR] },
    mail: {
      send: async (address, mail) => {
        if (mailDown) throw new MailRefused("refused");
        mails.push({ address, mail });
      },
    },
    site: "http://game.example.test/",
    accountPage: `http://localhost:${ports.admin}/account.html`,
  });
});
test.afterEach(() => accounts?.close());

/** Checked for who cannot see or click well, and for its width; to look at them: `SHOTS=<folder>`. */
async function shot(page: Page, name: string): Promise<void> {
  await accessible(page, name);
  await reachable(page, name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  }
}

/** On a page that asks for it. */
async function signIn(page: Page, address: string): Promise<void> {
  await page.locator("#email").fill(address);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(/\d{6}/.exec(mails.at(-1)!.mail.text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#who")).toContainText(address);
}

/** A mail as a page, to look at. */
async function mailShot(page: Page, { address, mail }: (typeof mails)[number], name: string) {
  if (!process.env.SHOTS) return;
  await page.setContent("<pre style='font:16px/1.5 sans-serif;white-space:pre-wrap;margin:24px'>");
  const text = `To: ${address}\nSubject: ${mail.subject}\n\n${mail.text}`;
  await page.locator("pre").evaluate((node, words) => void (node.textContent = words), text);
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
}

for (const [size, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["desktop", { width: 1440, height: 900 }],
] as const) {
  test(`a testimonial is asked for, sent and then thanked for on a ${size}`, async ({
    browser,
  }) => {
    const open = async (): Promise<Page> => (await browser.newContext({ viewport })).newPage();
    const operator = await open();
    await operator.goto(`http://localhost:${ports.admin}/operator.html`);
    await signIn(operator, OPERATOR);
    const token = await operator.evaluate(() => localStorage.getItem("cc.account.token"));
    const thank = async (more: object) =>
      (
        await operator.request.post(`http://localhost:${ports.account}/operator/thanks`, {
          headers: { Authorization: `Bearer ${token}` },
          data: { booking: "b0", pictures: [PICTURE], ...more },
        })
      ).json() as Promise<{ subject: string; body: string }>;
    await thank(await thank({ preview: true }));
    const asked = mails.at(-1)!;
    expect(asked.address).toBe(LEAD);
    expect(`${asked.mail.subject} ${asked.mail.text}`).not.toMatch(HINT);
    await mailShot(await open(), asked, `${size}-mail-thanks`);

    // Signed out: the link still leads to the form afterwards.
    const lead = await open();
    await lead.goto(/http\S+#feedback/.exec(asked.mail.text)![0]);
    await signIn(lead, LEAD);
    const screen = lead.locator('[data-screen="feedback"]');
    await expect(screen.getByRole("heading", { name: "How was it?" })).toBeVisible();
    await expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(await screen.innerText()).not.toMatch(HINT);
    const send = screen.getByRole("button", { name: "Send", exact: true });
    await send.click();
    await expect(lead.locator("#problem")).toContainText("at least one of the two");

    await screen
      .getByLabel(/^Feedback/)
      .fill("The bell fight was a highlight.\nMore maps, please.");
    await send.click();
    await expect(screen).toContainText("Thank you for telling us.");
    expect(await screen.innerText()).not.toMatch(HINT);
    await shot(lead, `${size}-feedback-only`);
    await screen.getByRole("button", { name: "Write something else" }).click();

    await screen.getByLabel(/^Testimonial/).fill("Ten people, one lamp, a lot of laughter.");
    await screen.getByLabel("Name", { exact: true }).fill("Kim Muster");
    await screen.getByLabel("Role", { exact: true }).fill("Team lead");
    await screen.getByLabel("Company", { exact: true }).fill("Muster Testfirma GmbH");
    await screen.getByRole("checkbox").check();
    // What the page asks for every half minute leaves what is typed alone.
    await lead.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(screen.getByLabel("Name", { exact: true })).toHaveValue("Kim Muster");
    await shot(lead, `${size}-form`);
    await send.click();
    await expect(screen).toContainText("20% off every paid session");
    await expect(screen.getByLabel("Email address for the discount")).toHaveValue(LEAD);
    await shot(lead, `${size}-thank-you`);

    // Left, and found again.
    await screen.getByRole("button", { name: "Not now" }).click();
    await lead.reload();
    await shot(lead, `${size}-home`);
    await lead.getByRole("button", { name: /^Our thank-you/ }).click();
    await screen.getByLabel("Email address for the discount").fill(OTHER);
    await screen.getByRole("button", { name: "Give it to this address" }).click();
    await expect(screen).toContainText(`${OTHER} gets the discount`);
    await shot(lead, `${size}-given`);
    expect(mails.at(-1)!.address).toBe(LEAD);
    expect(mails.some(({ address }) => address === OTHER)).toBe(false);
    await mailShot(await open(), mails.at(-1)!, `${size}-mail-other`);
    await screen.getByRole("button", { name: "Your bookings", exact: true }).click();
    await expect(lead.getByRole("button", { name: /^How was it\?/ })).toBeVisible();

    // To the lead's own address: the request shows it.
    const second = await open();
    await second.goto(`http://localhost:${ports.admin}/account.html`);
    await signIn(second, "sam@example.test");
    await second.getByRole("button", { name: /^How was it\?/ }).click();
    const theirs = second.locator('[data-screen="feedback"]');
    await theirs.getByLabel(/^Testimonial/).fill("Good fun.");
    await theirs.getByRole("button", { name: "Send", exact: true }).click();
    // This mail does not go out.
    mailDown = true;
    await theirs.getByRole("button", { name: "Give it to this address" }).click();
    await expect(theirs).toContainText("sam@example.test gets the discount");
    await expect(theirs).toContainText("We could not mail you the confirmation");
    mailDown = false;
    await second.goto(`http://localhost:${ports.admin}/account.html#request`);
    await expect(second.locator("#offer")).toContainText("You get a 20% discount");

    await operator.reload();
    await operator.getByRole("button", { name: "Settings" }).click();
    const list = operator.locator("#feedback");
    await expect(list.locator("li")).toHaveCount(4);
    const allowed = list.locator("li", { hasText: "one lamp" });
    await expect(allowed).toContainText("Kim Muster, Team lead, Muster Testfirma GmbH");
    await expect(allowed).toContainText("May be published. Written before their account page");
    await expect(list.locator("li", { hasText: "Good fun." })).toContainText("Not to be published");
    await expect(operator.locator("#discounts li", { hasText: OTHER })).toContainText(
      "Thank-you for a testimonial: 20% off",
    );
    await shot(operator, `${size}-operator`);
    if (process.env.SHOTS) {
      await list.screenshot({ path: `${process.env.SHOTS}/${size}-operator-feedback.png` });
    }
    const untold = list.locator("li", { hasText: "Please tell them" });
    await expect(untold).toContainText("20% off for sam@example.test");
    await untold.getByRole("button", { name: "They know now" }).click();
    await expect(list.locator("li")).toHaveCount(3);
    // Signed out: nothing of it stays on the page.
    await second.goto(`http://localhost:${ports.admin}/account.html#account`);
    await second.getByRole("button", { name: "Sign out" }).click();
    await expect(second.locator("#feedback-after")).toHaveAttribute("hidden", "");
    const gone = list.locator("li", { hasText: "The bell fight" });
    await gone.getByRole("button", { name: "Delete" }).click();
    await gone.getByRole("button", { name: "Confirm: delete" }).click();
    await expect(list.locator("li")).toHaveCount(2);
  });
}

test("the mail for the lead's own address says nothing of forwarding", async ({ page }) => {
  await page.goto(`http://localhost:${ports.admin}/account.html#feedback`);
  await signIn(page, LEAD);
  await page.getByLabel(/^Testimonial/).fill("Good fun.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.getByRole("button", { name: "Give it to this address" }).click();
  await expect(page.locator("#feedback-after")).toContainText("We mailed you a confirmation.");
  const own = mails.at(-1)!;
  expect(own.address).toBe(LEAD);
  expect(own.mail.text).not.toContain("forward");
  await mailShot(page, own, "desktop-mail-own");
});
