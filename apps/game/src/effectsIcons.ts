/**
 * The picture of each skill: leaded glass, drawn in code. Every piece of glass is a path with the
 * lead around it, so the pictures stay sharp at any size.
 */
import type { IconName } from "./hudState";

const LEAD = 'stroke="#0b090d" stroke-width="3" stroke-linejoin="round"';

export const glass = (path: string, color: string): string =>
  `<path d="${path}" fill="${color}" ${LEAD}/>`;
/** Without lead: what would drown in it. */
export const light = (path: string, color: string): string => `<path d="${path}" fill="${color}"/>`;
const disc = (radius: number, color: string): string =>
  `<circle cx="32" cy="32" r="${radius}" fill="${color}" ${LEAD}/>`;

/** A point at `turn` (0 to 1, clockwise from the top) on a circle around the middle. */
const at = (turn: number, radius: number): string => {
  const angle = (turn - 0.25) * Math.PI * 2;
  const on = (middle: number): string => (32 + middle * radius).toFixed(1);
  return `${on(Math.cos(angle))} ${on(Math.sin(angle))}`;
};

/** A ring of panes, their colours in turn. */
function ring(count: number, inner: number, outer: number, colors: readonly string[]): string {
  return Array.from({ length: count }, (_, i) => {
    const [from, to] = [i / count, (i + 1) / count];
    const path =
      `M${at(from, inner)}L${at(from, outer)}A${outer} ${outer} 0 0 1 ${at(to, outer)}` +
      `L${at(to, inner)}A${inner} ${inner} 0 0 0 ${at(from, inner)}Z`;
    return glass(path, colors[i % colors.length]!);
  }).join("");
}

/** Pointed rays, long and short in turn. */
function rays(count: number, inner: number, colors: readonly string[]): string {
  return Array.from({ length: count }, (_, i) => {
    const tip = i % 2 === 0 ? 31 : 25;
    const path = `M${at((i - 0.5) / count, inner)}L${at(i / count, tip)}L${at((i + 0.5) / count, inner)}Z`;
    return glass(path, colors[i % colors.length]!);
  }).join("");
}

