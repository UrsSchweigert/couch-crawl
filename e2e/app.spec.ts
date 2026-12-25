/// <reference types="node" />
/**
 * The team lead's app on a phone: it shows sessions, moves and cancels them and controls one, and
 * neither says a price nor leads to a page that does (D16). The sessions are requested, confirmed and
 * paid as on the web, by calls.
 */
import { expect, test, type Page } from "@playwright/test";
import { WebSocket } from "ws";
import { encodeMessage, joinMessage } from "@couch-crawl/protocol";
import { MemoryDatabase } from "../services/account/src/database";
import type { Mail } from "../services/account/src/mail";
import { startAccountServer, type AccountServer } from "../services/account/src/server";
import { fakeStore } from "../services/account/src/store";
import { accountBookings } from "../services/game/src/bookings";
import { startGameServer, type GameServer } from "../services/game/src/server";

const HOUR = 60 * 60 * 1000;
const LEAD = "robin.example@example.test";
const OPERATOR = "operator@example.test";
/** What the account service's clock is ahead of the real one. */
let ahead = 0;
let ports: { server: number; account: number; app: number };
let accounts: AccountServer;
let games: GameServer;
const mails: Mail[] = [];
const sockets: WebSocket[] = [];

type Call = (path: string, body?: unknown, method?: string) => Promise<Record<string, unknown>>;
const caller =
  (token: string): Call =>
  async (path, body, method = body === undefined ? "GET" : "POST") => {
    const response = await fetch(`http://127.0.0.1:${ports.account}${path}`, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    expect(response.ok, `${method} ${path}`).toBe(true);
    return response.status === 204 ? {} : ((await response.json()) as Record<string, unknown>);
  };
const code = (): string => /\d{6}/.exec(mails.at(-1)!.text)![0];
async function signedIn(email: string): Promise<Call> {
  const { ticket } = await caller("")("/signin/code", { email });
  const { token } = await caller("")("/signin", { email, code: code(), ticket });
  return caller(token as string);
}

/** A session in so many days, in the afternoon, as far as `state`. */
async function session(
  [lead, operator]: [Call, Call],
  kind: "trial" | "play",
  days: number,
  state: "requested" | "confirmed" | "paid",
): Promise<string> {
  const at = new Date(Date.now() + ahead + days * 24 * HOUR).setUTCHours(13, 0, 0, 0);
  const query = new URLSearchParams({
    kind,
    from: new Date(at).toISOString(),
    to: new Date(at + 2 * HOUR).toISOString(),
  });
  const { starts } = (await lead(`/starts?${query}`)) as { starts: string[] };
  const billing = {
    ...{ company: "Muster Testfirma GmbH", street: "Beispielweg 1", zip: "00000" },
    ...{ city: "Musterstadt", country: "DE" },
  };
  const play = { size: "small", billing, prices: { small: 99 }, freeHours: 48 };
  const { id } = await lead("/bookings", {
    ...{ kind, start: starts[0] },
    ...(kind === "play" ? play : {}),
  });
  if (state !== "requested") await operator("/operator/confirm", { booking: id });
  if (state === "paid" && kind === "play") await lead("/payments", { booking: id });
  return id as string;
}

// Playwright wants the fixtures as a pattern, also where none is used.
// eslint-disable-next-line no-empty-pattern
test.beforeAll(async ({}, info) => {
  ports = info.config.metadata as typeof ports;
  const database = new MemoryDatabase();
  const windows = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
  await database.atomically((tx) =>
    tx.putOpening({ windows, hosting: windows, closed: [], capacity: 5 }),
  );
  let source = 0;
  accounts = await startAccountServer({
    ...{ port: ports.account, database, store: fakeStore, key: "test key" },
    mail: { send: async (_, mail) => void mails.push(mail) },
    serverKey: "test server key",
    operators: [OPERATOR],
    // Each call from elsewhere: the limits are not what is tested here.
    source: () => `test-${source++}`,
    site: "https://wickwardens.com/play/",
    accountPage: "https://wickwardens.com/admin/account.html",
    now: () => Date.now() + ahead,
  });
  games = await startGameServer({
    port: ports.server,
    bookings: accountBookings(`http://127.0.0.1:${ports.account}`, "test server key"),
  });
});
test.beforeEach(() => void (ahead = 0));
test.afterAll(async () => {
  for (const socket of sockets) socket.close();
  await games?.close();
  await accounts?.close();
});

/** For the store pages and for looking at it: `SHOTS=<folder>`. */
async function shot(page: Page, name: string): Promise<void> {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
}

/** An amount, a currency, a shop, or a call to buy. "It is not paid" may stand there. */
const MONEY =
  /\bEUR\b|€|(?<![:\d])(99|149|199|50|150)\b(?!:)|\bprices?\b|checkout|\bbuy\b|\bpay\b|\bcard\b|request a (session|play|free)/i;

/** What can be seen says no price, and no link leads out; nothing sticks out to the side. */
async function clean(page: Page): Promise<void> {
  const text = await page.evaluate(() => document.body.innerText);
  expect(text).not.toMatch(MONEY);
  const links = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>("a[href]")].map((a) => a.href),
  );
  for (const link of links) expect(link).toMatch(/^mailto:\?/);
  // The mail that the lead sends has the players' link and no other.
  for (const link of links) {
    const sites = decodeURIComponent(link).match(/https?:\/\/\S+/g) ?? [];
    for (const site of sites)
      expect(site).toMatch(/^https:\/\/wickwardens\.com\/play\/\?code=\w+$/);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
}

