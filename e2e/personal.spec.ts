/// <reference types="node" />
/** A personal link: one seat, whichever browser opens it, and the only way in once the lead says so. */
import { expect, test, type Page } from "@playwright/test";
import { personalLink } from "../packages/protocol/src/index";
import { seatToken } from "../services/game/src/seats";

type Seen = Window & { couchNet?: { status: string } };

const status = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => (window as Seen).couchNet?.status);

/** In how many frames of the next three seconds the page draws its game. */
const drawn = (page: Page): Promise<number> =>
  page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>("#game canvas")!;
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl"))!;
    let [frames, calls] = [0, 0];
    const clear = gl.clear.bind(gl);
    gl.clear = (mask) => (calls++, clear(mask));
    for (const end = performance.now() + 3000; performance.now() < end;) {
      calls = 0;
      await new Promise(requestAnimationFrame);
      if (calls > 0) frames++;
    }
    return frames;
  });

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("an invited person has one seat, and the shared link can be switched off", async ({
  browser,
}) => {
  const errors: string[] = [];
  /** Without the light, as in the other tests: it is slow to draw without a graphics chip. */
  const dark = (link: string): string => link.replace(/(?=#)|$/, "&lights=off");
  /** Each in a browser of its own, as on another computer. */
  const open = async (url: string): Promise<Page> => {
    const page = await (await browser.newContext()).newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url);
    return page;
  };
  /** Joins with the name that is there; `press` alone does not wait for the form. */
  const enter = async (page: Page): Promise<void> => {
    await expect(page.locator("#join")).toBeVisible();
    await page.locator("#join input[name=name]").press("Enter");
  };

  const lead = await open("http://localhost:5174");
  await lead.locator("input[name=email]").fill("lead@example.test");
  await lead.locator("#sign-in button").click();
  await lead.getByRole("button", { name: "Create session" }).click();
  const tab = (name: string) =>
    lead.getByRole("navigation").getByRole("button", { name, exact: true }).click();
  const invitations = async (): Promise<void> => {
    await tab("Setup");
    await lead.getByRole("button", { name: "Link and invitations" }).click();
  };
  /** The one player there is, removed on the screen about them. */
  const remove = async (): Promise<void> => {
    await tab("Party");
    await players.click();
    await lead.getByRole("button", { name: "Remove" }).click();
    await lead.getByRole("button", { name: "Confirm: remove" }).click();
  };
  await invitations();
  const shared = await lead.locator("#controls input[readonly]").inputValue();
  await tab("Party");
  const players = lead.locator("#controls li .name");

  // As the mail program makes it; no mail is sent here.
  const { code, adminKey } = await lead.evaluate(
    () =>
      JSON.parse(localStorage.getItem("cc.lead.session")!) as { code: string; adminKey: string },
  );
  const seat = seatToken(adminKey, code, "anna@example.com");
  const site = shared.slice(0, shared.indexOf("?"));
  const link = personalLink(site, code, seat, "Anna Maria Magdalena Berg");

  const first = await open(dark(link));
  const field = first.locator("#join input[name=name]");
  await expect(field).toHaveValue("Anna Maria");
  await expect(first.locator("#join input[name=link]")).toBeHidden();
  await field.fill("Annie");
  await enter(first);
  await expect.poll(() => status(first)).toBe("playing");
  await expect(players).toHaveText(["Annie"]);

  // Loaded again it goes on without asking.
  await first.reload();
  await expect.poll(() => status(first)).toBe("playing");
  await expect(players).toHaveText(["Annie"]);

  const second = await open(dark(link));
  await enter(second);
  await expect.poll(() => status(second)).toBe("playing");
  await expect(first.getByText("You are playing somewhere else")).toBeVisible();
  await expect(players).toHaveText(["Anna Maria"]);
  await first.context().close();

  await expect(lead.getByText("Whoever you mute or remove can come in again")).toBeVisible();
  await invitations();
  await lead.getByRole("button", { name: "Switch this link off" }).click();
  await expect(lead.getByRole("button", { name: "Switch this link on" })).toBeVisible();
  // Said before anybody types a name.
  const stranger = await open(dark(shared));
  await expect(stranger.getByText("This link is switched off")).toBeVisible();
  await expect(stranger.locator("#join")).toBeHidden();
  await stranger.context().close();

  await remove();
  await expect.poll(() => status(second)).toBe("removed");
  // The page may stay open for long: it leaves the computer to other things.
  await expect.poll(() => drawn(second)).toBeLessThan(5);
  const third = await open(dark(link));
  await enter(third);
  await expect(third.getByText("You were removed")).toBeVisible();
  await expect(players).toHaveCount(0);
  await third.context().close();

  // Removed after joining by the shared link: the own link does not help in the same browser.
  await invitations();
  await lead.getByRole("button", { name: "Switch this link on" }).click();
  const ben = await open(dark(shared));
  await ben.locator("#join input[name=name]").fill("Ben");
  await enter(ben);
  await expect.poll(() => status(ben)).toBe("playing");
  await remove();
  await expect.poll(() => status(ben)).toBe("removed");
  // The same browser, with the old tab closed: two games drawn at once are slow to load on CI.
  const bens = ben.context();
  await ben.close();
  const again = await bens.newPage();
  const own = personalLink(site, code, seatToken(adminKey, code, "ben@example.com"), "Ben");
  await again.goto(dark(own));
  await enter(again);
  await expect.poll(() => status(again)).toBe("removed");
  await expect(players).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a wrong key for creating sessions is corrected, and the invitations go out with the new one", async ({
  browser,
}) => {
  const lead = await browser.newPage();
  // As the page is where creating a session takes the key.
  await lead.route("**/src/config.ts*", async (route) => {
    const answer = await route.fetch();
    const text = await answer.text();
    const hosted = text.replace(/isHosted = \(\) => /, "$&true || ");
    expect(hosted).not.toBe(text);
    await route.fulfill({ response: answer, body: hosted });
  });
  const keys: (string | undefined)[] = [];
  await lead.route("**/invitations", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();
    const key = request.headers()["x-create-key"];
    keys.push(key);
    const headers = { "Access-Control-Allow-Origin": "*" };
    await (key === "right"
      ? route.fulfill({ headers, json: { results: ["sent"] } })
      : route.fulfill({ status: 403, headers, json: {} }));
  });
  await lead.goto("http://localhost:5174");
  await lead.locator("input[name=email]").fill("lead@example.test");
  await lead.locator("#sign-in button").click();
  const key = lead.getByLabel("Key for creating sessions");
  await key.fill("wrong");
  await lead.getByRole("button", { name: "Create session" }).click();
  const invite = async (): Promise<void> => {
    await lead.getByRole("navigation").getByRole("button", { name: "Setup", exact: true }).click();
    await lead.getByRole("button", { name: "Link and invitations" }).click();
    await lead.getByLabel("Your name, as the mail gives it").fill("Kim");
    await lead.getByLabel(/^Players, one a line/).fill("Ada, ada@example.test");
    await lead.getByRole("button", { name: "Send invitations" }).click();
  };
  await invite();
  await expect(lead.locator("#invitations")).toContainText("Leave the controls to change it");

  await lead.getByRole("button", { name: "Back" }).click();
  await lead.getByRole("button", { name: "Leave" }).click();
  await key.fill("right");
  await lead.getByRole("button", { name: "Open the session" }).click();
  await invite();
  await expect(lead.locator("#invitations")).toContainText("Ada, ada@example.test: sent");
  expect(keys).toEqual(["wrong", "right"]);
  await lead.close();
});
