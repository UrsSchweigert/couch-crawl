/** The icons of the lead's screens: panes of coloured glass in lead, as the game's skills have. */
const LEAD = 'stroke="#0b090d" stroke-width="3" stroke-linejoin="round"';
const pane = (d: string, fill: string): string => `<path d="${d}" fill="${fill}" ${LEAD}/>`;
const disc = (x: number, y: number, r: number, fill: string): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${LEAD}/>`;

const rays = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2;
  const at = (turn: number, r: number): string =>
    `${(32 + Math.sin(angle + turn) * r).toFixed(1)} ${(32 - Math.cos(angle + turn) * r).toFixed(1)}`;
  return pane(`M${at(-0.39, 16)}L${at(0, 30)}L${at(0.39, 16)}Z`, i % 2 ? "#7fa9c9" : "#dcecf5");
}).join("");

export const ICONS = {
  lantern:
    pane("M22 8h20l4 8H18Z", "#c79a4a") +
    pane("M18 16h28v34H18Z", "#e0a63a") +
    pane("M32 22c10 10 8 22 0 22s-10-12 0-22Z", "#fbe3a0") +
    pane("M14 50h36v8H14Z", "#7a4a2c"),
  party:
    disc(22, 20, 10, "#6d8fb0") +
    pane("M6 56c0-30 32-30 32 0Z", "#4b6c8f") +
    disc(44, 24, 9, "#8fb55a") +
    pane("M32 58c0-28 28-28 28 0Z", "#6f9a48"),
  key:
    disc(20, 24, 15, "#e0a63a") +
    disc(20, 24, 6, "#17121f") +
    pane("M31 28l27 22-3 8-8-1-1-7-7-1-1-7-10-4Z", "#c79a4a"),
  pause: pane("M16 10h12v44H16Z", "#dfe6ea") + pane("M36 10h12v44H36Z", "#a9b7c2"),
  play: pane("M16 8L54 32L16 56Z", "#8fb55a") + pane("M16 32L54 32L16 56Z", "#6f9a48"),
  sun: rays + disc(32, 32, 12, "#fffbe6"),
  stairs:
    pane("M6 46h16v12H6Z", "#6d5a4a") +
    pane("M22 34h16v24H22Z", "#8a7360") +
    pane("M38 22h20v36H38Z", "#a68a70") +
    pane("M28 4L44 16H36L20 28l-4-8L32 10h-8Z", "#f0c766"),
  bot:
    pane("M12 18h40v36H12Z", "#a9b7c2") +
    disc(23, 32, 6, "#f0c766") +
    disc(41, 32, 6, "#f0c766") +
    pane("M20 44h24v6H20Z", "#6d5a4a") +
    pane("M29 6h6v12h-6Z", "#c79a4a"),
  bring:
    disc(32, 32, 26, "#4d7434") +
    disc(32, 32, 16, "#17121f") +
    pane("M32 18L44 32H37V48H27V32H20Z", "#fbf0c8"),
  mute: pane("M6 10h52v34H30L16 58V44H6Z", "#6d8fb0") + pane("M14 34L46 12l6 8L20 42Z", "#d8602f"),
  leave:
    pane("M14 6h28v52H14Z", "#7a4a2c") +
    pane("M20 12h16v40H20Z", "#a86a3a") +
    pane("M34 28h14V18l14 14-14 14V36H34Z", "#dfe6ea"),
  mail:
    pane("M6 14h52v38H6Z", "#d9c9a4") +
    pane("M6 14L32 36L58 14Z", "#b79a62") +
    disc(32, 36, 7, "#d8602f"),
  scroll:
    pane("M14 8h36v44H14Z", "#d9c9a4") +
    pane("M10 46h36v12H10Z", "#b79a62") +
    pane("M22 18h20v5H22Z", "#7a4a2c") +
    pane("M22 30h20v5H22Z", "#7a4a2c"),
  gift:
    pane("M10 28h44v30H10Z", "#8a68b8") +
    pane("M6 18h52v12H6Z", "#5d4186") +
    pane("M28 18h8v40h-8Z", "#f0c766") +
    pane("M32 18C16 16 18 0 32 14C46 0 48 16 32 18Z", "#f0c766"),
  frame:
    pane("M6 10h52v44H6Z", "#c79a4a") +
    pane("M13 17h38v30H13Z", "#4b6c8f") +
    pane("M13 47l14-18 9 11 6-7 9 14Z", "#6f9a48") +
    disc(41, 26, 4, "#fbe3a0"),
  book:
    pane("M8 10l24 6v42L8 50Z", "#d9c9a4") +
    pane("M56 10l-24 6v42l24-8Z", "#b79a62") +
    pane("M40 14h8v22l-4-5-4 5Z", "#d8602f"),
  star: pane("M32 4l7 20h21L43 37l7 21-18-13-18 13 7-21L4 24h21Z", "#f0c766"),
  coin:
    disc(32, 32, 26, "#e0a63a") +
    disc(32, 32, 17, "#f3cf6a") +
    pane("M32 20l8 12-8 12-8-12Z", "#b9702a"),
  stall:
    pane("M6 22l8-14h36l8 14Z", "#8a3a4a") +
    pane(
      "M6 22h13v8a6.5 6.5 0 0 1-13 0ZM19 22h13v8a6.5 6.5 0 0 1-13 0ZM32 22h13v8a6.5 6.5 0 0 1-13 0ZM45 22h13v8a6.5 6.5 0 0 1-13 0Z",
      "#d9c9a4",
    ) +
    pane("M12 34h40v24H12Z", "#7a4a2c") +
    pane("M12 42h40v7H12Z", "#c79a4a"),
  check: disc(32, 32, 26, "#4d7434") + pane("M16 33l9-8 7 8 15-16 8 8-23 25Z", "#fbf0c8"),
  sword:
    pane("M46 6L58 18L28 48L16 36Z", "#dfe6ea") +
    pane("M46 6L37 27L16 36Z", "#a9b7c2") +
    pane("M10 38l16 16-5 5-16-16Z", "#c79a4a") +
    pane("M10 48l6 6-8 8-6-6Z", "#7a4a2c"),
  heart:
    pane("M32 16C28 4 6 6 8 26C10 42 24 50 32 58Z", "#8fb55a") +
    pane("M32 16C36 4 58 6 56 26C54 42 40 50 32 58Z", "#5b8540"),
  shield:
    pane("M10 8l22-4v28H10Z", "#6d8fb0") +
    pane("M32 4l22 4v24H32Z", "#4b6c8f") +
    pane("M10 32h22v28C20 52 12 44 10 32Z", "#48678a") +
    pane("M32 32h22c-2 12-10 20-22 28Z", "#334e6e"),
  map:
    pane("M6 12l17-6 18 6 17-6v46l-17 6-18-6-17 6Z", "#d9c9a4") +
    pane("M23 6l18 6v46l-18-6Z", "#b79a62") +
    disc(32, 28, 7, "#d8602f"),
  barrel:
    pane("M16 6h32c8 16 8 36 0 52H16C8 42 8 22 16 6Z", "#8a5a34") +
    pane("M27 6h10v52H27Z", "#a8713f") +
    pane("M12 18h40v7H12Z", "#c79a4a") +
    pane("M12 39h40v7H12Z", "#c79a4a"),
  lock:
    pane("M18 28V18a14 14 0 0 1 28 0v10h-7V18a7 7 0 0 0-14 0v10Z", "#a9b7c2") +
    pane("M10 28h44v30H10Z", "#c79a4a") +
    pane("M28 36h8v14h-8Z", "#17121f"),
} as const;
export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 28): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  // Fixed drawings, nothing from outside.
  svg.innerHTML = ICONS[name];
  return svg;
}
