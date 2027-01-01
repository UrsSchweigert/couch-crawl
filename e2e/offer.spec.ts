/// <reference types="node" />
/**
 * After the King the players vote on all four bosses at once (docs/specs/foundry.md): what the pages
 * of the players and the lead show, up to both ends of it. SHOTS names a folder for the pictures.
 */
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { startGameServer } from "../services/game/src/server";

const CODE = "ALLHANDS";
const ADMIN_KEY = "admin-key";
type Seen = Window & { couchNet?: { status: string } };

test("the team is asked, goes down, falls, tries again and wins", async ({ browser }, info) => {
  const { server: port, game, admin } = info.config.metadata as Record<string, number>;
  const server = await startGameServer({
    port: port!,
    bookings: async () => ({
      ...{ plan: "team", start: new Date().toISOString(), startsIn: 0, pictures: "none" },
      ...{ endsIn: 3 * 3_600_000, adminKey: ADMIN_KEY },
    }),
  });
  const errors: string[] = [];
  const open = async (width: number, height: number): Promise<Page> => {
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  };
  const shot = async (page: Page, name: string): Promise<void> => {
    const file = `${name}.png`;
    await page.screenshot({
      path: process.env.SHOTS ? join(process.env.SHOTS, file) : info.outputPath(file),
    });
  };
  try {
    const players: Page[] = [];
    for (const name of ["Ada", "Bo", "Cleo"]) {
      const page = await open(1280, 720);
      await page.goto(`http://localhost:${game}/?code=${CODE}&lights=off`);
      await page.locator("#join input[name=name]").fill(name);
      await page.locator("#join input[name=name]").press("Enter");
      await expect
        .poll(() => page.evaluate(() => (window as Seen).couchNet?.status))
        .toBe("playing");
      players.push(page);
    }
    const [ada, bo, cleo] = players as [Page, Page, Page];
    const lead = await open(390, 844);
    await lead.addInitScript(
      ([code, adminKey]) => {
        localStorage.setItem("cc.lead.email", "lead@example.test");
        localStorage.setItem("cc.lead.session", JSON.stringify({ code, adminKey }));
      },
      [CODE, ADMIN_KEY] as const,
    );
    await lead.goto(`http://localhost:${admin}/`);
    await lead.getByRole("button", { name: "Start" }).first().click();
    const session = server.sessions.get(CODE)!;
    await expect.poll(() => session.phase).toBe("running");
    const { world } = session;
    /** Straight to the next floor that way, without its camp. */
    const downTo = async (level: number): Promise<void> => {
      Object.assign(session.world, { campTicks: 0, enemies: [], travel: 1, clearedTicks: 1 });
      await expect.poll(() => session.world.room.level).toBe(level);
    };
    for (let level = 1; level <= 10; level++) await downTo(level);
    const settle = async (): Promise<void> => {
      await expect
        .poll(() => {
          Object.assign(session.world, { campTicks: Math.min(session.world.campTicks, 1) });
          return session.world.campTicks + session.world.loadTicks;
        })
        .toBe(0);
    };
    await settle();
    // The King falls.
    Object.assign(world, { result: 1, bossesBeaten: 4, enemies: [] });

    const offer = ada.locator("#summary .offer");
    await expect(offer).toContainText("One more shift?");
    await expect(offer).toContainText("Your session still runs for 2 h 5");
    await expect(offer).toContainText("0 of 3, 2 needed");
    await expect(ada.locator("#summary h1")).toHaveText("You did it: the dungeon is yours");
    await shot(ada, "1-offer");
    await offer.getByRole("button", { name: "Go down" }).click();
    const own = offer.getByRole("button", { name: "Go down" });
    await expect(own).toHaveAttribute("aria-pressed", "true");
    const others = bo.locator("#summary .offer");
    await expect(others).toContainText("Ada wants to: 1 of 3, 2 needed");
    await cleo.locator("#summary .offer").getByRole("button", { name: "Not today" }).click();
    await expect(cleo.getByRole("button", { name: "Not today" })).toHaveAttribute(
      ...(["aria-pressed", "true"] as const),
    );
    // Nobody is told who has said no.
    await expect(others).not.toContainText("Cleo");
    await shot(ada, "2-vote-own-yes");
    await shot(bo, "2-vote-of-others");
    await expect(lead.getByText("1 of 3 wants to go down, 2 needed")).toBeVisible();
    await shot(lead, "3-lead-vote");
    await lead.getByRole("button", { name: "Pause" }).first().click();
    await expect(others).toContainText("the vote waits");
    await expect(others.getByRole("button", { name: "Go down" })).toBeDisabled();
    await expect(lead.getByText("The vote waits: 1 of 3")).toBeVisible();
    await shot(bo, "4-vote-paused");
    await shot(lead, "4-lead-vote-paused");
    await lead.getByRole("button", { name: "Resume" }).first().click();
    await others.getByRole("button", { name: "Go down" }).click();

    // Down there, and everybody falls.
    await expect(ada.locator("#summary")).toBeHidden();
    await expect.poll(() => session.world.room.level).toBe(11);
    await settle();
    await expect(ada.locator("#place b")).toContainText("The Old Foundry, floor 11");
    await expect(lead.getByText("Now two floors of the Old Foundry").first()).toBeVisible();
    await shot(ada, "5-foundry");
    await shot(lead, "5-lead-foundry");
    const wipe = (): void => {
      for (const hero of session.world.heroes) {
        if (hero) Object.assign(hero, { health: 0, secondWindUsed: true });
      }
    };
    wipe();
    const title = ada.locator("#summary h1");
    await expect(title).toHaveText("You fell in the Old Foundry. Your win stands.");
    await expect(ada.locator("#summary")).toContainText("restart from the Old Foundry");
    await shot(ada, "5-fell-in-the-foundry");
    await lead.getByRole("button", { name: "Restart from floor 11" }).click();
    await lead.getByRole("button", { name: /^Confirm: restart/ }).click();
    await expect.poll(() => session.phase).toBe("running");
    expect(session.world.room.level).toBe(11);
    await settle();
    await expect(ada.locator("#summary")).toBeHidden();
    for (const level of [12, 13]) await downTo(level);
    await settle();
    wipe();
    await expect(title).toHaveText("You fell in the Casting Hall. Your win stands.");
    await expect(ada.locator("#summary")).toContainText("restart from the Casting Hall");
    await expect(offer).toBeHidden();
    await shot(ada, "5-fell-below");
    const again = lead.getByRole("button", { name: "Restart from the Casting Hall" });
    await expect(again).toBeVisible();
    await expect(lead.getByText("The win over the King stands")).toBeVisible();
    await shot(lead, "5-lead-fell-below");
    await again.click();
    // It asks once more, as everything that costs something.
    await lead.getByRole("button", { name: /^Confirm: restart/ }).click();
    await expect.poll(() => session.phase).toBe("running");
    await expect.poll(() => session.world.room.level).toBe(13);
    await settle();
    await expect(ada.locator("#summary")).toBeHidden();
    await shot(lead, "6-lead-in-the-hall");
    // All four.
    Object.assign(session.world, { result: 1, bossesBeaten: 5, enemies: [] });
    await expect(title).toHaveText("All Hands: beaten");
    await shot(ada, "7-all-hands");
    await expect(lead.getByText("All four bosses are beaten")).toBeVisible();
    await shot(lead, "7-lead-all-hands");
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(browser.contexts().map((context) => context.close()));
    await server.close();
  }
});
