/**
 * Takes the picture of the page "Your screen" (docs/specs/onboarding.md) from the running game, with
 * made-up people, and compares where its parts are with `PLACES` in apps/game/src/briefingText.ts:
 *
 *   npx tsx tools/guides/screen.ts           takes the picture and compares
 *   npx tsx tools/guides/screen.ts --check   only compares, and leaves the picture alone
 *
 * Where a place is off it prints both and ends with an error.
 * It starts a game server and the web app itself, on ports of their own. CHROMIUM names a browser of
 * your own. There is no media server here, so the page is told that it is connected to one. The floor
 * is another one each time: look at the picture before it is committed.
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import {
  HeroClass,
  encodeMessage,
  webSocketTransport,
  type SocketLike,
} from "@couch-crawl/protocol";
import { EnemyType, addEnemy } from "@couch-crawl/sim";
import WebSocket from "ws";
import { PARTS, PICTURE, PLACES, type Part } from "../../apps/game/src/briefingText";
import { ClientNet } from "../../apps/game/src/netcode";
import { toWorld } from "../../apps/game/src/view";
import { startGameServer } from "../../services/game/src/server";

const ROOT = join(import.meta.dirname, "../..");
const OUT = join(ROOT, "apps/game/public/screen.webp");
const [SERVER, GAME] = [8877, 5283];
/** Hardly larger than what the frame around the game needs: so the buttons are large in the picture. */
const VIEW = { width: 1088, height: 604 };
/** Without the empty edge over the party: `PICTURE` and `PLACES` in briefingText.ts go by this. */
const CLIP = { x: 0, y: 36, width: PICTURE.width, height: PICTURE.height };
const QUALITY = 0.72;
/** The number of the pack where they fight. */
const PLACE = 2;
/** Where they stand in the picture, from the own hero in its middle. */
const FRIENDS = [
  { name: "Priya", heroClass: HeroClass.Cleric, x: -120, y: 45, health: 78 },
  { name: "Jonas", heroClass: HeroClass.Ranger, x: -215, y: 5, health: 74 },
  { name: "Sofia", heroClass: HeroClass.Battlemage, x: -60, y: 125, health: 88 },
  { name: "Marek", heroClass: HeroClass.Rogue, x: 75, y: 75, health: 62 },
] as const;
const FIENDS = [
  [EnemyType.Mudling, 105, -25],
  [EnemyType.Mudling, 150, 40],
  [EnemyType.Mudling, 50, -70],
  [EnemyType.Boulderback, 230, 0],
] as const;
/** How far a place may be off, in percent of the picture. */
const OFF = 1;
/** What the page explains, as it is called there; the map is in the game's own picture. */
const SELECTORS: Record<Exclude<Part, "map">, string> = {
  party: "#party li",
  chat: "#chat",
  mic: "#mic",
  here: "#signal-here",
  rescue: "#signal-help",
  help: "#help-hint",
};