async function signIn(page: Page, address = LEAD): Promise<void> {
  await page.locator("#email").fill(address);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(code());
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("sessions in every state, without a price or a way to one", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (line) => {
    if (/Content Security Policy/.test(line.text())) errors.push(line.text());
  });
  const calls: [Call, Call] = [await signedIn(LEAD), await signedIn(OPERATOR)];
  await session(calls, "play", 9, "paid");
  await session(calls, "play", 16, "confirmed");
  await session(calls, "play", 30, "requested");

  await page.goto("/");
  await expect(page.locator("#ask-code")).toBeVisible();
  await clean(page);
  await shot(page, "1-sign-in");
  await signIn(page);
  const rows = page.locator("#bookings > li");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Send the link to your team");
  await expect(rows.nth(1)).toContainText("Confirmed, not paid yet");
  await expect(rows.nth(1).getByLabel("Session link")).toHaveCount(0);
  await expect(rows.nth(2)).toContainText("Waiting for our answer");
  await clean(page);
  await shot(page, "2-sessions");

  // All of it, with the history and the whole privacy text.
  for (const row of await rows.all()) await row.getByRole("button", { name: /history$/ }).click();
  await page.getByText("Privacy", { exact: true }).click();
  await expect(rows.nth(1)).toContainText("It was not paid yet");
  await expect(page.locator("footer")).toContainText("Controller: DerSchweigert");
  await clean(page);

  // Another time for the first one, and the last one is cancelled.
  await rows.nth(0).getByRole("button", { name: "Change time" }).click();
  await expect(page.locator("#start option").first()).toBeAttached();
  await page.locator("#start").selectOption({ index: 2 });
  await page.locator("#move").scrollIntoViewIfNeeded();
  await clean(page);
  await shot(page, "4-another-time");
  await page.getByRole("button", { name: "Ask for the new time" }).click();
  await expect(page.locator("#notice")).toContainText("New time requested");
  await expect(rows.nth(0)).toContainText("Waiting for our answer");
  await rows.nth(2).getByRole("button", { name: "Cancel request" }).click();
  await clean(page);
  await rows
    .nth(2)
    .getByRole("button", { name: /^Confirm: cancel/ })
    .click();
  await expect(page.locator("#notice")).toContainText("Cancelled");
  await expect(rows.nth(2)).toContainText("Cancelled");
  await clean(page);

  // Whatever puts a link on the page: a tap on it opens nothing.
  await page.evaluate(() => {
    for (const href of ["https://wickwardens.com/admin/account.html", "account.html"]) {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = "way out";
      document.body.prepend(link);
    }
  });
  const before = page.url();
  for (const link of await page.getByText("way out").all()) await link.click();
  await expect(page.locator("#account")).toBeVisible();
  expect(page.url()).toBe(before);

  await page.reload();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator("#ask-code")).toBeVisible();
  await expect(page.locator("#bookings > li")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the link of a session leads to its controls", async ({ page }) => {
  const address = "kim.example@example.test";
  const calls: [Call, Call] = [await signedIn(address), await signedIn(OPERATOR)];
  await session(calls, "play", 3, "paid");
  const { bookings } = (await calls[0]("/account?zone=UTC")) as {
    bookings: { link: string; start: string }[];
  };
  const link = new URL(bookings[0]!.link);
  const session_ = link.searchParams.get("code")!;
  // As `appUrlOpen` does with the link of a mail.
  await page.goto(`/index.html?code=${session_}`);
  await signIn(page, address);
  await expect(page.locator("#session-about")).toContainText("The controls open then");
  await clean(page);

  ahead = Date.parse(bookings[0]!.start) + 60_000 - Date.now();
  await page.getByRole("button", { name: "Connect again" }).click();
  await expect(page.locator(".controls")).toContainText("In the lobby");
  for (const name of ["Anna", "Jonas", "Mira"]) {
    const socket = new WebSocket(`ws://127.0.0.1:${ports.server}/s/${session_}?role=client`);
    sockets.push(socket);
    await new Promise((resolve, reject) => socket.on("open", resolve).on("error", reject));
    socket.send(encodeMessage(joinMessage(name)));
  }
  await expect(page.locator(".controls li")).toHaveCount(3);
  await clean(page);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator(".controls")).toContainText("Running");
  await clean(page);
  await shot(page, "3-controls");
  await page.locator(".controls li").first().scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const list = document.querySelector(".controls ul")!.getBoundingClientRect();
    window.scrollBy(0, list.top - 120);
  });
  await shot(page, "5-players");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.locator(".controls")).toContainText("Paused");

  await page.getByRole("button", { name: "Your sessions" }).click();
  await expect(page.locator("#bookings > li")).toContainText("Running now");
  await clean(page);
  await page.goBack();
  await expect(page.locator(".controls")).toContainText("Paused");
});

test("a link of somebody else's session, and the account deleted", async ({ page }) => {
  await page.goto("/index.html?code=ABCDEFGH");
  await signIn(page, "new.example@example.test");
  await expect(page.locator("#notice")).toContainText("belongs to no open session");
  await expect(page.locator("#bookings")).toContainText("no session for this address");
  await clean(page);
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Confirm: delete account" }).click();
  await expect(page.locator("#problem")).toContainText("Your account is deleted");
  await expect(page.locator("#ask-code")).toBeVisible();
});
