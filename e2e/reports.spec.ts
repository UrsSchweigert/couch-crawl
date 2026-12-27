/**
 * The operator's reports with made-up data and with none: period, figures, files, settings, and as
 * a printed page. `SHOTS=<folder>` keeps pictures.
 */
import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  SIZE_TARIFFS,
  priceOf,
  type Failure,
  type Host,
  type Size,
  type StayCounts,
} from "@couch-crawl/protocol";
import { MemoryDatabase, type Booking } from "../services/account/src/database";
import type { Mail } from "../services/account/src/mail";
import { startAccountServer, type AccountServer } from "../services/account/src/server";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** Made up, and fixed, so that the pictures are the same every day. */
const NOW = Date.parse("2027-09-15T09:30:00Z");
const OPERATOR = "operator@example.test";
let accounts: AccountServer;
let database: MemoryDatabase;
let mails: { address: string; mail: Mail }[];
let ports: { account: number; admin: number };
let errors: string[];

// eslint-disable-next-line no-empty-pattern
test.beforeEach(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  errors = [];
  mails = [];
  database = new MemoryDatabase();
  accounts = await startAccountServer({
    port: ports.account,
    database,
    mail: { send: async (address, mail) => void mails.push({ address, mail }) },
    key: "test key",
    operators: [OPERATOR],
    site: "http://game.example.test/",
    now: () => NOW,
  });
});
test.afterEach(async () => {
  await accounts?.close();
});

/** Now and then something fails; one day the server fell over. */
function staysOf(day: number, start: number, n: number): StayCounts {
  const version = `v0.${day < -40 ? 1 : 2}.${40 + Math.floor(day / 12)}`;
  const kind = ({ 0: "error", 1: "graphics", 2: "out" } as const)[Math.abs(day) % 14];
  const crash = day === -6;
  const about = { at: new Date(start + HOUR).toISOString(), version };
  const latest: Failure[] = crash
    ? [{ ...about, kind: "crash", n }]
    : kind
      ? [{ ...about, kind, browser: day % 3 ? "chrome" : "safari", n: 1 }]
      : [];
  const kinds = Object.fromEntries(latest.map((one) => [one.kind, one.n]));
  const failed = latest[0]?.n ?? 0;
  return { version, n, failed, crashes: crash ? 1 : 0, stalls: 0, kinds, latest };
}

