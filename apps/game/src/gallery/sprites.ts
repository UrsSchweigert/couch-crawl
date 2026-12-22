/** Draws the atlas pictures on canvases, loading a page only when something on it comes near. */
import { el, whenNear } from "./dom";
import { bounds, frameAt, type Picture, type Rect } from "./listing";

const pages = new Map<string, Promise<HTMLImageElement>>();

function page(name: string): Promise<HTMLImageElement> {
  let image = pages.get(name);
  if (!image) {
    image = new Promise((loaded, failed) => {
      const picture = new Image();
      picture.onload = () => loaded(picture);
      picture.onerror = () => failed(new Error(`page ${name} not loaded`));
      picture.src = `assets/atlas/${name}.webp`;
    });
    pages.set(name, image);
  }
  return image;
}

export const view = { paused: false, speed: 1, color: "#f08a24" };

interface Stage {
  canvas: HTMLCanvasElement;
  draw: (time: number) => void;
  visible: boolean;
}
const stages: Stage[] = [];
const seen = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const stage = stages.find(({ canvas }) => canvas === target);
    if (stage) stage.visible = isIntersecting;
  }
});

const scratch = document.createElement("canvas");

/** The cloth layer in the player's colour, as the game tints it: multiplied. */
function dyed(image: HTMLImageElement, part: NonNullable<Picture["cloth"]>): HTMLCanvasElement {
  scratch.width = part.w;
  scratch.height = part.h;
  const context = scratch.getContext("2d")!;
  const paint = () =>
    context.drawImage(image, part.x, part.y, part.w, part.h, 0, 0, part.w, part.h);
  paint();
  context.globalCompositeOperation = "multiply";
  context.fillStyle = view.color;
  context.fillRect(0, 0, part.w, part.h);
  context.globalCompositeOperation = "destination-in";
  paint();
  return scratch;
}

/**
 * A canvas with one cell for each entry of `cells`; a cell steps through its pictures. All cells
 * share one size and ground point, so that nothing jumps. `box` makes several canvases alike.
 */
export function stage(
  cells: Picture[][],
  clip: string,
  moving: boolean,
  box: Rect = bounds(cells.flat()),
): HTMLCanvasElement {
  const gap = 8;
  const canvas = el("canvas", {
    width: cells.length * (box.w + gap),
    height: box.h,
  });
  // Frames are rendered at twice the size they have on screen.
  canvas.style.width = `${canvas.width / 2}px`;
  whenNear(canvas, () => {
    const names = [...new Set(cells.flat().map((picture) => picture.page))];
    Promise.all(names.map(async (name) => [name, await page(name)] as const))
      .then((loaded) => {
        const images = new Map(loaded);
        const context = canvas.getContext("2d")!;
        let drawn = "";
        const draw = (time: number) => {
          const indices = cells.map((frames) => (moving ? frameAt(clip, frames.length, time) : 0));
          const key = `${indices.join()} ${view.color}`;
          if (key === drawn) return;
          drawn = key;
          context.clearRect(0, 0, canvas.width, canvas.height);
          cells.forEach((frames, cell) => {
            const picture = frames[indices[cell]!]!;
            const image = images.get(picture.page)!;
            const left = cell * (box.w + gap) - box.x;
            const { frame, spriteSourceSize: at, cloth } = picture;
            context.drawImage(
              image,
              ...[frame.x, frame.y, frame.w, frame.h],
              ...([left + at.x, at.y - box.y, at.w, at.h] as const),
            );
            if (cloth) {
              context.drawImage(dyed(image, cloth), left + cloth.at.x, cloth.at.y - box.y);
            }
          });
        };
        draw(0);
        stages.push({ canvas, draw, visible: false });
        seen.observe(canvas);
      })
      .catch((error: unknown) => canvas.replaceWith(el("p", { textContent: String(error) })));
  });
  return canvas;
}

let time = 0;
let last: number | undefined;
function tick(now: number): void {
  if (!view.paused) time += (now - (last ?? now)) * view.speed;
  last = now;
  for (const { visible, draw } of stages) if (visible) draw(time);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