const games = await startGameServer({ port: SERVER, devFloors: true, plan: "team" });
const vite = [join(ROOT, "node_modules/vite/bin/vite.js"), "--port", String(GAME), "--strictPort"];
const app = spawn(process.execPath, vite, {
  cwd: join(ROOT, "apps/game"),
  env: { ...process.env, VITE_SERVER_PORT: String(SERVER) },
});
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const sockets: WebSocket[] = [];
try {
  while (!(await fetch(`http://localhost:${GAME}/`).catch(() => undefined))) await wait(500);
  const made = await fetch(`http://127.0.0.1:${SERVER}/sessions?floor=1`, { method: "POST" });
  const { code, adminKey } = (await made.json()) as { code: string; adminKey: string };
  const session = games.sessions.get(code)!;
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 2 });
  page.setDefaultTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem("cc.guide", "done");
    localStorage.setItem("cc.welcome", "1");
    localStorage.setItem("cc.sharp", "1");
  });
  await page.goto(`http://localhost:${GAME}/?code=${code}`);
  await page.locator("#join input[name=name]").fill("Anna");
  await page.locator("#join input[name=name]").press("Enter");
  await page.waitForFunction("window.couchNet && window.couchNet.view() !== undefined");
  const friends = FRIENDS.map(({ name, heroClass }) => {
    const socket = new WebSocket(`ws://127.0.0.1:${SERVER}/s/${code}?role=client`);
    sockets.push(socket);
    const net = new ClientNet(webSocketTransport(socket as unknown as SocketLike, "client"), () =>
      performance.now(),
    );
    net.join(name, undefined, false, heroClass);
    return net;
  });
  const still = setInterval(
    () => friends.forEach((net) => net.sendInput({ stickX: 0, stickY: 0, buttons: 0 })),
    50,
  );
  await wait(4000);
  session.quests = 0;
  const lead = new WebSocket(`ws://127.0.0.1:${SERVER}/s/${code}?role=admin`);
  sockets.push(lead);
  await new Promise((open) => lead.once("open", open));
  lead.send(encodeMessage({ type: "auth", key: adminKey }));
  lead.send(encodeMessage({ type: "admin", command: "start" }));
  await wait(2000);
  const { world } = session;
  world.spawnPacks = false;
  const own = world.heroes[0]!;
  // A way through the floor, so that there is something on the map.
  for (const { x, y } of [...world.room.packs.slice(0, 7), world.room.packs[PLACE]!]) {
    const [fromX, fromY] = [own.x, own.y];
    for (let step = 1; step <= 12; step++) {
      own.x = fromX + ((x - fromX) * step) / 12;
      own.y = fromY + ((y - fromY) * step) / 12;
      await wait(120);
    }
  }
  world.enemies = [];
  const beside = (x: number, y: number): { x: number; y: number } => {
    const by = toWorld(x, y);
    return { x: own.x + by.x, y: own.y + by.y };
  };
  for (const [type, right, down] of FIENDS) {
    const { x, y } = beside(right, down);
    addEnemy(world, type, x, y);
  }
  // Nobody moves and nobody falls while the picture is taken.
  const hold = setInterval(() => {
    FRIENDS.forEach(({ x, y, health }, i) => {
      const hero = world.heroes[i + 1];
      if (hero) Object.assign(hero, beside(x, y), { health });
    });
    own.health = Math.max(own.health, 120);
  }, 15);
  friends[1]!.say("Two of them behind the pillar");
  await wait(1500);
  friends[0]!.say("I heal, stay close to me");
  friends[0]!.signal("here", true);
  await page.evaluate(() => {
    const { couchScene } = window as unknown as { couchScene: { voice: object } };
    Object.assign(couchScene.voice, { available: true, connected: true, speaking: new Set([1]) });
  });
  await wait(6000);
  await page.addStyleTag({ content: "#host, #story, #news { display: none !important }" });
  const png = await page.screenshot({ clip: CLIP });
  for (const part of PARTS) {
    // Left, top, right and lower edge, around all that it matches.
    const [left, top, right, bottom] = await page.evaluate(
      (selector) => {
        const boxes = [...document.querySelectorAll(selector ?? "canvas")].map((element) =>
          element.getBoundingClientRect(),
        );
        if (!selector) {
          type Scene = {
            minimap: { image: { x: number; y: number; width: number; height: number } };
            scale: { width: number };
            cameras: { main: { zoom: number } };
          };
          const { minimap, scale, cameras } = (window as unknown as { couchScene: Scene })
            .couchScene;
          const { x, y, width, height } = minimap.image;
          const canvas = boxes[0]!;
          const k = (canvas.width / scale.width) * cameras.main.zoom;
          boxes[0] = new DOMRect(canvas.x + x * k, canvas.y + y * k, width * k, height * k);
        }
        return [
          Math.min(...boxes.map((box) => box.left)),
          Math.min(...boxes.map((box) => box.top)),
          Math.max(...boxes.map((box) => box.right)),
          Math.max(...boxes.map((box) => box.bottom)),
        ] as const;
      },
      part === "map" ? undefined : SELECTORS[part],
    );
    const measured = [
      (left - CLIP.x) / CLIP.width,
      (top - CLIP.y) / CLIP.height,
      (right - left) / CLIP.width,
      (bottom - top) / CLIP.height,
    ].map((share) => Math.round(share * 1000) / 10);
    const fits = measured.every((share, i) => Math.abs(share - PLACES[part][i]!) <= OFF);
    console.log(
      part,
      measured,
      fits ? "as in PLACES" : `but PLACES has ${PLACES[part].join(", ")}`,
    );
    if (!fits) process.exitCode = 1;
  }
  clearInterval(still);
  clearInterval(hold);
  if (!process.argv.includes("--check")) {
    const webp = await page.evaluate(
      async ([url, width, quality]) => {
        const picture = new Image();
        picture.src = url;
        await picture.decode();
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = Math.round((picture.height * width) / picture.width);
        const pen = canvas.getContext("2d")!;
        pen.imageSmoothingQuality = "high";
        pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL("image/webp", quality).split(",")[1]!;
      },
      [`data:image/png;base64,${png.toString("base64")}`, CLIP.width, QUALITY] as const,
    );
    writeFileSync(OUT, Buffer.from(webp, "base64"));
    console.log(OUT, Math.round((webp.length * 3) / 4 / 1024), "KB");
  }
} finally {
  for (const socket of sockets) socket.terminate();
  await browser.close();
  app.kill();
  await games.close();
}
