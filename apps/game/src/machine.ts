/** What the browser tells about the computer, for the page that measures. It stays on the page. */
import type Phaser from "phaser";
import { ATLAS } from "./art";
import { browserName, type Machine } from "./frames";

/** Only Chrome and its like have it. */
type WithBattery = Navigator & { getBattery?: () => Promise<{ charging: boolean }> };

async function power(): Promise<string> {
  try {
    const battery = await (navigator as WithBattery).getBattery?.();
    if (battery) return battery.charging ? "plugged in" : "on battery";
  } catch {
    // The company may have forbidden it.
  }
  return "not told by this browser";
}

function chip({ renderer }: Phaser.Game): string {
  if (!("gl" in renderer)) return "none (no WebGL)";
  const gl = renderer.gl as WebGLRenderingContext;
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  return String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** Read once the game has been loaded, before floors add to it. */
export function downloadedMB(): number {
  const files = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  return files.reduce((sum, { transferSize }) => sum + transferSize, 0) / 1e6;
}

export async function machine(
  scene: Phaser.Scene,
  loadSeconds: number,
  downloaded: number,
): Promise<Machine> {
  const { game, scale, textures } = scene;
  return {
    loadSeconds,
    downloadedMB: downloaded,
    chip: chip(game),
    compressed: !!textures.get(ATLAS).source[0]?.compressionAlgorithm,
    window: `${window.innerWidth} x ${window.innerHeight}`,
    drawn: `${scale.width} x ${scale.height}`,
    browser: browserName(navigator.userAgent),
    power: await power(),
  };
}

const PICTURES = 90;
/** Ms between two pictures while nothing is drawn: the middle one of many. */
export function emptyPace(): Promise<number> {
  const times: number[] = [];
  return new Promise((done) => {
    const next = (time: number): void => {
      times.push(time);
      if (times.length <= PICTURES) requestAnimationFrame(next);
      else {
        const gaps = times.slice(1).map((at, i) => at - times[i]!);
        done(gaps.sort((a, b) => a - b)[PICTURES / 2]!);
      }
    };
    requestAnimationFrame(next);
  });
}
