/** The camp with a full barrow, in both languages: all of it is there to be seen and pressed. */
import { expect, test, type Page } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";
const NAMES = ["Anna", "Jonas", "Maximiliane", "Bo"];

/** As the simulation sends them: ware, target, price, piece, rarity. */
const SOUP = [0, -1, 110, -1, 0];
const WICK = [1, -1, 200, -1, 0];
const POLISH = [
  [2, 0, 30, 1, 1],
  [2, 1, 180, 2, 4],
];
const FEW = [SOUP, WICK, ...POLISH];
const MANY = [...FEW, [4, -1, 60, -1, 0], [5, -1, 40, -1, 0]];
const VOTES = [
  [0, 0, -1, 0b0011],
  [1, 2, -1, 0b0101],
  [2, 2, 1, 0b0100],
];
interface Barrow {
  offers: number[][];
  proposals: number[][];
  picked: number;
}
const BARROWS: Record<string, Barrow> = {
  "three wares": { offers: FEW, proposals: [], picked: -1 },
  "three wares with votes": { offers: FEW, proposals: VOTES, picked: -1 },
  "five wares": { offers: MANY, proposals: [], picked: -1 },
  "five wares, a boon picked": { offers: MANY, proposals: [], picked: 0 },
  "five wares with votes": { offers: MANY, proposals: [...VOTES, [4, 2, -1, 0b0101]], picked: -1 },
};
const SIZES = [
  [900, 520],
  [1366, 650],
  [1280, 720],
  [1440, 790],
  [1440, 860],
  [1920, 1080],
] as const;

/** Opens the camp of floor 2 with these wares; time stands still in it. */
const camp = (page: Page, barrow: Barrow): Promise<void> =>
  page.evaluate(
    ({ barrow, names }) => {
      const { couchScene } = window as never as {
        couchScene: {
          world: Record<string, unknown> & { heroes: Record<string, unknown>[] };
          shopView: () => unknown;
        };
      };
      const { world } = couchScene;
      const [hero] = world.heroes;
      // The longest boon texts. With gold there is something to buy, or the camp ends.
      Object.assign(hero!, { offer: [3, 5, 12], picked: barrow.picked, shopped: false });
      Object.assign(world, { enemies: [], spawnPacks: false, campTicks: 1e6, gold: 400 });
      const shop = { ...barrow, bought: [], shopped: 0, needed: 3 };
      couchScene.shopView = () => ({
        ...{ shop, gold: 400, own: 0, party: [0, 1, 2, 3] },
        nameOf: (slot: number) => names[slot],
      });
    },
    { barrow, names: NAMES },
  );

for (const locale of ["en-GB", "de-DE"]) {
  test(`the whole camp fits, down to its last button: ${locale}`, async ({ browser }) => {
    const context = await browser.newContext({ locale });
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("cc.guide", "done"));
    await page.goto(`${GAME}/?floor=2&lights=off`);
    await page.waitForFunction(() => {
      const { couchScene } = window as { couchScene?: { world?: { heroes: unknown[] } } };
      return couchScene?.world?.heroes[0] !== undefined;
    });
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      for (const [what, barrow] of Object.entries(BARROWS)) {
        await camp(page, barrow);
        const wares = new Set(barrow.offers.map(([ware]) => ware)).size;
        await expect(page.locator("#camp .wares > div:visible")).toHaveCount(wares);
        await expect(page.locator("#camp .ware.open:visible")).toHaveCount(barrow.proposals.length);
        const sizes = await page.evaluate(async () => {
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          const panel = document.querySelector("#camp")!;
          const box = panel.getBoundingClientRect();
          const top = box.top + panel.clientTop;
          const done = panel.querySelector(".done")!.getBoundingClientRect();
          return {
            hidden: panel.scrollHeight - panel.clientHeight,
            below: done.bottom - (top + panel.clientHeight),
            outside: Math.max(-box.top, box.bottom - innerHeight),
            bar: box.bottom - document.querySelector("#bar")!.getBoundingClientRect().top,
          };
        });
        if (process.env.SHOW) console.log(locale, width, height, what, JSON.stringify(sizes));
        const where = `${what} at ${width} by ${height}`;
        expect.soft(sizes.hidden, where).toBeLessThan(1);
        expect.soft(sizes.below, where).toBeLessThan(1);
        expect.soft(sizes.outside, where).toBeLessThan(1);
      }
    }
    await context.close();
  });
}
