/**
 * Discounts by address, in a browser: the operator enters one, the team lead sees the reduced price
 * before the request, books and pays it at the stand-in for Stripe, and pays nothing with 100%.
 */
import { expect, test, type Page } from "@playwright/test";
import { accessible, reachable } from "./access";
import { MemoryDatabase } from "../services/account/src/database";
import type { Mail } from "../services/account/src/mail";
import { startAccountServer, type AccountServer } from "../services/account/src/server";
import { FakeStripe } from "../services/account/src/stripe/fake";

const DAY = 24 * 60 * 60 * 1000;
const OPERATOR = "operator@example.test";
const LEAD = "kim.muster@example.test";
const mails: { address: string; mail: Mail }[] = [];
let accounts: AccountServer;
let stripe: FakeStripe;
let ports: { account: number; admin: number };

// Playwright wants the fixtures as a pattern, also where none is used.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  mails.length = 0;
  const database = new MemoryDatabase();
  const windows = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
  await database.atomically((tx) => {
    tx.putOpening({ windows, hosting: windows, closed: [], capacity: 5 });
    tx.putSettings({
      ...{ name: "Max Muster", street: "Musterweg 2", zip: "00000", city: "Musterstadt" },
      ...{ country: "DE", email: "", taxNumber: "00/000/00000", vatId: "", iban: "", bic: "" },
      ...{ accountHolder: "", paymentDays: 14, replyTo: "", smallBusiness: true },
    });
  });
  const hook = `http://127.0.0.1:${ports.account}/stripe`;
  stripe = await new FakeStripe({ webhook: hook, mode: "test" }).start();
  accounts = await startAccountServer({
    port: ports.account,
    database,
    mail: { send: async (address, mail) => void mails.push({ address, mail }) },
    stripe: { mode: "test", url: stripe.url, keys: async () => stripe.keys },
    key: "test key",
    operators: [OPERATOR],
    site: "http://game.example.test/",
    accountPage: `http://localhost:${ports.admin}/account.html`,
  });
});
test.afterEach(async () => {
  await accounts?.close();
  await stripe?.close();
});

