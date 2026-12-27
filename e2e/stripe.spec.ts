/**
 * Paying through Stripe, in a browser and against the stand-in for Stripe: the operator confirms,
 * the team lead pays on the other page, and the panel shows what Stripe says.
 */
import { expect, test, type Page } from "@playwright/test";
import { CREDIT_HOURS, priceOf } from "@couch-crawl/protocol";
import { MemoryDatabase } from "../services/account/src/database";
import type { Mail } from "../services/account/src/mail";
import { startAccountServer, type AccountServer } from "../services/account/src/server";
import type { Mode } from "../services/account/src/mode";
import { FakeStripe } from "../services/account/src/stripe/fake";

/** Where the pages keep the sign-in (apps/admin/src/account/ui.ts). */
const TOKEN_KEY = "cc.account.token";
const DAY = 24 * 60 * 60 * 1000;
const OPERATOR = "operator@example.test";
const LEAD = "kim.muster@example.test";
const mails: { address: string; mail: Mail }[] = [];
/** What the account service's clock is ahead of the real one. */
let ahead = 0;
let database: MemoryDatabase;
let accounts: AccountServer;
let stripe: FakeStripe;
let ports: { account: number; admin: number };

async function serve(mode: Mode): Promise<void> {
  const hook = `http://127.0.0.1:${ports.account}/stripe`;
  stripe = await new FakeStripe({ webhook: hook, mode }).start();
  accounts = await startAccountServer({
    port: ports.account,
    database,
    mail: { send: async (address, mail) => void mails.push({ address, mail }) },
    stripe: { mode, url: stripe.url, keys: async () => stripe.keys },
    key: "test key",
    operators: [OPERATOR],
    site: "http://game.example.test/",
    accountPage: `http://localhost:${ports.admin}/account.html`,
    now: () => Date.now() + ahead,
  });
}

// Playwright wants the fixtures as a pattern, also where none is used.
// eslint-disable-next-line no-empty-pattern
test.beforeEach(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  database = new MemoryDatabase();
  const windows = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
  await database.atomically((tx) => {
    tx.putOpening({ windows, hosting: windows, closed: [], capacity: 5 });
    tx.putSettings({
      ...{ name: "Max Muster", street: "Musterweg 2", zip: "00000", city: "Musterstadt" },
      ...{ country: "DE", email: "", taxNumber: "00/000/00000", vatId: "", iban: "", bic: "" },
      ...{ accountHolder: "", paymentDays: 14, replyTo: "", smallBusiness: true },
    });
  });
  await serve("test");
});
test.afterEach(async () => {
  await accounts?.close();
  await stripe?.close();
});

/** For looking at the pages: `SHOTS=<folder>`. */
async function shot(page: Page, name: string): Promise<void> {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
}

/** The whole page, however long. */
async function shotAll(page: Page, name: string): Promise<void> {
  const path = `${process.env.SHOTS}/${name}.png`;
  if (process.env.SHOTS) await page.screenshot({ path, fullPage: true });
}