/** 16 months of a small business that grows, most of it forgotten since but for its totals. */
async function madeUp(): Promise<void> {
  let x = 7;
  const roll = (n: number): number => (x = (x * 48271) % 2147483647) % n;
  const all: Booking[] = [];
  for (let day = -480; day < 45; day++) {
    if (roll(100) > 14 + (day + 480) / 14) continue;
    const lead = `lead${roll(60)}@example.test`;
    const midnight = Math.floor(NOW / DAY + day) * DAY;
    const weekday = new Date(midnight).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const start = midnight + [8, 9, 12, 13, 14, 14, 15][roll(7)]! * HOUR;
    const asked = Math.min(start - (1 + roll(40)) * DAY, NOW - roll(90) * HOUR);
    const trial = roll(5) < 2;
    const size = (["small", "medium", "medium", "full"] as Size[])[roll(4)]!;
    const host = ([undefined, undefined, "kickoff", "session"] as (Host | undefined)[])[roll(4)];
    const fate = roll(12);
    const coming = start > NOW;
    const products = trial ? [] : [size, ...(host ? [`host-${host}` as const] : [])];
    const prices = Object.fromEntries(products.map((product) => [product, priceOf(product)]));
    const total = products.reduce((sum, product) => sum + priceOf(product), 0);
    const base = {
      ...{ id: `b${day}`, email: lead, start, code: `C${day}`, held: [] },
      ...(trial ? { kind: "trial" as const } : { kind: "play" as const, size, prices }),
      ...(host && !trial ? { host } : {}),
      history: [{ at: asked, what: "requested" as const, start }],
    };
    const confirmed = { at: asked + 5 * HOUR, what: "confirmed" as const, start };
    if (coming && fate < 3) all.push({ ...base, state: "requested" });
    else if (coming && fate < 5 && !trial) {
      const history = [...base.history, { ...confirmed, due: total }];
      all.push({ ...base, state: "awaiting-payment", history });
    } else if (fate === 0) all.push({ ...base, state: "declined" });
    else if (fate === 1 && !coming) all.push({ ...base, state: "lapsed" });
    else {
      const history = [...base.history, { ...confirmed, ...(trial ? {} : { due: total }) }];
      const received = { at: Math.min(asked + DAY, NOW), eur: total };
      const paid = { ...base, history, held: products, ...(trial ? {} : { received }) };
      const late = fate === 2 && !trial;
      const seats = trial ? 2 : SIZE_TARIFFS[size].seats;
      const players = Math.max(seats - roll(3), 1);
      const [floor, won] = trial ? [1 + roll(3), 0] : [3 + roll(8), 0];
      const run = {
        ...{ players, minutes: trial ? 20 + roll(38) : 90 + roll(140), floor, runs: 1 + roll(3) },
        ...{ won: floor === 10 ? 1 : won, reconnects: roll(4), measured: players },
        ...{ loadSeconds: players * (4 + roll(9)), slowLoads: roll(9) === 0 ? 1 : 0 },
        ...{ slowFrames: roll(4) === 0 ? 1 : 0, fell: { [floor]: 1 + roll(2) } },
        browsers: { chrome: Math.ceil(players / 2), edge: Math.floor(players / 2) },
        stays: staysOf(day, start, players),
      };
      const played = !coming && roll(12) > 0 ? { played: { run } } : {};
      if (late) all.push({ ...paid, state: "cancelled", late: true });
      else all.push({ ...paid, ...played, state: "booked" });
    }
  }
  await database.atomically((tx) => {
    for (const booking of all) tx.putBooking(booking);
    tx.putReports({ months: {}, since: NOW - 480 * DAY });
    for (const { id, start } of all) if (start < NOW - 90 * DAY) tx.deleteBooking(id, NOW);
    const none = { small: 0, medium: 0, full: 0, "host-kickoff": 0, "host-session": 0 };
    const account = { created: NOW, email: "lead1@example.test" };
    const credits = { ...none, small: 2, full: 1 };
    tx.putAccount({ ...account, credits, worth: { small: [99, 0], full: [199] } });
    tx.count(NOW, "credits.given", 1);
    for (let i = 1; i <= 3; i++) {
      const number = `CC-2027-000${i}`;
      tx.putInvoice({
        ...{ number, booking: `x${i}`, email: "lead1@example.test", start: "", sent: NOW },
        ...{ company: i === 2 ? "=Muster & Co" : "Muster Testfirma GmbH", issued: `2027-09-0${i}` },
        ...{ service: `2027-09-1${i}`, total: i === 3 ? -9900 : 9900 },
        ...(i === 3 ? { cancels: "CC-2027-0001" } : i === 1 ? { cancelledBy: "CC-2027-0003" } : {}),
      });
    }
  });
}

async function shot(page: Page, name: string, fullPage = true): Promise<void> {
  if (process.env.SHOTS) {
    // The bar sticks to the top of the window.
    if (fullPage) await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage });
  }
}

async function part(section: Locator, name: string): Promise<void> {
  if (process.env.SHOTS) await section.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
}

async function open(page: Page): Promise<void> {
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://localhost:${ports.admin}/operator.html`);
  await page.locator("#email").fill(OPERATOR);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(/\d{6}/.exec(mails.at(-1)!.mail.text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "Reports" }).click();
  await expect(page.locator("#report")).toContainText("Report for September 2027");
}

const fits = async (page: Page): Promise<void> =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

test.use({ timezoneId: "Europe/Berlin", viewport: { width: 1440, height: 900 } });

