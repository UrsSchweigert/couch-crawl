/// <reference types="node" />
/** Two players write to each other; typing does not steer, and the team lead mutes one. */
import { expect, test, type Page } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";

/** The part of the game's netcode this test reads. */
interface Net {
  status: string;
  view(): { x: number; y: number } | undefined;
  sendInput(input: { stickX: number; stickY: number; buttons: number }): void;
}
type Seen = Window & { couchNet?: Net; steered?: number };

/** Counts from now on the inputs that move or do anything. */
const watchInputs = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const seen = window as Seen;
    const net = seen.couchNet!;
    const send = net.sendInput.bind(net);
    seen.steered = 0;
    net.sendInput = (input) => {
      if (input.stickX || input.stickY || input.buttons) seen.steered!++;
      send(input);
    };
  });
/** How many there were, then counts from 0 again. */
const steered = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const seen = window as Seen;
    const count = seen.steered!;
    seen.steered = 0;
    return count;
  });

async function join(page: Page, url: string, name: string): Promise<void> {
  await page.goto(url);
  await page.locator("#join input[name=name]").fill(name);
  await page.locator("#join input[name=name]").press("Enter");
  await expect
    .poll(() => page.evaluate(() => (window as Seen).couchNet?.view() !== undefined))
    .toBe(true);
}

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

for (const [size, viewport] of [
  ["a column", { width: 1440, height: 900 }],
  ["a small window", { width: 667, height: 375 }],
] as const) {
  test(`chat in ${size}`, async ({ browser }) => {
    const errors: string[] = [];
    const open = async (): Promise<Page> => {
      const page = await (await browser.newContext({ viewport })).newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      return page;
    };
    const [ada, bo] = [await open(), await open()];
    await join(ada, `${GAME}/?online&lights=off`, "Ada");
    await join(bo, `${ada.url()}&lights=off`, "Bo");
    const small = viewport.width < 1000;
    const field = ada.locator("#chat input");
    const lines = (page: Page) => page.locator("#chat .log p");

    // Every key of the game, with W and the mouse button held as the typing begins.
    await watchInputs(ada);
    await ada.mouse.move(viewport.width / 2 + 60, viewport.height / 2);
    await ada.mouse.down();
    await ada.keyboard.down("w");
    await expect.poll(() => steered(ada)).toBeGreaterThan(0);
    await ada.keyboard.press("Enter");
    await expect(field).toBeFocused();
    await steered(ada);
    const muted = await ada.evaluate(() => localStorage.getItem("cc.muted"));
    const text = "wasd qe 123 hmltf <b>x</b>";
    await ada.keyboard.type(text, { delay: 30 });
    await ada.mouse.move(viewport.width / 2 - 60, viewport.height / 2 + 20);
    await ada.waitForTimeout(300);
    expect(await steered(ada)).toBe(0);
    await expect(ada.locator("#help")).toBeHidden();
    expect(await ada.evaluate(() => localStorage.getItem("cc.muted"))).toBe(muted);
    await ada.keyboard.press("Enter");
    await ada.keyboard.up("w");
    await ada.mouse.up();
    await expect(field).not.toBeFocused();
    await expect(lines(ada)).toHaveText([`Ada ${text}`]);
    await expect(ada.locator("#chat b b")).toHaveCount(0);

    if (small) {
      await expect(bo.locator("#chat")).toBeHidden();
      await expect(bo.locator("#chat-open")).toHaveText("Chat (1 new)");
      await bo.locator("#chat-open").click();
      const [chat, skills] = [
        (await bo.locator("#chat").boundingBox())!,
        (await bo.locator("#bar").boundingBox())!,
      ];
      expect(chat.y + chat.height).toBeLessThanOrEqual(skills.y);
    }
    await expect(lines(bo)).toHaveText([`Ada ${text}`]);

    // The keys are the game's again.
    await steered(ada);
    await ada.keyboard.press("Escape");
    await expect(ada.locator("#chat")).toBeVisible({ visible: !small });
    await ada.keyboard.down("d");
    await expect.poll(() => steered(ada)).toBeGreaterThan(0);
    await ada.keyboard.up("d");

    // Ada made the session, so she has the controls of the team lead.
    await ada.locator("#host summary").click();
    await ada
      .locator("#host li", { has: ada.locator(".name", { hasText: "Bo" }) })
      .getByRole("button", { name: "Mute", exact: true })
      .click();
    await expect(bo.locator("#chat .note")).toContainText("muted");
    await expect(bo.locator("#chat input")).not.toBeEditable();
    // Enter leads out of the field all the same, so nobody is stuck in it.
    await bo.locator("#chat input").focus();
    await bo.keyboard.press("Enter");
    await expect(bo.locator("#chat input")).not.toBeFocused();
    await ada.locator("#host").getByRole("button", { name: "Unmute" }).click();
    await expect(bo.locator("#chat input")).toBeEditable();
    // Too many at once: the last one comes back into the field.
    // In one go, since a slow machine would take long enough to be let through.
    await bo.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>("#chat input")!;
      for (let i = 0; i < 6; i++) {
        input.value = `line ${i}`;
        input.form!.requestSubmit();
      }
    });
    await expect(bo.locator("#chat .note")).toContainText("Not sent");
    await expect(bo.locator("#chat input")).toHaveValue("line 5");
    await expect(lines(ada)).toHaveCount(6);
    if (process.env.SHOTS)
      for (const [name, page] of Object.entries({ ada, bo }))
        await page.screenshot({ path: `${process.env.SHOTS}/${name}-${viewport.width}.png` });
    expect(errors).toEqual([]);
  });
}
