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
import { PLAYED, tellPlayed } from "./played";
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
  const play = { size: "small", billing, prices: { small: 99 }, freeHours: 24 };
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
  await expect(rows.nth(2)).toContainText("Requested");
  await clean(page);

  // All of each, with the history, on a screen of its own; and the whole privacy text.
  const booking = page.locator("#booking");
  const open = (at: number) => rows.nth(at).getByRole("button").last().click();
  const home = () => page.locator("main button:visible", { hasText: "‹ Your bookings" }).click();
  for (const [at, words] of [
    [0, "You requested a session"],
    [1, "It was not paid yet"],
    [2, "Waiting for our answer"],
  ] as const) {
    await open(at);
    await expect(booking).toContainText(words);
    await expect(booking).toContainText("History");
    await clean(page);
    await home();
    await expect(rows).toHaveCount(3);
  }
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByText("Privacy", { exact: true }).click();
  await expect(page.locator("footer")).toContainText("Controller: DerSchweigert");
  await clean(page);
  // The phone's own way back leads there too.
  await page.goBack();

  // Another time for the first one, and the last one is cancelled.
  await open(0);
  await booking.getByRole("button", { name: "Change time" }).click();
  await expect(page.locator("#start option").first()).toBeAttached();
  await page.locator("#start").selectOption({ label: "16:00" });
  await clean(page);
  await shot(page, "4-another-time");
  await page.getByRole("button", { name: "Ask for the new time" }).click();
  await expect(page.locator("#notice")).toContainText("New time requested");
  await expect(booking).toContainText("Waiting for our answer");
  await home();
  await open(2);
  await booking.getByRole("button", { name: "Cancel request" }).click();
  await clean(page);
  await booking.getByRole("button", { name: /^Confirm: cancel/ }).click();
  await expect(page.locator("#notice")).toContainText("Cancelled");
  await expect(booking).toContainText("Cancelled");
  await clean(page);
  await home();
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: /^Past sessions/ }).click();
  await expect(page.locator("#past > li")).toContainText("Cancelled");
  await clean(page);
  await home();

  // With only past ones left it does not say that there is none for this address.
  const kept = await signedIn(LEAD);
  const { bookings } = (await kept("/account")) as { bookings: { id: string; state: string }[] };
  for (const { id, state } of bookings) {
    if (state !== "cancelled") await kept(`/bookings/${id}?credit=back`, undefined, "DELETE");
  }
  await page.reload();
  await expect(page.locator("#bookings")).toContainText("No session is coming up");
  await expect(page.locator("#bookings")).not.toContainText("no session for this address");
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
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.locator("#ask-code")).toBeVisible();
  await expect(page.locator("#bookings > li")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the choice between money and credit names no amount (#115)", async ({ page }) => {
  const address = "jo.example@example.test";
  const calls: [Call, Call] = [await signedIn(address), await signedIn(OPERATOR)];
  await session(calls, "play", 28, "paid");
  await page.goto("/");
  await signIn(page, address);
  const row = page.locator("#bookings > li");
  await expect(row).toContainText("everything you paid, as money or as credit");
  await row.getByText("Read more").click();
  await expect(row).toContainText("80% of what you paid as money, or 100% as credit");
  await row.getByRole("button").last().click();
  const booking = page.locator("#booking");
  await expect(booking.getByRole("button", { name: "Cancel for a credit" })).toBeVisible();
  await booking.getByRole("button", { name: "Cancel for the money" }).click();
  const second = booking.getByRole("button", { name: /^Confirm: cancel for the money, all of/ });
  await expect(second).toBeVisible();
  await clean(page);
  await shot(page, "5-choice");
  await second.click();
  await expect(booking).toContainText("100% of what you paid with money goes back");
  await clean(page);
});

