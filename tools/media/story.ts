/**
 * Takes the pictures of the website's story page (apps/site/story.html) in the running game:
 *
 *   npm run dev                          in another terminal
 *   npx tsx tools/media/story.ts <folder> [picture ...]
 *
 * Every picture is a real floor with the game's own light and things. The bots stand still, and are
 * put where players would stand. Names and lines are left out. The pictures are cut and made into WebP by
 * hand afterwards (apps/site/README.md). GAME names another address, CHROMIUM another browser.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import type { Enemy, QuestSpot, World } from "@couch-crawl/sim";

const ROOT = join(import.meta.dirname, "../..");
const GAME = process.env.GAME ?? "http://localhost:5173/";
const SIM = `/@fs${ROOT}/packages/sim/src/index.ts`;

/** A hero: slot (0 and 1 Warriors, 2 and 3 Clerics, 4 and 5 Rangers), and where, from the middle. */
type Stand = [slot: number, x: number, y: number];
interface Shot {
  floor: number;
  seed?: number;
  /** As in the address of the game. */
  quests?: string;
  /** What the picture is about: a thing of a quest (its name, step and part), or the boss. */
  about: [quest: number, node: number, part?: number] | "boss" | "yard" | "shrine";
  /** The middle of the picture, from there. */
  look?: [x: number, y: number];
  heroes: Stand[];
  /** Steps that are done already, by quest. */
  done?: Record<number, number>;
  /** How far the work is, 0 to 1. */
  work?: number;
  /** Which of the shrines. */
  shrine?: number;
}

const SHOTS: Record<string, Shot> = {
  yard: {
    floor: 0,
    about: "yard",
    look: [-190, -170],
    heroes: [
      [0, -40, -190],
      [1, 20, -200],
      [2, -60, -140],
      [3, 40, -150],
      [4, 0, -120],
      [5, -100, -170],
    ],
  },
  clapper: {
    floor: 3,
    about: "boss",
    heroes: [
      [0, 14, 95],
      [2, 77, 68],
      [4, -45, 67],
      [5, 96, 0],
    ],
  },
  morel: {
    floor: 6,
    about: "boss",
    heroes: [
      [0, 14, 95],
      [2, 77, 68],
      [4, -45, 67],
      [5, 96, 0],
    ],
  },
  hog: {
    floor: 9,
    about: "boss",
    heroes: [
      [0, 14, 105],
      [2, 87, 78],
      [4, -45, 77],
      [5, 106, 0],
    ],
  },
  king: {
    floor: 10,
    about: "boss",
    heroes: [
      [0, 14, 105],
      [2, 87, 78],
      [4, -45, 77],
      [5, 106, 0],
      [1, 50, 100],
      [3, -20, 110],
    ],
  },
  cage: {
    floor: 2,
    quests: "fifty,doors",
    about: [0, 3],
    work: 0.6,
    heroes: [
      [0, 6, 46],
      [2, -40, 20],
      [5, 44, -4],
      [1, 116, 40],
    ],
  },
  door: {
    floor: 5,
    quests: "fifty,doors",
    about: [1, 1],
    work: 0.6,
    heroes: [
      [0, 0, 40],
      [2, 30, 90],
      [4, 120, 40],
      [3, 0, 100],
    ],
  },
  sock: {
    floor: 3,
    seed: 7,
    quests: "staff",
    about: [2, 2],
    done: { 2: 3 },
    work: 0.6,
    heroes: [
      [2, 0, 40],
      [0, 100, 40],
    ],
  },
  onion: {
    floor: 5,
    quests: "staff",
    about: [3, 1],
    work: 0.6,
    heroes: [
      [0, -34, 8],
      [4, -4, 44],
      [1, 110, 38],
    ],
  },
  board: {
    floor: 7,
    quests: "staff",
    about: [4, 0],
    done: { 4: 1 },
    heroes: [
      [0, -44, 14],
      [4, 26, 46],
      [2, -34, 46],
    ],
  },
  card: {
    floor: 9,
    quests: "staff",
    about: [5, 3],
    done: { 4: 7, 5: 7 },
    work: 0.6,
    heroes: [
      [0, -34, 40],
      [1, 50, 34],
      [2, -6, 66],
      [3, 26, 62],
      [4, -56, 4],
      [5, 70, 0],
    ],
  },
  hare: { floor: 2, about: "shrine", shrine: 0, heroes: [[0, 20, 80]] },
  lantern: { floor: 2, about: "shrine", shrine: 1, heroes: [[0, 20, 80]] },
  knack: { floor: 2, about: "shrine", shrine: 2, heroes: [[0, 20, 80]] },
  tortoise: { floor: 2, about: "shrine", shrine: 3, heroes: [[0, 20, 80]] },
  ember: { floor: 2, about: "shrine", shrine: 4, heroes: [[0, 20, 80]] },
};