const PICTURES: Record<IconName, string> = {
  // A sword inside a turning ring.
  sweep:
    glass("M32 4A28 28 0 0 1 60 32L50 32A18 18 0 0 0 32 14Z", "#e0a63a") +
    glass("M60 32A28 28 0 0 1 32 60L32 50A18 18 0 0 0 50 32Z", "#b9702a") +
    glass("M32 60A28 28 0 0 1 4 32L14 32A18 18 0 0 0 32 50Z", "#8a4420") +
    glass("M44 12L50 20L30 42L22 34Z", "#dfe6ea") +
    glass("M44 12L36 27L22 34Z", "#a9b7c2") +
    glass("M16 32L32 48L28 52L12 36Z", "#c79a4a") +
    glass("M19 43L23 47L13 57L8 52Z", "#7a4a2c"),
  // A shield.
  backOff:
    glass("M12 8L32 4L32 32L10 32Z", "#6d8fb0") +
    glass("M32 4L52 8L54 32L32 32Z", "#4b6c8f") +
    glass("M10 32L32 32L32 60C18 52 11 42 10 32Z", "#48678a") +
    glass("M54 32L32 32L32 60C46 52 53 42 54 32Z", "#334e6e") +
    glass("M32 14L42 30L32 46L22 30Z", "#e0a63a") +
    glass("M32 22L37 30L32 38L27 30Z", "#fbe3a0"),
  // A bell that rings.
  taunt:
    glass("M32 6C18 8 17 24 14 38L32 38Z", "#e2b050") +
    glass("M32 6C46 8 47 24 50 38L32 38Z", "#b57f2e") +
    glass("M14 38L50 38L56 48L8 48Z", "#d2963a") +
    glass("M26 48L38 48L36 57L28 57Z", "#7a4a2c") +
    glass("M8 10L14 16L10 26L3 22Z", "#f3dc9a") +
    glass("M56 10L50 16L54 26L61 22Z", "#f3dc9a"),
  // A round flask with a cork, green as the health it gives.
  potion:
    glass("M25 12L39 12L39 26L25 26Z", "#a9b7c2") +
    glass("M32 26C14 26 12 42 14 48L50 48C52 42 50 26 32 26Z", "#5b7f45") +
    glass("M14 48C17 57 24 60 32 60L32 48Z", "#8fb55a") +
    glass("M50 48C47 57 40 60 32 60L32 48Z", "#6f9a48") +
    glass("M24 4L40 4L38 12L26 12Z", "#8a5a34") +
    light("M23 36L29 32L27 43L21 43Z", "#d8ecb0"),
  // A boot mid hop, with the wind behind it.
  dodge:
    glass("M26 6L46 8L44 30L26 28Z", "#a86a3a") +
    glass("M26 28L44 30L58 40L56 50L24 48Z", "#7d4826") +
    glass("M24 48L56 50L56 57L24 56Z", "#d9c9a4") +
    glass("M4 14L20 12L20 20L8 22Z", "#9fc3cc") +
    glass("M8 28L20 27L20 36L4 37Z", "#6b97a6") +
    glass("M4 44L18 43L18 51L8 52Z", "#9fc3cc"),
  // A heart with a cross on it.
  mend:
    glass("M32 16C28 4 6 6 8 26L32 30Z", "#8fb55a") +
    glass("M32 16C36 4 58 6 56 26L32 30Z", "#6f9a48") +
    glass("M8 26C10 42 24 52 32 60L32 30Z", "#6f9a48") +
    glass("M56 26C54 42 40 52 32 60L32 30Z", "#4d7434") +
    glass("M28 18h8v9h9v8h-9v11h-8v-11h-9v-8h9Z", "#fbf0c8"),
  // A ring to stand in, with the cross of healing in it.
  circle:
    ring(8, 20, 29, ["#8fb55a", "#5b8540"]) +
    glass("M27 17h10v10h10v10h-10v10h-10v-10h-10v-10h10Z", "#fbf0c8"),
  // A burst of light.
  flash: rays(8, 17, ["#dcecf5", "#7fa9c9"]) + disc(9, "#fffbe6"),
  // Three arrows fanning out.
  volley:
    glass("M10 24L17 20L31 54L25 57Z", "#c08a48") +
    glass("M54 24L47 20L33 54L39 57Z", "#c08a48") +
    glass("M28 18h8v42h-8Z", "#e0b060") +
    glass("M6 6L23 17L15 21L10 29Z", "#a9b7c2") +
    glass("M58 6L41 17L49 21L54 29Z", "#a9b7c2") +
    glass("M32 2L42 21L32 17L22 21Z", "#e8edf0"),
  // A net in its hoop.
  snare:
    disc(27, "#b79a62") +
    light("M32 14L41 23L32 32L23 23ZM32 32L41 41L32 50L23 41Z", "#e0c890") +
    light("M23 23L32 32L23 41L14 32ZM41 23L50 32L41 41L32 32Z", "#8a6d3e") +
    `<path d="M10 28L36 54M14 14L50 50M28 10L54 36M54 28L28 54M50 14L14 50M36 10L10 36" stroke="#0b090d" stroke-width="3"/>` +
    [0.125, 0.375, 0.625, 0.875]
      .map((turn) => {
        const [x, y] = at(turn, 27).split(" ");
        return `<circle cx="${x}" cy="${y}" r="5" fill="#a9b7c2" ${LEAD}/>`;
      })
      .join(""),
  // A hood with nobody in it but two eyes.
  stealth:
    glass("M32 3C14 12 8 34 9 60L24 60L20 38C20 28 25 22 32 20Z", "#8a68b8") +
    glass("M32 3C50 12 56 34 55 60L40 60L44 38C44 28 39 22 32 20Z", "#5d4186") +
    glass("M32 20C25 22 20 28 20 38L24 60L40 60L44 38C44 28 39 22 32 20Z", "#17121f") +
    light("M23 36L30.5 39.5L25 42.5Z", "#f3dc9a") +
    light("M41 36L33.5 39.5L39 42.5Z", "#f3dc9a"),
};

const svg = (picture: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${picture}</svg>`;

export const iconSvg = (name: IconName): string => svg(PICTURES[name]);

/** Of glass pieces like the ones above, 64 by 64. */
export function pictureOf(glassPieces: string): HTMLImageElement {
  const image = document.createElement("img");
  // The name of the skill stands beside it.
  image.alt = "";
  image.src = `data:image/svg+xml,${encodeURIComponent(svg(glassPieces))}`;
  return image;
}

export const iconImage = (name: IconName): HTMLImageElement => pictureOf(PICTURES[name]);
