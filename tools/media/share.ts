/**
 * Makes the picture that chat programs show with a link to the site (apps/site/img/share.jpg):
 *
 *   npm run dev -w @couch-crawl/game     in another terminal
 *   npx tsx tools/media/share.ts [folder]
 *
 * A moment of a fight in the running game, played by bots, with the wordmark; 1200 by 630. A JPEG,
 * because some chat programs show no WebP. The heroes have the made-up names of the films and their
 * class beside them, larger than the game writes them, or a chat's small picture would not show
 * them; both are the same in German. With a folder, every shot below is put there as share-1.jpg and so on, to choose from;
 * without one, the chosen shot goes to the website. When the simulation changes, so do the runs:
 * look for new moments then. CHROMIUM names another browser.
 */
import { join } from "node:path";
import type { Browser } from "@playwright/test";
import { CLOCK, FACES, FPS, PLAYERS, PREPARE, SITE, STYLE, data, launch } from "./film";

const GAME = process.env.GAME ?? "http://localhost:5173/";

interface Shot {
  /** The run, its tick, and the part of the 1760 by 990 window that is shown. */
  run: string;
  tick: number;
  at: [x: number, y: number, width: number];
  /** So that it can be read as a small picture. */
  light: number;
  /** By slot: how far the name is from its place over the head, in the finished picture. */
  names: Record<number, [x: number, y: number]>;
}
const CLASSES = ["Warrior", "Cleric", "Ranger"];
const SHOTS: Shot[] = [
  // The Hoarfrost Hog throws ice at all six.
  {
    run: "&seed=7&floor=9",
    tick: 36920,
    at: [400, 125, 1000],
    light: 1.05,
    names: { 0: [-45, 265], 1: [35, 0], 2: [0, 0], 3: [20, 0], 4: [0, 0], 5: [100, 45] },
  },
  // A Warrior's sweep into a crowd in the Crypt. She is behind the door and has no name.
  {
    run: "&seed=7&floor=1",
    tick: 24698,
    at: [300, 130, 950],
    light: 1.4,
    names: { 1: [-85, 17], 3: [5, 35], 4: [-20, 40], 5: [25, 6] },
  },
  // Old Clapper, and his bell over the party.
  {
    run: "&seed=11&floor=3",
    tick: 24548,
    at: [330, 60, 1130],
    light: 1.35,
    names: { 0: [-8, 250], 1: [0, 0], 2: [8, 249], 3: [20, 37], 4: [0, 0], 5: [101, 75] },
  },
];
/** After another choice, change what the pages say about the picture, too (`og:image:alt`). */
const CHOSEN = 0;
/** Before the moment: the effects and the camera are where they would be. */
const RUN_UP = 80;

async function take(browser: Browser, shot: Shot, path: string): Promise<void> {
  const { run, tick, at, light, names } = shot;
  const page = await browser.newPage({
    viewport: { width: 1760, height: 990 },
    deviceScaleFactor: 2,
  });
  await page.addInitScript(CLOCK);
  await page.goto(`${GAME}?watch&safe&day=2027-03-10${run}`);
  await page.waitForFunction("window.couchScene && window.couchWatch", null, { timeout: 120_000 });
  await page.evaluate("window.couchWatch.paused = true");
  await page.waitForTimeout(3000);
  await page.addStyleTag({
    content: `${STYLE} body * { visibility: hidden !important; } canvas { visibility: visible !important; }`,
  });
  await page.evaluate(PREPARE);
  await page.evaluate(`(() => {
    const scene = window.couchScene;
    while (scene.world.tick < ${tick - RUN_UP}) window.couchWatch.step(scene.world);
  })()`);
  const step = async (): Promise<void> => {
    await page.evaluate(`window.__step(${1000 / FPS})`);
    // Names, numbers and health bars.
    await page.evaluate(
      `for (const o of window.couchScene.children.list)
        if (o.type === "Text" || window.couchScene.aims.includes(o)) o.setAlpha(0)`,
    );
  };
  await step();
  await page.waitForTimeout(6000); // the pictures of the floor arrive in real time
  while (Number(await page.evaluate("window.couchScene.world.tick")) < tick) await step();
  const [x, y, width] = at;
  const scene = await page.screenshot({
    clip: { x, y, width, height: (width * 630) / 1200 },
  });
  // Where the game would write the names, in the window.
  const heads = (await page.evaluate(`(() => {
    const { names, world, cameras, game } = window.couchScene;
    const { x, y, width, height } = cameras.main.worldView;
    const canvas = game.canvas.getBoundingClientRect();
    return world.heroes.flatMap((hero, slot) => hero ? [{
      slot,
      heroClass: hero.heroClass,
      x: canvas.x + ((names[slot].x - x) / width) * canvas.width,
      y: canvas.y + ((names[slot].y - y) / height) * canvas.height,
    }] : []);
  })()`)) as { slot: number; heroClass: number; x: number; y: number }[];
  await page.close();
  const scale = 1200 / width;
  const tags = heads.flatMap(({ slot, heroClass, ...head }) => {
    const by = names[slot];
    if (!by) return [];
    const left = (head.x - x) * scale + by[0];
    const top = (head.y - y) * scale + by[1];
    return `<p style="left:${left}px;top:${top}px">${PLAYERS[slot]}<small>${CLASSES[heroClass]}</small></p>`;
  });

  const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await card.setContent(`<style>
    ${FACES}
    p { position: fixed; margin: 0; transform: translate(-50%, -100%); text-align: center; color: #fff;
      font: 700 40px/0.95 A; -webkit-text-stroke: 8px #000; paint-order: stroke fill; }
    small { display: block; font-size: 32px; color: #f0c766; }
    body { margin: 0; background: #0b090d; }
    .scene { width: 1200px; height: 630px; display: block; filter: brightness(${light}); }
    .shade { position: fixed; inset: 0; background: radial-gradient(ellipse 620px 260px at 0 0, #0b090de0, #0b090d00); }
    .name { position: fixed; left: 36px; top: 34px; width: 400px; }
  </style>
  <img class="scene" src="data:image/png;base64,${scene.toString("base64")}" />
  <div class="shade"></div>
  ${tags.join("")}
  <img class="name" src="${data(join(SITE, "img/wordmark.svg"), "image/svg+xml")}" />`);
  await card.evaluate("document.fonts.ready");
  await card.evaluate("Promise.all([...document.images].map((image) => image.decode()))");
  const covered = await card.evaluate(`(() => {
    const boxes = [...document.querySelectorAll("p, .name")].map((e) => e.getBoundingClientRect());
    return boxes.some((a, i) => a.left < 0 || a.right > 1200 || a.top < 0 || a.bottom > 630 ||
      boxes.some((b, k) => k > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
  })()`);
  if (covered) console.log("names lie over one another, the logo or the edge: move them");
  await card.screenshot({ path, type: "jpeg", quality: 82 });
  await card.close();
  console.log(path);
}

const folder = process.argv[2];
const browser = await launch();
if (folder)
  for (const [i, shot] of SHOTS.entries())
    await take(browser, shot, join(folder, `share-${i + 1}.jpg`));
else await take(browser, SHOTS[CHOSEN]!, join(SITE, "img/share.jpg"));
await browser.close();
