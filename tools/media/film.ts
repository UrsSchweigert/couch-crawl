/**
 * What the films have in common (montage.ts for the website, trailer.ts for posts): the browser, a
 * clock of our own for the running game, and what is taken out of its picture.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";

export const ROOT = join(import.meta.dirname, "../..");
export const SITE = join(ROOT, "apps/site");
export const FPS = 30;
/** Made up. */
export const PLAYERS = ["Anna", "Jonas", "Priya", "Marek", "Sofia", "Tom", "Lena"];

/** performance.now, Date.now, animation frames and CSS animations move only with `__step`. */
export const CLOCK = `(() => {
  const now = performance.now.bind(performance), date = Date.now.bind(Date);
  const frame = requestAnimationFrame.bind(window);
  let held = false, t = 0, from = 0, day = 0, id = 1;
  const queue = new Map();
  performance.now = () => (held ? t : now());
  Date.now = () => (held ? day + t - from : date());
  window.requestAnimationFrame = (f) => {
    const n = id++;
    queue.set(n, f);
    if (!held) frame((x) => { if (!held && queue.delete(n)) f(x); });
    return n;
  };
  window.cancelAnimationFrame = (n) => queue.delete(n);
  window.__hold = () => { t = from = now(); day = date(); held = true; };
  window.__step = (ms) => {
    t += ms;
    const due = [...queue.values()];
    queue.clear();
    for (const f of due) f(t);
    for (const a of document.getAnimations()) { a.pause(); a.currentTime = Number(a.currentTime ?? 0) + ms; }
  };
  localStorage.setItem("cc.sharp", "1");
  localStorage.setItem("cc.size", "fill");
})()`;

/** Only the game's picture; the end screen without the figures of a run that began on floor 10. */
export const STYLE = `#left, #right, #bar, #purse, #top, #place, #secrets, #story, #news, #hints, #watch, #hero,
  #bought { visibility: hidden !important; } #summary > p:not(.story) { display: none !important; }`;

export const PREPARE = `(() => {
  const scene = window.couchScene;
  window.couchWatch.nameOf = (slot) => ${JSON.stringify(PLAYERS)}[slot];
  window.couchWatch.paused = false;
  scene.chosen = true;
  scene.meter.tooSlow = () => false;
  scene.game.loop.smoothStep = false;
  scene.gearNote.setAlpha(0);
  scene.minimap.draw = () => {};
  for (const o of scene.children.list) if (o.depth >= scene.gearNote.depth && o.type !== "Text") o.setAlpha(0);
  window.__hold();
})()`;

export const data = (file: string, type: string): string =>
  `data:${type};base64,${readFileSync(file).toString("base64")}`;
const font = (name: string): string => data(join(SITE, "fonts", name), "font/woff2");
/** The fonts of the game and the website. */
export const FACES = `@font-face { font-family: G; src: url(${font("grenze-gotisch-latin-600.woff2")}); }
@font-face { font-family: A; font-weight: 700; src: url(${font("alegreya-sans-latin-700.woff2")}); }`;

export function ffmpeg(...args: string[]): void {
  execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
}

/** CHROMIUM names a browser of your own. */
export function launch(): Promise<Browser> {
  const executablePath = process.env.CHROMIUM;
  return chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--mute-audio",
    ],
  });
}