async function call(method: string, path: string, body?: unknown, token?: string) {
  const response = await fetch(`http://127.0.0.1:${ports.account}${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
  return response.status === 204 ? undefined : response.json();
}
const code = (): string => /\d{6}/.exec(mails.at(-1)!.mail.text)![0];

/** A request for a paid session, by somebody with a made-up name; answers with their sign-in. */
async function request(email: string, company: string, size: "small" | "full", days: number) {
  const { ticket } = await call("POST", "/signin/code", { email });
  const { token } = await call("POST", "/signin", { email, code: code(), ticket });
  const start = Math.ceil((Date.now() + days * DAY) / DAY) * DAY + 9 * 60 * 60 * 1000;
  const billing = { company, street: "Beispielweg 1", zip: "00000", city: "Musterstadt" };
  const asked = {
    ...{ kind: "play", start: new Date(start).toISOString(), size },
    ...{ billing: { ...billing, country: "DE" }, prices: { [size]: priceOf(size) } },
    freeHours: CREDIT_HOURS,
  };
  await call("POST", "/bookings", asked, token);
  return token as string;
}

async function signIn(page: Page, address: string): Promise<void> {
  await page.locator("#email").fill(address);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(code());
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a session is confirmed, paid on Stripe's page and shown as paid", async ({ browser }) => {
  const look = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 };
  const [desk, home] = [await browser.newContext(look), await browser.newContext(look)];
  const [operator, lead] = [await desk.newPage(), await home.newPage()];
  const errors: string[] = [];
  for (const page of [operator, lead]) page.on("pageerror", ({ message }) => errors.push(message));
  const token = await request(LEAD, "Muster Testfirma GmbH", "full", 5);
  await request("alex@example.test", "Beispiel AG", "small", 8);
  await request("robin@example.test", "Probe & Partner", "full", 12);

  await operator.goto(`http://localhost:${ports.admin}/operator.html`);
  await signIn(operator, OPERATOR);
  await expect(operator.locator("#stripe")).toBeVisible();
  await expect(operator.locator("#stripe-none")).toBeVisible();
  const line = (email: string) => operator.locator("#bookings tr.line", { hasText: email });
  for (const email of [LEAD, "alex@example.test", "robin@example.test"]) {
    await line(email).getByRole("button", { name: "Confirm" }).click();
    await expect(line(email)).toContainText("Awaiting payment");
    await expect(line(email)).toContainText(/TEST-000\d/);
  }
  // Nobody marks it as paid, and there is no invoice of our own.
  await expect(operator.getByRole("button", { name: "Mark as paid" })).toHaveCount(0);
  await expect(line(LEAD).getByRole("button", { name: "Invoice", exact: true })).toHaveCount(0);

  await lead.goto(`http://localhost:${ports.admin}/account.html`);
  // Signed in just now, to ask: a second code would have to wait a minute.
  await lead.evaluate(([key, value]) => localStorage.setItem(key!, value!), [TOKEN_KEY, token]);
  await lead.reload();
  const pay = lead.getByRole("link", { name: "Pay 199 EUR on Stripe's page" });
  await expect(pay).toBeVisible();
  await pay.scrollIntoViewIfNeeded();
  await shot(lead, "lead-to-pay");
  const [checkout] = await Promise.all([home.waitForEvent("page"), pay.click()]);
  await expect(checkout.getByRole("heading")).toContainText("199.00 EUR");
  await expect(checkout.locator("body")).toContainText("§ 19 UStG");
  await shot(checkout, "stand-in-for-stripes-page");
  await checkout.getByRole("button", { name: /Pay by card/ }).click();
  await expect(checkout.locator("body")).toContainText("This invoice is paid");

  await lead.reload();
  await expect(lead.getByText("Send the link to your team")).toBeVisible();
  await expect(pay).toHaveCount(0);
  await shot(lead, "lead-paid");

  // Another one, of which a part goes back.
  const second = [...stripe.invoices.values()].find(({ total }) => total === 9900)!;
  await stripe.pay(second.id as string);
  await stripe.refund(second.id as string, 2000);
  await operator.reload();
  await expect(line(LEAD)).toContainText("Paid 199 EUR");
  await expect(line(LEAD)).toContainText("Fee 3.24 EUR, left 195.76 EUR");
  await expect(line("alex@example.test")).toContainText("Partly refunded");
  await expect(line("alex@example.test")).toContainText("Needs a look");
  await expect(operator.locator("#stripe-months")).toContainText("298.00 EUR (2)");
  await expect(operator.locator("#stripe-fetched")).toContainText("Last asked");
  await shot(operator, "operator-totals-and-lines");

  await line(LEAD)
    .getByRole("button", { name: /TEST-000/ })
    .click();
  const under = operator.getByRole("region", { name: /Invoices at Stripe/ });
  await expect(under).toContainText("Asked of Stripe");
  await expect(under.getByRole("link", { name: "Stripe" })).toHaveAttribute(
    "href",
    /^https:\/\/dashboard\.stripe\.com\/test\/invoices\/in_/,
  );
  await under.scrollIntoViewIfNeeded();
  await shot(operator, "operator-one-invoice");
  await under.getByRole("button", { name: "Fetch again" }).click();
  await expect(operator.locator("#notice")).toContainText("Fetched from Stripe.");

  await operator.getByRole("button", { name: "Settings" }).click();
  await expect(operator.locator("#set-taxNumber")).toBeVisible();
  await expect(operator.locator("#set-iban")).toBeHidden();
  await expect(operator.getByText("These are from before Stripe.")).toBeVisible();

  await operator.locator("#to-bookings").click();
  for (const width of [375, 1280, 1920]) {
    await operator.setViewportSize({ width, height: 800 });
    const over = () => document.documentElement.scrollWidth - innerWidth;
    expect(await operator.evaluate(over)).toBe(0);
  }
  expect(errors).toEqual([]);
});

