/// <reference types="node" />
/** A personal link: one seat, whichever browser opens it, and the only way in once the lead says so. */
import { expect, test, type Page } from "@playwright/test";
import { personalLink } from "../packages/protocol/src/index";
import { seatToken } from "../services/game/src/seats";

type Seen = Window & { couchNet?: { status: string } };

const status = (page: Page): Promise<string | undefined> =>
  page.evaluate(() => (window as Seen).couchNet?.status);

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("an invited person has one seat, and the shared link can be switched off", async ({
  browser,
}) => {
  const errors: string[] = [];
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

  const first = await open(link);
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

  const second = await open(link);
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
  const stranger = await open(shared);
  await expect(stranger.getByText("This link is switched off")).toBeVisible();
  await expect(stranger.locator("#join")).toBeHidden();
  await stranger.context().close();

  await remove();
  await expect.poll(() => status(second)).toBe("removed");
  const third = await open(link);
  await enter(third);
  await expect(third.getByText("You were removed")).toBeVisible();
  await expect(players).toHaveCount(0);
  await third.context().close();

  // Removed after joining by the shared link: the own link does not help in the same browser.
  await invitations();
  await lead.getByRole("button", { name: "Switch this link on" }).click();
  const ben = await open(shared);
  await ben.locator("#join input[name=name]").fill("Ben");
  await enter(ben);
  await expect.poll(() => status(ben)).toBe("playing");
  await remove();
  await expect.poll(() => status(ben)).toBe("removed");
  // The same browser, with the old tab closed: two games drawn at once are slow to load on CI.
  const bens = ben.context();
  await ben.close();
  const again = await bens.newPage();
  await again.goto(personalLink(site, code, seatToken(adminKey, code, "ben@example.com"), "Ben"));
  await enter(again);
  await expect.poll(() => status(again)).toBe("removed");
  await expect(players).toHaveCount(0);
  expect(errors).toEqual([]);
});
