/** The parts of the connection test that need neither our game server nor an account. */
import { browserName, drawsWithoutChip } from "../../../game/src/frames";
import { thisDevice } from "../../../game/src/device";
import { isPhone, isTablet } from "../../../game/src/phone";
import type { Here } from "./answers";

const FILE_MS = 20_000;
/** Of the large file: what came until then is enough to tell the speed. */
const SPEED_MS = 8000;
const BC7 = "EXT_texture_compression_bptc";

function graphics(): { chip: string; bc7: boolean } {
  // The kind of context the game draws with.
  const gl = document.createElement("canvas").getContext("webgl");
  if (!gl) return { chip: "", bc7: false };
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  const chip = String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const bc7 = !!gl.getExtension(BC7);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return { chip: chip || "unknown", bc7 };
}

/** The same list as in apps/game/public/able.js, which stops such a browser; a test compares them. */
export function isCurrent(page: Window & typeof globalThis): boolean {
  try {
    return (
      "noModule" in page.document.createElement("script") &&
      "WebSocket" in page &&
      "hasOwn" in page.Object &&
      "timeout" in page.AbortSignal &&
      page.CSS.supports("selector(:has(a))")
    );
  } catch {
    return false;
  }
}

function lacking(chip: string): string[] {
  const parts: [boolean, string][] = [
    [chip !== "", "graphics (WebGL)"],
    ["WebSocket" in window, "WebSockets"],
  ];
  return parts.filter(([there]) => !there).map(([, name]) => name);
}

const get = (url: string, ms: number): Promise<Response> =>
  fetch(url, { cache: "no-store", signal: AbortSignal.timeout(ms) });

/** The files that the game loads at its start, with their sizes, as its own page names them. */
export function startFiles(page: string): { compressed: boolean; sizes: Map<string, number> } {
  const meta = (name: string): string | undefined =>
    new RegExp(`<meta name="${name}"(?: content="([^"]*)")?`).exec(page)?.[1];
  const sizes = (meta("art-sizes") ?? "").split(" ").flatMap((entry) => {
    const [file = "", size] = entry.split(":");
    return Number(size) > 0 ? [[file, Number(size)] as const] : [];
  });
  return { compressed: /<meta name="compressed-art"/.test(page), sizes: new Map(sizes) };
}

/** Whether the bytes are what they should be: a compressed page of the game, or a WebP picture. */
export function isWhole(file: ArrayBuffer, compressed: boolean): boolean {
  if (file.byteLength < 12) return false;
  if (compressed) {
    const [width, height] = new Uint32Array(file, 0, 2);
    return !!width && !!height && file.byteLength === 8 + width * height;
  }
  const words = new TextDecoder("latin1").decode(new Uint8Array(file, 0, 12));
  return words.startsWith("RIFF") && words.endsWith("WEBP");
}

/** Bytes a second of the file, unpacked; counts only what comes after the first bytes. */
async function speed(url: string): Promise<number> {
  const reader = (await get(url, FILE_MS)).body!.getReader();
  const began = performance.now();
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    bytes += value?.byteLength ?? 0;
    const took = performance.now() - began;
    if (!done && took < SPEED_MS) continue;
    if (!done) void reader.cancel();
    return bytes / Math.max(took / 1000, 0.001);
  }
}

/** `game`: the address of the folder with the game's page. */
async function pictures(game: string, bc7: boolean): Promise<Pick<Here, "art" | "loadSeconds">> {
  let found: ReturnType<typeof startFiles>;
  try {
    const page = await get(new URL("index.html", game).href, FILE_MS);
    if (!page.ok) return { art: "blocked" };
    found = startFiles(await page.text());
  } catch {
    return { art: "blocked" };
  }
  const compressed = found.compressed && bc7;
  const wanted = compressed ? /\.bc7$/ : /\.webp$/;
  const files = [...found.sizes].filter(([file]) => wanted.test(file)).sort((a, b) => a[1] - b[1]);
  const [smallest, largest] = [files[0], files.at(-1)];
  // Something else in the place of the game's page, such as a proxy's own.
  if (!smallest || !largest) return { art: "broken" };
  const at = (file: string): string => new URL(`assets/${file}`, game).href;
  try {
    const answer = await get(at(smallest[0]), FILE_MS);
    if (!answer.ok) return { art: "blocked" };
    if (!isWhole(await answer.arrayBuffer(), compressed)) return { art: "broken" };
    const all = files.reduce((sum, [, size]) => sum + size, 0);
    const loadSeconds = all / (await speed(at(largest[0])));
    return { art: compressed ? "small" : "large", loadSeconds };
  } catch {
    return { art: "blocked" };
  }
}

/** Asks without signing in: that it refuses is the answer. */
async function answers(service: string): Promise<boolean> {
  try {
    return (await get(`${service}/check`, FILE_MS)).status === 401;
  } catch {
    return false;
  }
}

export async function lookHere(game: string, service: string): Promise<Here> {
  const device = thisDevice();
  const { chip, bc7 } = graphics();
  const old = !isCurrent(window);
  // An old browser cannot even ask as this page does: that would look like a blocked network.
  const [art, account] = old
    ? [{ art: "untried" } as const, undefined]
    : await Promise.all([pictures(game, bc7), answers(service)]);
  return {
    browser: browserName(device.userAgent),
    phone: isPhone(device),
    tablet: isTablet(device),
    old,
    missing: lacking(chip),
    webrtc: "RTCPeerConnection" in window,
    chip,
    noChip: drawsWithoutChip(chip),
    ...art,
    account,
  };
}
