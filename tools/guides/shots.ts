/**
 * Takes the pictures of the how-to guides from the running pages, with made-up people:
 *
 *   npx tsx tools/guides/shots.ts            all of them, into tools/guides/shots
 *   npx tsx tools/guides/shots.ts covers     only those of the first pages, from the website's
 *
 * It starts everything itself, on ports of its own: the account service and the game server in this
 * program, the two web apps beside it. No mail leaves the computer. CHROMIUM names a browser of your
 * own. The bots of the pictures from the dungeon are those of `?watch`; look at the pictures again
 * after a change of the simulation. Then `npm run guides` makes the PDFs.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type Locator, type Page } from "@playwright/test";
import { MemoryDatabase } from "../../services/account/src/database";
import type { Mail } from "../../services/account/src/mail";
import { startAccountServer } from "../../services/account/src/server";
import { fakeStore } from "../../services/account/src/store";
import { MemoryPictures } from "../../services/account/src/pictures";
import { accountBookings, accountPictures } from "../../services/game/src/bookings";
import { startGameServer } from "../../services/game/src/server";

const ROOT = join(import.meta.dirname, "../..");
const OUT = join(import.meta.dirname, "shots");
const [SERVER, ACCOUNT, GAME, ADMIN] = [8867, 8868, 5273, 5274];
const DAY = 24 * 60 * 60_000;
const OPERATOR = "operator@example.test";
const SITE = "https://wickwardens.com/play/";
const LEADS = "https://wickwardens.com/admin/";
const LEAD = "lead@example.test";
const PLAYERS = ["Jonas", "Priya", "Marek", "Sofia"];
/** The first pages have pictures of the website. */
const COVERS = {
  lead: "hero.webp",
  player: "story-clapper.webp",
  host: "story-village.webp",
  operator: "king.webp",
};
const INVOICE_TO = { company: "Example Ltd", street: "Sample Street 1", zip: "00000" };

let ahead = 0;
const mails: { address: string; mail: Mail }[] = [];
const lastCode = (): string => /\d{6}/.exec(mails.at(-1)!.mail.text)![0];

/** A web app on its own port; killed at the end. */
const apps: ChildProcess[] = [];
async function serve(app: string, port: number): Promise<void> {
  const env = {
    ...process.env,
    VITE_SERVER_PORT: String(SERVER),
    VITE_ACCOUNT_PORT: String(ACCOUNT),
    VITE_ADMIN_PORT: String(ADMIN),
  };
  const args = [join(ROOT, "node_modules/vite/bin/vite.js"), "--port", String(port)];
  apps.push(
    spawn(process.execPath, [...args, "--strictPort"], { cwd: join(ROOT, "apps", app), env }),
  );
  for (let i = 0; i < 120; i++) {
    if (await fetch(`http://localhost:${port}/`).catch(() => undefined)) return;
    await new Promise((wait) => setTimeout(wait, 500));
  }
  throw new Error(`${app} does not start on port ${port}`);
}

interface Clip {
  /** Only this part of the page, from the top of one thing to the bottom of another. */
  from?: Locator;
  to?: Locator;
  pad?: number;
  /** As wide as the window all the same. */
  wide?: boolean;
  /** Only so much of the window, from its top. */
  height?: number;
}
/** Kept small, for mails: phones this wide, everything else that. */
const [PHONE_WIDTH, WIDTH] = [560, 1240];
/** A page of the same browser that makes the pictures smaller. */
let studio: Page | undefined;

async function shot(page: Page, name: string, clip: Clip = {}): Promise<void> {
  const { from, to = from, pad = 10, wide = false, height: top } = clip;
  await page.evaluate("document.fonts.ready");
  // The address that people see, instead of this computer's.
  await page.evaluate(`for (const field of document.querySelectorAll("input[readonly]"))
    field.value = field.value
      .replace("http://localhost:${GAME}/", "${SITE}")
      .replace("http://localhost:${ADMIN}/", "${LEADS}")`);
  await page.waitForTimeout(400);
  const { width } = page.viewportSize()!;
  let png: Buffer;
  if (from && to) {
    const first = (await from.boundingBox())!;
    const last = (await to.boundingBox())!;
    const scrolled = (await page.evaluate("scrollY")) as number;
    const x = wide ? 0 : Math.max(0, Math.min(first.x, last.x) - pad);
    const right = wide
      ? width
      : Math.min(width, Math.max(first.x + first.width, last.x + last.width) + pad);
    const y = Math.max(0, first.y + scrolled - pad);
    const height = last.y + scrolled + last.height + pad - y;
    png = await page.screenshot({ fullPage: true, clip: { x, y, width: right - x, height } });
  } else if (top) png = await page.screenshot({ clip: { x: 0, y: 0, width, height: top } });
  else png = await page.screenshot();
  await keep(name, `data:image/png;base64,${png.toString("base64")}`, width < 500);
}