test("money that is due is shown until Stripe says that it went back (#115)", async ({
  browser,
}) => {
  const look = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 };
  const operator = await (await browser.newContext(look)).newPage();
  const errors: string[] = [];
  operator.on("pageerror", ({ message }) => errors.push(message));
  const token = await request(LEAD, "Muster Testfirma GmbH", "full", 20);
  await operator.goto(`http://localhost:${ports.admin}/operator.html`);
  await signIn(operator, OPERATOR);
  const line = operator.locator("#bookings tr.line", { hasText: LEAD });
  await line.getByRole("button", { name: "Confirm" }).click();
  await expect(line).toContainText("TEST-0001");
  const [invoice] = [...stripe.invoices.values()];
  await stripe.pay(invoice!.id as string);
  const { bookings } = await call("GET", "/account", undefined, token);
  const due = operator.locator("#refunds");
  await expect(due).toBeHidden();
  // After the 14 days.
  ahead = 16 * DAY;
  await call("DELETE", `/bookings/${bookings[0].id}?credit=part`, undefined, token);
  ahead = 0;
  await operator.reload();
  await expect(due).toContainText("Pay back 159.20 EUR");
  await expect(due).toContainText(`To Muster Testfirma GmbH, ${LEAD}.`);
  await expect(due).toContainText("Open invoice TEST-0001 in Stripe");
  await expect(due).toContainText("80% of what was paid with money");
  await expect(due.getByRole("link")).toHaveAttribute(
    "href",
    /^https:\/\/dashboard\.stripe\.com\/test\/invoices\/in_/,
  );
  // Only Stripe can say that it was sent.
  await expect(due.getByRole("button")).toHaveCount(0);
  await operator.locator("#archive").click();
  await expect(line).toContainText("159.20 EUR to pay back");
  await shot(operator, "operator-refund-due");
  for (const width of [375, 1280]) {
    await operator.setViewportSize({ width, height: 800 });
    const over = () => document.documentElement.scrollWidth - innerWidth;
    expect(await operator.evaluate(over)).toBe(0);
  }

  await stripe.refund(invoice!.id as string, 15920);
  await operator.reload();
  await expect(operator.locator("#stripe-months")).toContainText("159.20 EUR");
  await expect(due).toBeHidden();
  await operator.locator("#archive").click();
  await expect(line).toContainText("159.20 EUR paid back");
  expect(errors).toEqual([]);
});

