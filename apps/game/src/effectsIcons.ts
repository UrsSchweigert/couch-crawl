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

/** A point at `turn` (0 to 1, clockwise from the top) on a circle around the middle, or lower down. */
const at = (turn: number, radius: number, down = 32): string => {
  const angle = (turn - 0.25) * Math.PI * 2;
  return `${(32 + Math.cos(angle) * radius).toFixed(1)} ${(down + Math.sin(angle) * radius).toFixed(1)}`;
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

/** An arrow that comes straight down, its feathers at the top. */
const falling = (x: number, y: number): string =>
  glass(`M${x - 3} ${y + 4}h6v24h-6Z`, "#e0b060") +
  glass(`M${x - 8} ${y + 26}h16l-8 16Z`, "#dfe6ea") +
  glass(`M${x - 3} ${y + 4}l-4 -3v10l4 3Z`, "#a9b7c2") +
  glass(`M${x + 3} ${y + 4}l4 -3v10l-4 3Z`, "#a9b7c2");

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
  // A breastplate with a gold belt.
  brace:
    glass("M32 14L20 6L6 14L12 30L10 46L32 48Z", "#a9b7c2") +
    glass("M32 14L44 6L58 14L52 30L54 46L32 48Z", "#7d8f9e") +
    glass("M10 46L32 48L54 46L52 56L32 60L12 56Z", "#d2963a") +
    glass("M32 20L42 30L32 42L22 30Z", "#e8edf0") +
    light("M20 11L26 15L15 21L12 15Z", "#dfe6ea"),
  // A banner with two signs that point up.
  inspire:
    glass("M8 4H14V60H8Z", "#8a5a34") +
    glass("M14 8H56L48 27L56 46H14Z", "#e0a63a") +
    glass("M31 13L45 27L39 30L31 22L23 30L17 27Z", "#fbf0c8") +
    glass("M31 27L45 41L39 44L31 36L23 44L17 41Z", "#fbf0c8"),
  // An arrow whose head burns.
  fireArrow:
    glass(
      "M35 3C40 9 43 8 47 3C49 9 61 12 61 27C61 41 50 47 40 45C28 43 23 34 27 26C29 22 31 21 32 17C35 13 36 9 35 3Z",
      "#d9572b",
    ) +
    glass(
      "M43 14C50 18 56 24 54 32C52 39 42 41 36 36C31 31 34 25 38 23C41 21 43 18 43 14Z",
      "#f6c04a",
    ) +
    glass("M11 48L34 25L39 30L16 53Z", "#a86a3a") +
    glass("M29 20L50 14L44 35L38 31L33 26Z", "#e8edf0") +
    glass("M11 48L16 53L11 62L8 56L2 53Z", "#a9b7c2"),
  // Two under one roof of light.
  guardian:
    glass("M4 40C4 16 18 4 32 4L32 14C22 15 14 24 14 40Z", "#e2b050") +
    glass("M60 40C60 16 46 4 32 4L32 14C42 15 50 24 50 40Z", "#b57f2e") +
    glass("M23 24A6 6 0 1 1 22.9 24ZM14 58C14 44 18 38 23 38C28 38 31 44 31 58Z", "#6d8fb0") +
    glass("M41 24A6 6 0 1 1 40.9 24ZM33 58C33 44 36 38 41 38C46 38 50 44 50 58Z", "#9fc3cc"),
  // The sun comes up.
  newDawn:
    [-2, -1, 0, 1, 2]
      .map((i) => {
        const tip = i % 2 ? 34 : 41;
        const path = `M${at(i / 9 - 0.035, 19, 44)}L${at(i / 9, tip, 44)}L${at(i / 9 + 0.035, 19, 44)}Z`;
        return glass(path, i % 2 ? "#d2963a" : "#f3dc9a");
      })
      .join("") +
    glass("M16 44A16 16 0 0 1 48 44Z", "#fbf0c8") +
    glass("M4 44H60V51H4Z", "#8fb55a") +
    glass("M12 51H52V58H12Z", "#5b8540"),
  // Three arrows that come down on a ring.
  arrowRain:
    `<ellipse cx="32" cy="52" rx="27" ry="9" fill="#5d4186" ${LEAD}/>` +
    `<ellipse cx="32" cy="52" rx="16" ry="4.5" fill="#b79adf"/>` +
    falling(14, 0) +
    falling(32, 8) +
    falling(50, 0),
  // Moonlight that falls into a circle.
  pillar:
    `<ellipse cx="32" cy="52" rx="27" ry="9" fill="#5d6a86" ${LEAD}/>` +
    glass("M22 3H42L46 52A14 5 0 0 1 18 52Z", "#b9c6e2") +
    glass("M28 3H36L38 54H26Z", "#fbfcff"),
  // A wave that breaks to both sides.
  tide:
    glass("M4 46C6 24 20 12 32 12V24C24 26 18 34 18 46Z", "#b9c6e2") +
    glass("M60 46C58 24 44 12 32 12V24C40 26 46 34 46 46Z", "#8796bd") +
    glass(
      "M4 46C10 40 14 40 18 46C22 52 28 52 32 46C36 40 42 40 46 46C50 52 56 52 60 46V58H4Z",
      "#dfe6f4",
    ) +
    disc(6, "#9a78d8"),
  // A ray from corner to corner, through everything.
  beam:
    glass("M4 52L12 60L60 12L52 4Z", "#9a78d8") +
    glass("M7 54L10 57L58 9L55 6Z", "#fbf8ff") +
    glass("M14 14L26 18L18 26Z", "#5d4186") +
    glass("M50 50L38 46L46 38Z", "#5d4186"),
  // Half a moon over an eye.
  mark:
    glass("M39 3A15 15 0 1 0 46 27A18 18 0 0 1 39 3Z", "#eef2fb") +
    glass("M6 47C16 34 48 34 58 47C48 60 16 60 6 47Z", "#8a68b8") +
    `<circle cx="32" cy="47" r="7.5" fill="#eef2fb" ${LEAD}/>` +
    `<circle cx="32" cy="47" r="2.8" fill="#17121f"/>`,
  // The whole moon, risen, and its rays.
  moonrise:
    rays(8, 20, ["#8796bd", "#5d6a86"]) +
    disc(19, "#eef2fb") +
    light(
      "M25 22A5 5 0 1 1 24.9 22ZM38 33A6 6 0 1 1 37.9 33ZM26 38A3.5 3.5 0 1 1 25.9 38Z",
      "#b9c6e2",
    ),
  // A dagger at the tip of a leap.
  lunge:
    glass("M4 56C8 34 20 22 36 20L37 29C24 32 15 41 13 58Z", "#c97b4a") +
    glass("M10 30C14 20 22 13 32 11L33 17C26 19 21 24 18 32Z", "#8a4f30") +
    glass("M34 14L60 24L38 36Z", "#dfe6ea") +
    glass("M34 25L60 24L38 36Z", "#a9b7c2"),
  // A foot that catches on a leg put in its way.
  trip:
    glass("M24 4L38 7L33 32L19 29Z", "#8d8579") +
    glass("M19 29L33 32L31 40L12 41L10 36Z", "#b9b0a0") +
    glass("M4 46L50 40L60 48L58 55L6 56Z", "#c97b4a") +
    glass("M50 40L60 48L58 55L46 55Z", "#5c3524") +
    glass("M42 12L46 20L55 20L48 26L51 35L42 30L37 34L39 26Z", "#f3dc9a"),
  // A puff of soot, and two eyes that look out of it.
  soot:
    glass(
      "M10 42A11 11 0 0 1 14 24A15 15 0 0 1 41 15A13 13 0 0 1 56 33A10 10 0 0 1 50 50H16A9 9 0 0 1 10 42Z",
      "#6f6a74",
    ) +
    glass(
      "M16 50A8 8 0 0 1 22 40A10 10 0 0 1 40 40A8 8 0 0 1 48 50A7 7 0 0 1 42 58H22A7 7 0 0 1 16 50Z",
      "#3d3942",
    ) +
    light("M22 30L30 33.5L24 36.5Z", "#f0b080") +
    light("M44 30L36 33.5L42 36.5Z", "#f0b080"),
  // Three blades, one after the other.
  quickHands:
    glass("M6 22L40 6L44 14L12 30Z", "#a9b7c2") +
    glass("M8 38L48 20L52 28L14 46Z", "#c9d3da") +
    glass("M10 54L56 34L60 42L16 62Z", "#eef3f6") +
    glass("M4 20L14 20L14 32L6 32Z", "#8a4f30") +
    glass("M6 36L16 36L16 48L8 48Z", "#a86240") +
    glass("M8 52L18 52L18 63L10 63Z", "#c97b4a"),
  // Blades that come from all sides.
  everywhere:
    Array.from({ length: 8 }, (_, i) =>
      glass(
        `M${at((i - 0.28) / 8, 30)}L${at((i + 0.28) / 8, 30)}L${at(i / 8, 12)}Z`,
        i % 2 ? "#c97b4a" : "#dfe6ea",
      ),
    ).join("") + disc(7, "#f0b080"),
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