/** Writes a picture down as a small JPEG, which a PDF takes as it is. */
async function keep(name: string, url: string, phone = false): Promise<void> {
  const jpeg = (await studio!.evaluate(
    `(async () => {
      const picture = new Image();
      picture.src = "${url}";
      await picture.decode();
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(picture.width, ${phone ? PHONE_WIDTH : WIDTH});
      canvas.height = Math.round((picture.height * canvas.width) / picture.width);
      const pen = canvas.getContext("2d");
      pen.imageSmoothingQuality = "high";
      pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
    })()`,
  )) as string;
  writeFileSync(join(OUT, `${name}.jpg`), Buffer.from(jpeg, "base64"));
  console.log(name);
}

async function open(browser: Browser, width: number, height: number, scale = 2): Promise<Page> {
  const phone = width < 500 ? { isMobile: true, hasTouch: true } : {};
  const context = await browser.newContext({
    ...{ viewport: { width, height }, deviceScaleFactor: scale, ...phone },
    ...{ timezoneId: "Europe/Berlin", locale: "en-GB" },
  });
  context.setDefaultTimeout(120_000);
  // Nothing here is for the real pages.
  await context.route(/^https:/, (route) => route.abort());
  const page = await context.newPage();
  page.on("pageerror", (error) => console.log("page error:", error.message));
  return page;
}