test("the link of a session leads to its controls", async ({ page }) => {
  const address = "kim.example@example.test";
  const calls: [Call, Call] = [await signedIn(address), await signedIn(OPERATOR)];
  await session(calls, "play", 3, "paid");
  await session(calls, "play", 24, "requested");
  const { bookings } = (await calls[0]("/account?zone=UTC")) as {
    bookings: { link: string; start: string }[];
  };
  const link = new URL(bookings[0]!.link);
  const session_ = link.searchParams.get("code")!;
  // As `appUrlOpen` does with the link of a mail.
  await page.goto(`/index.html?code=${session_}`);
  await signIn(page, address);
  await expect(page.locator("#session-about")).toContainText(
    "The controls open 10 minutes before the start",
  );
  await clean(page);

  // Open for joining before the start: the run waits.
  ahead = Date.parse(bookings[0]!.start) - 5 * 60_000 - Date.now();
  await page.getByRole("button", { name: "Connect again" }).click();
  const controls = page.locator(".screens");
  await expect(controls).toContainText("The session begins at");
  await expect(page.getByRole("button", { name: /^Start the run/ })).toBeDisabled();
  await clean(page);
  await shot(page, "early-controls");
  await page.getByRole("button", { name: "Leave" }).click();
  await expect(page.locator("#bookings > li").first()).toContainText("Open for joining");
  await clean(page);
  await shot(page, "early-sessions");
  await page.goBack();
  await expect(controls).toContainText("The session begins at");

  // The clock of the game server is not the one that is turned here.
  games.sessions.get(session_)!.holdUntil(0, bookings[0]!.start);
  ahead = Date.parse(bookings[0]!.start) + 60_000 - Date.now();
  const tab = (name: string) =>
    page.getByRole("navigation").getByRole("button", { name, exact: true }).click();
  /** Nothing of a booking stands beside the controls. */
  const apart = async (): Promise<void> => {
    await clean(page);
    const seen = await page.evaluate(() => document.body.innerText);
    expect(seen).not.toMatch(/your bookings|change time|cancel|sign out|delete account/i);
  };
  await expect(controls).toContainText("In the village, not started");
  for (const name of ["Anna", "Jonas", "Mira"]) {
    const socket = new WebSocket(`ws://127.0.0.1:${ports.server}/s/${session_}?role=client`);
    sockets.push(socket);
    await new Promise((resolve, reject) => socket.on("open", resolve).on("error", reject));
    socket.send(encodeMessage(joinMessage(name)));
  }
  await expect(page.locator(".screens .strip li")).toHaveCount(3);
  await expect(controls).toContainText("3 of 5 are here");
  await apart();
  await page.getByRole("button", { name: /^Start/ }).click();
  await expect(controls).toContainText("The Surface");
  await apart();
  await shot(page, "3-controls");
  await tab("Party");
  await expect(page.locator(".screens .gallery li")).toHaveCount(3);
  await expect(page.locator(".screens .gallery li").first()).toContainText("100 % health");
  await expect(page.locator(".screens .gallery li").first()).toContainText(/\d+ ms/);
  await apart();
  await shot(page, "5-players");
  await tab("Chronicle");
  await expect(controls.locator("table")).toContainText("Mira");
  await apart();
  await tab("Setup");
  await apart();
  await tab("Now");
  await page.getByRole("button", { name: /^Pause/ }).click();
  await expect(controls).toContainText("Paused");

  await page.getByRole("button", { name: "Leave" }).click();
  const listed = page.locator("#bookings > li");
  await expect(listed).toHaveCount(2);
  await expect(listed.first()).toContainText("Running now");
  await expect(listed.last()).toContainText("Requested");
  // No control of the session stands beside the bookings.
  await expect(controls).toHaveCount(0);
  await clean(page);
  // The picture of the store pages: while a session runs, its line is not about what comes back.
  expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/\bpaid\b|money|credit/i);
  await shot(page, "2-sessions");
  await page.goBack();
  await expect(controls).toContainText("Paused");
});

test("past sessions say how far the team got, without a price (#125)", async ({ page }) => {
  const address = "record@example.test";
  const calls: [Call, Call] = [await signedIn(address), await signedIn(OPERATOR)];
  for (const i of PLAYED.keys()) await session(calls, "play", i + 1, "paid");
  const { bookings } = (await calls[0]("/account?zone=UTC")) as {
    bookings: { link: string; start: string; end: string }[];
  };
  for (const [i, { link, start, end }] of bookings.entries()) {
    ahead = Date.parse(start) + HOUR - Date.now();
    const played = PLAYED[i];
    if (played) expect((await tellPlayed(ports.account, link, played)).status).toBe(204);
    ahead = Date.parse(end) + 60_000 - Date.now();
  }
  await page.goto("/");
  await signIn(page, address);
  const past = page.locator("#past > li");
  const open = async (at: number): Promise<void> => {
    await page.evaluate(() => (location.hash = "past"));
    await past.nth(at).getByRole("button").click();
  };
  await page.getByRole("button", { name: /^Past sessions/ }).click();
  await expect(past).toHaveCount(4);
  for (const [i, words] of ["No result", "Floor 7", "Won", "Floor 4"].entries()) {
    await expect(past.nth(i)).toContainText(words);
  }
  await expect(page.locator("#best")).toContainText("Sessions won1 of 3");
  await clean(page);
  await shot(page, "record-past-sessions");
  const booking = page.locator("#booking");
  await open(2);
  await expect(booking).toContainText("Deepest floorThe Last Hall");
  await expect(booking).toContainText("Quests done2");
  await clean(page);
  await shot(page, "record-session");
  await open(0);
  await expect(booking).toContainText("No result");
  await clean(page);
  await shot(page, "record-no-result");
});

test("a link of somebody else's session, and the account deleted", async ({ page }) => {
  await page.goto("/index.html?code=ABCDEFGH");
  await signIn(page, "new.example@example.test");
  await expect(page.locator("#notice")).toContainText("belongs to no open session");
  await expect(page.locator("#bookings")).toContainText("no session for this address");
  await clean(page);
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("button", { name: "Delete account", exact: true }).click();
  await page.getByRole("button", { name: "Confirm: delete account" }).click();
  await expect(page.locator("#problem")).toContainText("Your account is deleted");
  await expect(page.locator("#ask-code")).toBeVisible();
});