/** Checked for who cannot see or click well, and for its width; to look at them: `SHOTS=<folder>`. */
async function shot(page: Page, name: string): Promise<void> {
  // The panel's bar stays on top. Scrolled so that a field lies half under it, as WebKit leaves the
  // page after typing further down, the checker calls that field too small: look from the top.
  await page.evaluate(() => scrollTo(0, 0));
  await accessible(page, name);
  await reachable(page, name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  if (process.env.SHOTS) {
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  }
}

async function signIn(page: Page, path: string, address: string): Promise<void> {
  await page.goto(`http://localhost:${ports.admin}/${path}`);
  await page.locator("#email").fill(address);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(/\d{6}/.exec(mails.at(-1)!.mail.text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#who")).toContainText(address);
}

const dayIn = (days: number): string => new Date(Date.now() + days * DAY).toLocaleDateString("sv");

for (const [size, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["desktop", { width: 1440, height: 900 }],
] as const) {
  test(`a discount is entered, shown, booked and paid on a ${size}`, async ({ browser }) => {
    const open = async (): Promise<Page> => (await browser.newContext({ viewport })).newPage();
    const operator = await open();
    await signIn(operator, "operator.html", OPERATOR);
    await operator.getByRole("button", { name: "Settings" }).click();
    const list = operator.locator("#discounts");
    const note = operator.locator("#discount-note");
    await expect(list).toContainText("No address has a discount.");
    const enter = async (email: string, percent: string, until = ""): Promise<void> => {
      await list.getByLabel("Email address of the account").fill(email);
      await list.getByLabel(/Discount in percent/).fill(percent);
      await list.getByLabel(/Last day/).fill(until);
      await list.getByRole("button", { name: "Add the discount" }).click();
      await expect(note).toContainText("Saved: ");
    };
    await enter("Kim.Muster@Example.test", "10");
    await enter("partner@example.test", "100");
    await enter("old.friend@example.test", "15", dayIn(20));
    // Changed: the address stays, what is new counts.
    await list.getByRole("button", { name: `Edit the discount of ${LEAD}` }).click();
    await expect(list.getByLabel("Email address of the account")).toHaveValue(LEAD);
    await expect(list.getByLabel("Email address of the account")).not.toBeEditable();
    await list.getByLabel(/Discount in percent/).fill("20");
    await list.getByLabel(/Last day/).fill(dayIn(60));
    await shot(operator, `${size}-operator-discount-edit`);
    await list.getByRole("button", { name: "Save the change" }).click();
    await expect(list.locator("li")).toHaveCount(3);
    await expect(list.locator("li", { hasText: LEAD })).toContainText("20% off, until ");
    await expect(list.locator("li", { hasText: "partner" })).toContainText("free of charge");
    await shot(operator, `${size}-operator-discounts`);
    if (process.env.SHOTS) {
      await list.screenshot({ path: `${process.env.SHOTS}/${size}-operator-discounts-list.png` });
    }
    // Removed with a second tap.
    const old = list.locator("li", { hasText: "old.friend" });
    await old.getByRole("button", { name: "Remove" }).click();
    await old.getByRole("button", { name: "Confirm: remove" }).click();
    await expect(list.locator("li")).toHaveCount(2);

    const lead = await open();
    await signIn(lead, "account.html", LEAD);
    await lead.getByRole("button", { name: /^Request a session/ }).click();
    await expect(lead.locator("#offer")).toContainText("You get a 20% discount on paid sessions");
    await lead.getByRole("radio", { name: /Play session/ }).check();
    await lead.getByRole("radio", { name: /159.20 EUR instead of 199 EUR/ }).check();
    await lead.getByRole("radio", { name: /kick-off.*40 EUR instead of 50 EUR/ }).check();
    await lead.locator("#day").fill(dayIn(20));
    await lead.locator("#start").selectOption({ label: "10:00" });
    await expect(lead.locator("#price")).toContainText("Price: 199.20 EUR instead of 249 EUR");
    await expect(lead.locator("#price")).toContainText("No VAT is charged (§ 19 UStG)");
    await lead.locator("#company").fill("Muster Testfirma GmbH");
    await lead.locator("#street").fill("Beispielweg 1");
    await lead.locator("#zip").fill("00000");
    await lead.locator("#city").fill("Musterstadt");
    await expect(lead.locator("#book-button")).toHaveText(/: 199.20 EUR$/);
    await shot(lead, `${size}-lead-request`);
    await lead.locator("#book-button").click();
    const booking = lead.locator("#booking");
    await expect(booking).toContainText("20% discount: 199.20 EUR instead of 249 EUR.");
    await expect(booking).toContainText("Price: 199.20 EUR.");
    await shot(lead, `${size}-lead-booking`);

    await operator.getByRole("button", { name: "Back to the bookings" }).click();
    await operator.reload();
    const line = (email: string) => operator.locator("#bookings tr.line", { hasText: email });
    const row = line(LEAD);
    await expect(row).toContainText("199.20 EUR");
    await expect(row).toContainText("20% discount");
    await shot(operator, `${size}-operator-table`);
    await row.getByRole("button", { name: "Confirm" }).click();
    await expect(row).toContainText("Awaiting payment");
    await expect(row).toContainText("199.20 EUR");
    await lead.reload();
    await expect(booking).toContainText("once 199.20 EUR are paid");
    await shot(lead, `${size}-lead-to-pay`);
    const [paying] = await Promise.all([
      lead.context().waitForEvent("page"),
      booking.getByRole("link", { name: /^Pay 199.20 EUR/ }).click(),
    ]);
    await expect(paying.locator("h1")).toContainText("199.20 EUR");
    await expect(paying.locator("body")).toContainText("20% discount on the normal price of");
    await paying.getByRole("button", { name: "Pay by card (made up)" }).click();
    await expect(paying.locator("body")).toContainText("This invoice is paid.");
    await lead.goto(`http://localhost:${ports.admin}/account.html`);
    await lead.locator("#bookings > li").getByRole("button").last().click();
    await expect(booking).toContainText("20% discount: 199.20 EUR instead of 249 EUR.");
    await expect(booking).toContainText("Send the link to your team.");

    // 100%: nothing to pay, and no conditions about money that nobody pays.
    const partner = await open();
    await signIn(partner, "account.html", "partner@example.test");
    await partner.getByRole("button", { name: /^Request a session/ }).click();
    await partner.getByRole("radio", { name: /Play session/ }).check();
    await expect(partner.locator("#price")).toContainText("Nothing to pay: your discount");
    await expect(partner.locator("#terms")).toBeHidden();
    await partner.locator("#day").fill(dayIn(21));
    await partner.locator("#start").selectOption({ label: "10:00" });
    await partner.locator("#company").fill("Beispiel Verein");
    await partner.locator("#street").fill("Beispielweg 2");
    await partner.locator("#zip").fill("00000");
    await partner.locator("#city").fill("Musterstadt");
    await partner.locator("#book-button").click();
    await expect(partner.locator("#booking")).toContainText("100% discount: nothing to pay");
    const invoices = stripe.invoices.size;
    await operator.reload();
    const free = line("partner@example.test");
    await expect(free).toContainText("Nothing to pay");
    await free.getByRole("button", { name: "Confirm" }).click();
    await expect(free.getByRole("button", { name: "Confirmed" })).toBeVisible();
    await partner.reload();
    await expect(partner.locator("#booking")).toContainText("Send the link to your team.");
    await shot(partner, `${size}-lead-free`);
    expect(stripe.invoices.size).toBe(invoices);
  });
}