async function signIn(page: Page, url: string, email: string, picture = ""): Promise<void> {
  await page.goto(url);
  await page.locator("#email").fill(email);
  if (picture) await shot(page, `${picture}-1`);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.locator("#enter-code").waitFor();
  await page.locator("#code").fill(lastCode());
  if (picture) await shot(page, `${picture}-2`);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const status = (page: Page): Promise<unknown> =>
  page.waitForFunction("window.couchNet && window.couchNet.view() !== undefined");

/** The intro, the two pages after it and the one that says what to do, which lie over the game at first. */
const gotIt = async (page: Page): Promise<void> => {
  await page.locator("#prologue button").click();
  await page.locator("#briefing").getByRole("button", { name: "Skip" }).click();
  await page.locator("#welcome").getByRole("button", { name: "Got it" }).click();
};

mkdirSync(OUT, { recursive: true });
const database = new MemoryDatabase();
const windows = [1, 2, 3, 4, 5].map((day) => ({ day, from: 7 * 60, to: 19 * 60 }));
await database.atomically((tx) =>
  tx.putOpening({ windows, hosting: windows, closed: [], capacity: 3 }),
);
const accounts = await startAccountServer({
  ...{ port: ACCOUNT, database, store: fakeStore, key: "test key", serverKey: "test server key" },
  mail: { send: async (address, mail) => void mails.push({ address, mail }) },
  operators: [OPERATOR],
  pictures: new MemoryPictures(),
  site: `http://localhost:${GAME}/`,
  accountPage: `http://localhost:${ADMIN}/account.html`,
  now: () => Date.now() + ahead,
});
const games = await startGameServer({
  port: SERVER,
  bookings: accountBookings(`http://127.0.0.1:${ACCOUNT}`, "test server key"),
  pictures: accountPictures(`http://127.0.0.1:${ACCOUNT}`, "test server key"),
});
let browser: Browser | undefined;
try {
  browser = await chromium.launch({
    ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}),
    args: [
      "--lang=en-GB",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  studio = await browser.newPage();
  await covers();
  if (process.argv[2] !== "covers") {
    await Promise.all([serve("game", GAME), serve("admin", ADMIN)]);
    await pages(browser);
    await dungeon(browser);
  }
} finally {
  await browser?.close();
  for (const app of apps) app.kill();
  await games.close();
  await accounts.close();
}

/** PDFs hold no WebP: as such these would be ten times as large. */
async function covers(): Promise<void> {
  for (const [name, picture] of Object.entries(COVERS)) {
    const webp = readFileSync(join(ROOT, "apps/site/img", picture));
    await keep(`cover-${name}`, `data:image/webp;base64,${webp.toString("base64")}`);
  }
}

/** The whole way of one booking, through the pages of everybody who has to do with it. */
async function pages(browser: Browser): Promise<void> {
  const lead = await open(browser, 390, 780);
  await signIn(lead, `http://localhost:${ADMIN}/account.html`, LEAD, "lead-sign-in");
  await lead.getByRole("button", { name: /^Request a session/ }).click();
  await lead.getByRole("radio", { name: /Play session/ }).check();
  await lead.getByRole("radio", { name: /^4 to 5 players/ }).check();
  await lead.getByRole("radio", { name: /kick-off/ }).check();
  // A Tuesday more than a week ahead.
  const next = new Date(Date.now() + 8 * DAY);
  next.setDate(next.getDate() + ((9 - next.getDay()) % 7));
  const day = next.toLocaleDateString("sv");
  await lead.locator("#day").fill(day);
  await lead.locator("#start").selectOption({ label: "14:00" });
  for (const [name, value] of Object.entries({ ...INVOICE_TO, city: "Sampletown" })) {
    await lead.locator(`#${name}`).fill(value);
  }
  await lead.locator("#book-button").click();
  const booking = lead.locator("#booking");
  await booking.getByText("Waiting for our answer").waitFor();

  const operator = await open(browser, 760, 700);
  await signIn(operator, `http://localhost:${ADMIN}/operator.html`, OPERATOR);
  const line = operator.locator("#future tr.line").first();
  await line.waitFor();
  const table = operator.locator("#bookings-view");
  await shot(operator, "operator-request", { from: table });
  await line.getByRole("button", { name: "Confirm", exact: true }).click();
  await line.getByRole("button", { name: "Mark as paid" }).click();
  await shot(operator, "operator-paid", { from: table });
  await operator.getByRole("button", { name: "Confirm: mark as paid" }).click();
  await line.getByRole("button", { name: "Host link" }).waitFor();
  await line.getByRole("button", { name: /^Sent/ }).click();
  await operator.locator("#future .mails details").first().waitFor();
  await shot(operator, "operator-booked", { from: table });
  await operator.getByRole("button", { name: "Settings" }).click();
  await shot(operator, "operator-opening", { from: operator.locator("#opening") });
  await shot(operator, "operator-guides", {
    from: operator.locator("section", { has: operator.locator("#guides") }).last(),
  });

  await lead.reload();
  await booking.getByLabel("Session link").waitFor();
  const link = await booking.getByLabel("Session link").inputValue();
  await shot(lead, "lead-link");
  const { bookings } = (await (
    await fetch(`http://127.0.0.1:${ACCOUNT}/operator/bookings`, {
      headers: {
        Authorization: `Bearer ${await operator.evaluate(() => localStorage.getItem("cc.account.token"))}`,
      },
    })
  ).json()) as { bookings: { hostLink: string; start: string }[] };
  const { hostLink, start } = bookings[0]!;

  const early = await open(browser, 1100, 640, 2);
  await early.goto(`${link}&lights=off`);
  await early.getByText("Your session begins").waitFor();
  await shot(early, "player-early");
  await early.context().close();

  ahead = new Date(start).getTime() - Date.now() + 60_000;
  const anna = await open(browser, 1366, 768, 2);
  await anna.goto(link);
  await anna.locator("#join input[name=name]").fill("Anna");
  // Higher for the two panels, or their ends would have to be scrolled to.
  await anna.setViewportSize({ width: 1366, height: 940 });
  await shot(anna, "player-join", { from: anna.locator("#join") });
  await anna.setViewportSize({ width: 1366, height: 768 });
  await anna.locator("#join input[name=name]").press("Enter");
  await status(anna);
  await gotIt(anna);
  await anna.locator("#practice").waitFor();
  const players: Page[] = [];
  for (const name of PLAYERS) {
    const page = await open(browser, 900, 500, 1);
    players.push(page);
    await page.goto(`${link}&lights=off`);
    await page.locator("#join input[name=name]").fill(name);
    await page.locator("#join input[name=name]").press("Enter");
    await status(page);
    await gotIt(page);
  }
  const { world } = games.sessions.get(new URL(link).searchParams.get("code")!)!;
  // Not all on one spot.
  const beside = [
    [0, 0],
    [-46, 30],
    [44, -34],
    [60, 28],
    [-20, 70],
  ] as const;
  world.heroes.forEach((hero, i) => {
    if (!hero || !beside[i]) return;
    hero.x += beside[i][0];
    hero.y += beside[i][1];
  });
  await anna.locator("#practice").getByText("Walk").waitFor();
  await anna.waitForTimeout(6000);
  await shot(anna, "player-practice", {
    from: anna.locator("#party"),
    to: anna.locator("#bar"),
    wide: true,
  });

  const host = await open(browser, 1366, 768, 2);
  await host.goto(hostLink);
  await host.locator("#join input[name=name]").fill("Robin");
  await shot(host, "host-join", { from: host.locator("#join") });
  await host.locator("#join input[name=name]").press("Enter");
  await status(host);
  await host.waitForTimeout(8000);
  await shot(host, "host-village", { from: host.locator("#game"), pad: 0 });

  await lead.reload();
  // The history further down names an amount.
  await shot(lead, "lead-running", { height: 505 });
  await lead.getByRole("link", { name: "Open the session" }).first().click();
  const controls = lead.locator("#session .screens");
  const tab = (name: string): Promise<void> =>
    controls.getByRole("navigation").getByRole("button", { name, exact: true }).click();
  await controls.getByText("Anna").first().waitFor();
  await shot(lead, "lead-before");
  await tab("Setup");
  await shot(lead, "lead-setup");
  await controls.getByRole("button", { name: "Link and invitations" }).click();
  await shot(lead, "lead-invite");
  await lead.goBack();
  await controls.getByRole("button", { name: /^Quests/ }).click();
  await shot(lead, "lead-quests");
  await tab("Now");
  await lead.getByRole("button", { name: /^Start/ }).click();
  await controls.getByRole("button", { name: /^Pause/ }).waitFor();
  // Down two floors without the walk: the camp comes with each new one.
  // The start has made a new world.
  const { world: run } = games.sessions.get(new URL(link).searchParams.get("code")!)!;
  const skipFloor = async (): Promise<void> => {
    run.travel = 1;
    run.clearedTicks = 1;
    await lead.waitForTimeout(3000);
  };
  await anna
    .locator("#game")
    .click({ trial: true })
    .catch(() => {});
  await anna.keyboard.press("x");
  await anna.setViewportSize({ width: 1366, height: 940 });
  await skipFloor();
  await skipFloor();
  await anna.waitForTimeout(3000);
  // It must not end before a slow computer has its picture.
  run.campTicks = 40 * 60;
  await shot(anna, "player-camp", { from: anna.locator("#camp") });
  run.campTicks = 1;
  await lead.waitForTimeout(4000);
  await shot(host, "host-floor", { from: host.locator("#game"), pad: 0 });
  await shot(lead, "lead-now");
  await tab("Party");
  await shot(lead, "lead-party");
  await controls.locator("li", { hasText: "Jonas" }).first().click();
  await shot(lead, "lead-player");
  for (const page of [...players, host, anna, lead, operator]) await page.context().close();
}

/** Bots at play, as the player sees it, and the bosses. */
async function dungeon(browser: Browser): Promise<void> {
  const scenes = [
    { name: "crypt", run: "seed=7&floor=1", tick: 13740 },
    { name: "revive", run: "seed=23&floor=5", tick: 4640 },
    { name: "boss", run: "seed=11&floor=3", tick: 24380 },
  ];
  for (const { name, run, tick } of scenes) {
    const page = await open(browser, 1366, 768, 2);
    await page.addInitScript(
      `localStorage.setItem("cc.sharp", "1"); localStorage.setItem("cc.size", "fill");`,
    );
    await page.goto(`http://localhost:${GAME}/?watch&safe&day=2027-03-10&${run}`);
    await page.waitForFunction("window.couchScene && window.couchWatch");
    await page.evaluate("window.couchWatch.paused = true");
    await page.waitForTimeout(3000);
    await page.addStyleTag({ content: "#watch, #story { visibility: hidden !important; }" });
    await page.evaluate(`(() => {
      const names = ["Anna", ...${JSON.stringify(PLAYERS)}, "Tom"];
      window.couchWatch.nameOf = (slot) => names[slot];
      const { world } = window.couchScene;
      while (world.tick < ${tick}) window.couchWatch.step(window.couchScene.world);
    })()`);
    await page.waitForTimeout(8000);
    await shot(page, `game-${name}`, { from: page.locator("#game"), pad: 0 });
    await page.context().close();
  }
}