test("reports of a month and a year, as files and on paper", async ({ page }) => {
  await madeUp();
  await open(page);
  const report = page.locator("#report");
  await expect(page.locator("#bookings-view")).toBeHidden();
  await expect(report.locator(".chart svg")).toHaveCount(5);
  await expect(report).toContainText("The latest sessions as played");
  await expect(report).not.toContainText("example.test");
  await shot(page, "month");
  await shot(page, "month-top", false);
  const stays = report.locator("section", { hasText: "One person's stay" });
  await expect(stays.getByText("Rests on")).toContainText(/Rests on \d+ stays/);
  await expect(stays.getByRole("table", { name: "Failures by kind" })).toContainText("fell over");
  await part(stays, "stays");
  await fits(page);

  await report.locator(".column").nth(8).hover();
  await expect(page.locator("#tip")).toContainText("Sep");
  await shot(page, "tooltip", false);

  // The file says what the table says; a formula typed by somebody is text.
  const wait = page.waitForEvent("download");
  await page.getByTitle('Save "Invoices issued"').click();
  const file = await wait;
  expect(file.suggestedFilename()).toBe("wickwardens-invoices-2027-09.csv");
  const text = await readFile((await file.path())!, "utf8");
  expect(text).toContain('CC-2027-0002;2027-09-02;2027-09-12;"\'=Muster & Co";99,00;;');
  expect(text).toContain("In all;;;;99,00;;");

  await page.locator("#report-month").selectOption({ label: "Whole year" });
  await expect(report).toContainText("Report for 2027");
  await shot(page, "year");
  await page.locator("#report-year").selectOption("2026");
  await expect(report).toContainText("Report for 2026");

  // What the owner sets is kept and counts.
  await page.locator("#report-prepare").fill("60");
  await page.locator("#report-other-last").fill("21000");
  await page.locator("#report-mail").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#report-note")).toHaveText("Saved.");
  await expect(report).toContainText("Report for 2026");
  await expect(report).toContainText("plus 60 minutes to prepare");
  await expect(report.locator(".meter").first()).toContainText(/2\d,\d{3} EUR of 25,000 EUR/);
  await page.reload();
  await expect(page.locator("#report-mail")).toBeChecked();
  await expect(page.locator("#report-other-last")).toHaveValue("21000");

  // Money paid back is added beside what was received.
  await expect(page.locator("#report-correct-day")).toHaveValue("2027-09-15");
  await page.locator("#report-year").selectOption("2027");
  await expect(report).not.toContainText("Corrections");
  await page.locator("#report-correct-eur").fill("99.5");
  await page.getByRole("button", { name: "Add the correction" }).click();
  await expect(page.locator("#report-correct-note")).toHaveText("Money paid back needs a minus.");
  await page.locator("#report-correct-eur").fill("-99.5");
  // The answer to the first try is lost after the service has added it.
  await page.route(
    "**/operator/corrections",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await page.getByRole("button", { name: "Add the correction" }).click();
  await expect(page.locator("#problem")).toContainText("No answer from the server");
  await page.getByRole("button", { name: "Add the correction" }).click();
  await expect(page.locator("#report-correct-note")).toHaveText("Added.");
  const corrections = page.getByRole("table", { name: "Corrections of the money received" });
  await expect(corrections).toContainText("15 Sept 2027Money paid back15 Sept 2027-99.50 EUR");
  await expect(corrections.locator("tbody tr")).toHaveCount(1);
  await shot(page, "corrected");
  await fits(page);

  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#bar")).toBeHidden();
  await expect(page.locator("#report-options")).toBeHidden();
  if (process.env.SHOTS) {
    await page.pdf({ path: `${process.env.SHOTS}/print.pdf`, format: "A4" });
  }
  await page.emulateMedia({ media: "screen" });

  await page.getByRole("button", { name: "Back to the bookings" }).click();
  await expect(page.locator("#bookings")).toBeVisible();
  await page.getByRole("button", { name: "Reports" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator("#ask-code")).toBeVisible();
  await expect(report).toBeEmpty();
  expect(errors).toEqual([]);
});

test("reports with nothing in them", async ({ page }) => {
  await open(page);
  const report = page.locator("#report");
  await expect(report).toContainText("No money received in 2027.");
  await expect(report).toContainText("Nothing waits.");
  await expect(report).toContainText("No session of September 2027 was reported as played.");
  await expect(report).toContainText("No invoice was issued in September 2027.");
  await expect(report).toContainText("No stay was counted in September 2027.");
  await part(report.locator("section", { hasText: "One person's stay" }), "stays-empty");
  await expect(report).not.toContainText(/NaN|undefined|Infinity/);
  await shot(page, "empty");
  for (const width of [1280, 1920, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await fits(page);
  }
  expect(errors).toEqual([]);
});

test("a service from before there were reports", async ({ page }) => {
  await page.route("**/operator/reports", (route) =>
    route.fulfill({
      ...{ status: 404, contentType: "application/json", body: '{"error":"not-found"}' },
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://localhost:${ports.admin}/operator.html#reports`);
  await page.locator("#email").fill(OPERATOR);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(/\d{6}/.exec(mails.at(-1)!.mail.text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#report")).toContainText("no reports yet");
  expect(errors).toEqual([]);
});
