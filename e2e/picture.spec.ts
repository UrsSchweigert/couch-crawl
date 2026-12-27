/// <reference types="node" />
/** The picture stays when the graphics chip lets the page down (`apps/game/src/oneBatch.ts`). */
import { expect, test, type Page } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";

interface Inside {
  couchScene?: {
    world: { tick: number };
    lights: { active: boolean };
    oneBatch: { lit?: object };
    game: {
      renderer: { gl: WebGLRenderingContext; contextLost: boolean };
      events: { once(name: string, then: () => void): void };
    };
  };
}

async function measured(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // The first part of it is floor 1 with the lights on, and needs nobody to play.
  await page.goto(`${GAME}/?measure`);
  await page.waitForFunction(() => {
    const scene = (window as Inside).couchScene;
    return scene?.lights.active && scene.world.tick > 20;
  });
  return errors;
}

/** Of a frame just drawn: the errors of WebGL, and how much of it is not black, from 0 to 1. */
const nextFrame = (page: Page): Promise<{ error: number; seen: number }> =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const { game } = (window as Inside).couchScene!;
        const { gl } = game.renderer;
        // What there was before is not of this frame.
        while (gl.getError());
        game.events.once("postrender", () => {
          const [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
          const pixels = new Uint8Array(width * height * 4);
          const error = gl.getError();
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          let seen = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i]! + pixels[i + 1]! + pixels[i + 2]! > 60) seen++;
          }
          done({ error, seen: seen / (width * height) });
        });
      }),
  );

const goesOn = async (page: Page): Promise<void> => {
  const tick = () => page.evaluate(() => (window as Inside).couchScene!.world.tick);
  const before = await tick();
  await expect.poll(tick).not.toBe(before);
};

test("the picture comes back when the graphics chip was taken away", async ({ page }) => {
  const errors = await measured(page);
  expect(await page.evaluate(() => !!(window as Inside).couchScene!.oneBatch.lit)).toBe(true);
  const before = await nextFrame(page);
  expect(before.error).toBe(0);
  expect(before.seen).toBeGreaterThan(0.2);

  await page.evaluate(async () => {
    const { renderer } = (window as Inside).couchScene!.game;
    const chip = renderer.gl.getExtension("WEBGL_lose_context")!;
    chip.loseContext();
    while (!renderer.contextLost) await new Promise((then) => setTimeout(then, 20));
    chip.restoreContext();
    while (renderer.contextLost) await new Promise((then) => setTimeout(then, 20));
  });
  await goesOn(page);
  const after = await nextFrame(page);
  expect(after.error).toBe(0);
  expect(after.seen).toBeGreaterThan(before.seen / 2);
  expect(errors).toEqual([]);
});

test("a chip that refuses our shader draws the old way", async ({ page }) => {
  await page.addInitScript(() => {
    const kind = WebGLRenderingContext.prototype;
    const plain = kind.shaderSource;
    kind.shaderSource = function (shader, text) {
      plain.call(this, shader, text.includes("uPictures") ? `${text} no shader` : text);
    };
  });
  const errors = await measured(page);
  expect(await page.evaluate(() => !!(window as Inside).couchScene!.oneBatch.lit)).toBe(false);
  await goesOn(page);
  const { error, seen } = await nextFrame(page);
  expect(error).toBe(0);
  expect(seen).toBeGreaterThan(0.2);
  expect(errors).toEqual([]);
});
