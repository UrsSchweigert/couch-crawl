/** The players as they look in the game, each in a window of coloured glass. */
import { HeroClass, PLAYER_COLORS } from "@couch-crawl/protocol";
import { element } from "../look";
import battlemageCloth from "./art/battlemage_idle_c.webp?inline";
import battlemageDownCloth from "./art/battlemage_down_c.webp?inline";
import battlemageDown from "./art/battlemage_down.webp";
import battlemage from "./art/battlemage_idle.webp";
import clericCloth from "./art/cleric_idle_c.webp?inline";
import clericDownCloth from "./art/cleric_down_c.webp?inline";
import clericDown from "./art/cleric_down.webp";
import cleric from "./art/cleric_idle.webp";
import rangerCloth from "./art/ranger_idle_c.webp?inline";
import rangerDownCloth from "./art/ranger_down_c.webp?inline";
import rangerDown from "./art/ranger_down.webp";
import ranger from "./art/ranger_idle.webp";
import rogueCloth from "./art/rogue_idle_c.webp?inline";
import rogueDownCloth from "./art/rogue_down_c.webp?inline";
import rogueDown from "./art/rogue_down.webp";
import rogue from "./art/rogue_idle.webp";
import warriorCloth from "./art/warrior_idle_c.webp?inline";
import warriorDownCloth from "./art/warrior_down_c.webp?inline";
import warriorDown from "./art/warrior_down.webp";
import warrior from "./art/warrior_idle.webp";
import { icon } from "./icons";
import type { Signal } from "./situation";

/**
 * The figure, and its cloth to be tinted. The cloth is part of the page: it is used as a mask, which
 * a browser takes from another file only if that has the same origin, and an app's page may have none.
 */
type Look = readonly [figure: string, cloth: string];
const LOOKS: Record<number, { idle: Look; down: Look }> = {
  [HeroClass.Warrior]: { idle: [warrior, warriorCloth], down: [warriorDown, warriorDownCloth] },
  [HeroClass.Cleric]: { idle: [cleric, clericCloth], down: [clericDown, clericDownCloth] },
  [HeroClass.Ranger]: { idle: [ranger, rangerCloth], down: [rangerDown, rangerDownCloth] },
  [HeroClass.Battlemage]: {
    idle: [battlemage, battlemageCloth],
    down: [battlemageDown, battlemageDownCloth],
  },
  [HeroClass.Rogue]: { idle: [rogue, rogueCloth], down: [rogueDown, rogueDownCloth] },
};

export const colorOf = (color: number): string =>
  `#${(PLAYER_COLORS[color] ?? 0xffffff).toString(16).padStart(6, "0")}`;

const SVG = "http://www.w3.org/2000/svg";
const SIGNAL_WORDS = ["Connection lost", "Weak connection", "Fair connection", "Good connection"];

/** Three bars; without a figure all are dark. */
export function signal(strength: Signal | undefined): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 18 14");
  svg.setAttribute("class", "signal");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    strength === undefined ? "Connection not known" : SIGNAL_WORDS[strength]!,
  );
  for (let i = 0; i < 3; i++) {
    const bar = document.createElementNS(SVG, "rect");
    const fill =
      strength === undefined
        ? "#4a4046"
        : strength === 0
          ? "#c0392b"
          : i >= strength
            ? "#4a4046"
            : strength === 1
              ? "#f08838"
              : "#8fd05a";
    for (const [name, value] of Object.entries({
      ...{ x: i * 6 + 1, y: 9 - i * 4, width: 4, height: 5 + i * 4 },
      ...{ fill, stroke: "#0b090d" },
    })) {
      bar.setAttribute(name, String(value));
    }
    svg.append(bar);
  }
  return svg;
}

export interface HeroLook {
  heroClass: number | undefined;
  color: number;
  down?: boolean;
  /** Their player is not connected. */
  away?: boolean;
  bot?: boolean;
  signal?: Signal | undefined;
  size?: "" | "mid" | "big";
}

export function pane({
  heroClass,
  color,
  down,
  away,
  bot,
  signal: strength,
  size,
}: HeroLook): HTMLElement {
  const classes = ["pane", size, down ? "down" : "", away && !bot ? "gone" : ""].filter(Boolean);
  const node = element("span", "", classes.join(" "));
  node.setAttribute("aria-hidden", "true");
  node.style.setProperty("--c", colorOf(color));
  const glass = element("span", "", "glass");
  // Without the class (an older server) the window stays empty.
  const look = heroClass === undefined ? undefined : LOOKS[heroClass];
  if (look) {
    const [figure, cloth] = look[down ? "down" : "idle"];
    const body = element("i", "", "figure");
    body.style.backgroundImage = `url("${figure}")`;
    const dye = element("i", "", "cloth");
    dye.style.backgroundImage = `url("${cloth}")`;
    dye.style.maskImage = `url("${cloth}")`;
    glass.append(body, dye);
  }
  node.append(glass);
  if (bot || strength === 1 || strength === 0) {
    const badge = element("em", "", "badge");
    badge.append(bot ? icon("bot", 18) : signal(strength));
    node.append(badge);
  }
  return node;
}

/** Health as a vial; without a figure it is dark. */
export function vial(health: number | undefined): HTMLElement {
  const low = health === undefined ? "none" : health === 0 ? "out" : health < 35 ? "low" : "";
  const node = element("span", "", `vial ${low}`.trim());
  node.setAttribute("role", "img");
  node.setAttribute("aria-label", health === undefined ? "Health not known" : `${health} % health`);
  const fill = element("s");
  fill.style.width = `${health ?? 0}%`;
  node.append(fill);
  return node;
}