test("requests without a host are confirmed at once, after the operator turned that on", async ({
  browser,
}) => {
  const look = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 };
  const phone = { viewport: { width: 420, height: 860 }, deviceScaleFactor: 2 };
  const [desk, home] = [await browser.newContext(look), await browser.newContext(phone)];
  const [operator, lead] = [await desk.newPage(), await home.newPage()];
  const errors: string[] = [];
  for (const page of [operator, lead]) page.on("pageerror", ({ message }) => errors.push(message));

  await operator.goto(`http://localhost:${ports.admin}/operator.html`);
  await signIn(operator, OPERATOR);
  await operator.getByRole("button", { name: "Settings" }).click();
  const part = operator.locator("#automatic-part");
  const box = part.getByLabel("Confirm requests without a host automatically");
  await expect(box).not.toBeChecked();
  // Not a block: it can be turned on all the same.
  await expect(part).toContainText("Stripe is in test mode");
  await box.click();
  await expect(part).toContainText("Saved: it is on.");
  await expect(box).toBeChecked();
  if (process.env.SHOTS) await part.screenshot({ path: `${process.env.SHOTS}/setting-on.png` });
  await shot(operator, "setting-in-the-panel");
  for (const width of [375, 1280]) {
    await operator.setViewportSize({ width, height: 800 });
    const over = () => document.documentElement.scrollWidth - innerWidth;
    expect(await operator.evaluate(over)).toBe(0);
  }
  await operator.reload();
  await expect(box).toBeChecked();

  await lead.goto(`http://localhost:${ports.admin}/account.html`);
  await signIn(lead, LEAD);
  const ask = async (days: number): Promise<void> => {
    await expect(lead.locator("#account")).toBeVisible();
    await lead.goto(`http://localhost:${ports.admin}/account.html#request`);
    const day = new Date(Date.now() + days * DAY);
    const two = (n: number): string => String(n).padStart(2, "0");
    const value = `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
    await lead.locator("#day").fill(value);
    await expect(lead.locator("#start option").first()).toBeAttached();
  };
  await ask(3);
  await lead.locator("#book-button").click();
  await expect(lead.locator("#notice")).toContainText("Confirmed. We mailed you two links");
  await expect(lead.locator("#booking")).toContainText("Send the link to your team");
  await expect(lead.locator("#booking").getByLabel("Session link")).toBeVisible();
  await expect(lead.locator("#booking")).toContainText("It was confirmed automatically for");
  await shotAll(lead, "account-after-trial");

  await ask(10);
  await lead.locator('input[name="kind"][value="play"]').check({ force: true });
  await lead.locator('input[name="size"][value="full"]').check({ force: true });
  await lead.locator("#company").fill("Muster Testfirma GmbH");
  await lead.locator("#street").fill("Beispielweg 1");
  await lead.locator("#zip").fill("00000");
  await lead.locator("#city").fill("Musterstadt");
  await expect(lead.locator("#book-button")).toBeEnabled();
  await lead.locator("#book-button").click();
  await expect(lead.locator("#notice")).toContainText("Confirmed. 199 EUR are to be paid");
  await expect(lead.getByRole("link", { name: "Pay 199 EUR on Stripe's page" })).toBeVisible();
  await expect(lead.locator("#booking")).toContainText(/It lapses if it is not paid by \w{3},/);
  await shotAll(lead, "account-after-paid");

  await operator.locator("#to-bookings").click();
  await expect(operator.locator("#bookings tr.line", { hasText: LEAD })).toHaveCount(2);
  await expect(operator.locator("#bookings")).toContainText("Awaiting payment");
  await expect(operator.getByRole("button", { name: "Confirm", exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("once payments are live, what test cards paid for is no money", async ({ browser }) => {
  const look = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 };
  const [desk, home] = [await browser.newContext(look), await browser.newContext(look)];
  const [operator, lead] = [await desk.newPage(), await home.newPage()];
  const errors: string[] = [];
  for (const page of [operator, lead]) page.on("pageerror", ({ message }) => errors.push(message));
  const token = await request(LEAD, "Muster Testfirma GmbH", "full", 20);
  const other = await request("alex@example.test", "Beispiel AG", "small", 21);
  await request("robin@example.test", "Probe & Partner", "full", 22);

  await operator.goto(`http://localhost:${ports.admin}/operator.html`);
  await signIn(operator, OPERATOR);
  const line = (email: string) => operator.locator("#bookings tr.line", { hasText: email });
  for (const email of [LEAD, "alex@example.test", "robin@example.test"]) {
    await line(email).getByRole("button", { name: "Confirm" }).click();
    await expect(line(email)).toContainText("Awaiting payment");
  }
  const paidFor = async (company: string) => {
    const customer = [...stripe.customers.values()].find((c) => c.name === company)!;
    const invoice = [...stripe.invoices.values()].find((i) => i.customer === customer.id)!;
    await stripe.pay(invoice.id as string);
  };
  await paidFor("Muster Testfirma GmbH");
  await paidFor("Beispiel AG");
  const [{ id }] = (await call("GET", "/account", undefined, other)).bookings;
  await call("DELETE", `/bookings/${id}?credit=money`, undefined, other);
  await operator.reload();
  await expect(operator.locator("#stripe-mode")).toHaveText("Test mode: no real money");
  await expect(operator.locator("#refunds")).toBeVisible();
  await expect(operator.locator("#aside")).toBeHidden();
  await shotAll(operator, "panel-test-mode");
  await operator.goto(`http://localhost:${ports.admin}/operator.html#settings`);
  await expect(operator.locator("#automatic-warning")).toContainText("test mode");
  await expect(operator.locator("#credit-mode")).toBeVisible();
  await shot(operator, "settings-test-mode");

  await accounts.close();
  await stripe.close();
  await serve("live");

  await operator.reload();
  await expect(operator.locator("#automatic-part")).toBeVisible();
  await expect(operator.locator("#automatic-warning")).toBeHidden();
  await expect(operator.locator("#credit-mode")).toBeHidden();
  await shot(operator, "settings-live");
  await operator.getByRole("button", { name: "Back to the bookings" }).first().click();
  await expect(operator.locator("#stripe-mode")).toHaveText("Live: real money");
  await expect(operator.locator("#refunds")).toBeHidden();
  const aside = operator.locator("#aside");
  await expect(aside.locator("summary")).toHaveText(
    "From the test time, not real money: 2 sessions, 1 refund",
  );
  await expect(aside).toContainText("Nothing is to be sent: it was paid by test card.");
  await expect(line(LEAD)).toContainText("Not real: test card");
  await expect(line("robin@example.test")).toContainText("Requested");
  await shotAll(operator, "panel-live");

  await lead.goto(`http://localhost:${ports.admin}/account.html`);
  await lead.evaluate(([key, value]) => localStorage.setItem(key!, value!), [TOKEN_KEY, token]);
  await lead.reload();
  await expect(lead.getByText("It was paid in our test phase", { exact: false })).toBeVisible();
  await shotAll(lead, "lead-live");

  // The one that waits again gets a real invoice, once the operator says so.
  await line("robin@example.test").getByRole("button", { name: "Confirm" }).click();
  await expect(line("robin@example.test")).toContainText("LIVE-0001");
  await paidFor("Probe & Partner");
  await operator.reload();
  await expect(line("robin@example.test")).toContainText("Paid");
  await expect(line("robin@example.test")).not.toContainText("Not real");
  await expect(aside.locator("summary")).toContainText("1 session, 1 refund");
  await shotAll(operator, "panel-live-paid");
  await operator.getByRole("button", { name: "Reports", exact: true }).click();
  await expect(operator.locator("#report")).toContainText("Payments are real since");
  await shotAll(operator, "reports-live");
  expect(errors).toEqual([]);
});