interface Thing {
  type: string;
  depth: number;
  setAlpha(alpha: number): Thing;
}
/** What of the running game (apps/game/src/main.ts, watch.ts) is touched. */
interface Game {
  couchScene: {
    world: World;
    gearNote: Thing;
    minimap: { draw: () => void };
    quests: { near: Thing; text: (size: number) => Thing };
    children: { list: Thing[] };
  };
  couchWatch: { look: () => { x: number; y: number } };
}

async function take(page: Page, name: string, shot: Shot, folder: string): Promise<void> {
  const { floor, seed = 11, quests = "" } = shot;
  await page.goto(`${GAME}?watch&safe&day=2027-03-10&seed=${seed}&floor=${floor}&quests=${quests}`);
  await page.waitForFunction("window.couchScene?.world?.heroes[0] && window.couchWatch", null, {
    timeout: 120_000,
  });
  await page.evaluate("window.couchWatch.paused = true");
  await page.waitForTimeout(3000);
  await page.addStyleTag({
    content: `body * { visibility: hidden !important; } canvas { visibility: visible !important; }`,
  });
  const said = await page.evaluate(
    async ({ shot, SIM }) => {
      const sim = await import(/* @vite-ignore */ SIM);
      const { couchScene: scene, couchWatch: watch } = window as never as Game;
      const { world } = scene;
      const { room } = world;
      world.packsSpawned = world.packsSpawned.map(() => true);
      world.campTicks = 0;
      world.enemies = world.enemies.filter((e: Enemy) => sim.isBoss(e.type));
      for (const hero of world.heroes) Object.assign(hero ?? {}, { offer: [], x: -999, y: -999 });
      const { placeBosses } = await import(/* @vite-ignore */ SIM.replace("index", "bosses"));
      placeBosses(world);
      const boss = world.enemies[0];
      const spots = sim.questSpots(room);
      let at = { x: room.spawn.x, y: room.spawn.y };
      if (Array.isArray(shot.about)) {
        const [quest, node, part = 0] = shot.about;
        const i = spots.findIndex((s: QuestSpot) => s.quest === quest && s.node === node);
        if (i < 0) return `no such spot: ${JSON.stringify(spots)}`;
        at = spots[i + part];
        world.cageKeys = 1;
        for (const [q, bits] of Object.entries(shot.done ?? {}))
          world.questDone[Number(q) as 0] = bits;
        const step = sim.QUESTS[quest].nodes[node];
        if (shot.work) world.questWork[i] = Math.round((step.work ?? 120) * shot.work);
      } else if (shot.about === "boss") {
        if (!boss) return "no boss";
        at = boss;
        boss.state = 0; // walks
        [boss.facingX, boss.facingY] = [0.5, 0.86];
      } else if (shot.about === "shrine") {
        world.shrineCount = 5;
        at = room.shrines![shot.shrine ?? 0]!;
      }
      for (const [slot, x, y] of shot.heroes) {
        const away = Math.hypot(x, y) || 1;
        Object.assign(world.heroes[slot]!, {
          x: at.x + x,
          y: at.y + y,
          aimX: -x / away,
          aimY: -y / away,
        });
      }
      const [dx, dy] = shot.look ?? [0, 0];
      const middle = { x: at.x + dx, y: at.y + dy };
      watch.look = () => middle;
      scene.gearNote.setAlpha(0);
      scene.minimap.draw = () => {};
      scene.quests.near.setAlpha(0);
      const { text } = scene.quests;
      scene.quests.text = (size: number) => text.call(scene.quests, size).setAlpha(0);
      for (const o of scene.children.list)
        if (o.type === "Text" || o.depth >= scene.gearNote.depth) o.setAlpha(0);
      return "";
    },
    { shot, SIM },
  );
  if (said) throw new Error(`${name}: ${said}`);
  await page.waitForTimeout(6000); // the pictures of the floor arrive in real time
  // Names and lines made in the meantime.
  await page.evaluate(
    "for (const o of window.couchScene.children.list) if (o.type === 'Text') o.setAlpha(0)",
  );
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(folder, `${name}.png`) });
  console.log(name);
}

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error("where to? npx tsx tools/media/story.ts <folder> [picture ...]");
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const context = await browser.newContext({
  viewport: { width: 1760, height: 990 },
  deviceScaleFactor: 2,
});
await context.addInitScript(
  `localStorage.setItem("cc.sharp", "1"); localStorage.setItem("cc.size", "fill");`,
);
for (const [name, shot] of Object.entries(SHOTS)) {
  if (only.length > 0 && !only.includes(name)) continue;
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log(name, e.message));
  try {
    await take(page, name, shot, folder);
  } catch (error) {
    console.log(String(error));
  }
  await page.close();
}
await browser.close();
