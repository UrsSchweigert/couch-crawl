/** The pictures on the controls of a phone that are no skill: leaded glass like those (effectsIcons.ts). */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { glass, light } from "./effectsIcons";
import type { UseKind } from "./thumbs";

/** What the class attacks with. */
export const ATTACK_PICTURES: Readonly<Record<HeroClassValue, string>> = {
  // A sword.
  [HeroClass.Warrior]:
    glass("M56 6L60 10L30 44L20 34Z", "#dfe6ea") +
    glass("M56 6L25 39L20 34Z", "#a9b7c2") +
    glass("M12 32L32 52L28 56L8 36Z", "#c79a4a") +
    glass("M17 45L21 49L11 59L5 53Z", "#7a4a2c"),
  // A bolt of light.
  [HeroClass.Cleric]:
    glass("M36 4L14 36L29 36L24 60L50 26L35 26L42 4Z", "#fbf0c8") +
    glass("M36 4L14 36L29 36L31 26Z", "#e2b050"),
  // A bow, drawn, with its arrow to the upper right.
  [HeroClass.Ranger]:
    glass("M20 5C44 6 58 20 59 44L53 46C50 27 38 15 19 12Z", "#a86a3a") +
    glass("M20 5C31 5 41 9 48 16L43 20C36 15 28 13 19 12Z", "#7d4826") +
    `<path d="M20 9L18 46L55 44" fill="none" stroke="#0b090d" stroke-width="4"/>` +
    `<path d="M20 9L18 46L55 44" fill="none" stroke="#e8edf0" stroke-width="1.8"/>` +
    glass("M12 48L44 16L48 20L16 52Z", "#e0b060") +
    glass("M40 9L58 6L55 24Z", "#dfe6ea") +
    glass("M12 48L16 52L11 60L8 55L3 53Z", "#a9b7c2"),
  // A ball of violet light with the edge of a moon, and what trails behind it.
  [HeroClass.Battlemage]:
    glass("M4 60L18 36L28 46Z", "#5d4186") +
    glass("M14 62L30 45L36 54Z", "#8a68b8") +
    glass("M40 6A19 19 0 1 1 39.9 6Z", "#9a78d8") +
    glass("M40 6A19 19 0 0 1 40 44A25 25 0 0 0 40 6Z", "#eef2fb"),
  // Two daggers, crossed.
  [HeroClass.Rogue]:
    glass("M58 4L60 12L30 42L22 34Z", "#dfe6ea") +
    glass("M58 4L26 38L22 34Z", "#a9b7c2") +
    glass("M15 30L34 49L30 53L11 34Z", "#c97b4a") +
    glass("M18 45L22 49L10 60L4 54Z", "#5c3524") +
    glass("M6 4L4 12L34 42L42 34Z", "#dfe6ea") +
    glass("M6 4L38 38L42 34Z", "#a9b7c2") +
    glass("M49 30L30 49L34 53L53 34Z", "#c97b4a") +
    glass("M46 45L42 49L54 60L60 54Z", "#5c3524"),
};

const DOOR = glass("M12 60V24C12 12 22 6 32 4C42 6 52 12 52 24V60Z", "#5c4a38");

/** A sheet unrolled, with a way to a cross. */
const MAP =
  glass("M10 12L26 6L40 12L56 6V50L40 56L26 50L10 56Z", "#e2cd9a") +
  `<path d="M26 6V50M40 12V56" stroke="#0b090d" stroke-width="2"/>` +
  `<path d="M15 45C20 34 28 40 33 31" fill="none" stroke="#7a5a34" stroke-width="3" stroke-dasharray="5 4"/>` +
  light("M41 19L44 16L48 20L52 16L55 19L51 23L55 27L52 30L48 26L44 30L41 27L45 23Z", "#b8402c");

/** What the button with words is for. */
export const USE_PICTURES: Readonly<Record<UseKind, string>> = {
  down: glass("M22 6H42V32H56L32 58L8 32H22Z", "#8fb55a") + light("M26 10H31V34H26Z", "#c4dc9a"),
  up: glass("M22 58H42V32H56L32 6L8 32H22Z", "#d99a4a") + light("M26 32H31V54H26Z", "#f3d49a"),
  // A standing stone with a flame.
  shrine:
    glass("M10 60L14 36H50L54 60Z", "#8d8579") +
    glass("M18 36L20 28H44L46 36Z", "#b9b0a0") +
    glass("M32 3C42 13 43 27 32 28C21 27 22 13 32 3Z", "#e2933a") +
    light("M32 13C37 19 36 25 32 25.5C28 25 27 19 32 13Z", "#fbe3a0"),
  map: MAP,
  // With an arrow down over its corner.
  nextMap: MAP + glass("M39 30H51V43H60L45 60L30 43H39Z", "#8fb55a"),
  // A bubble of speech.
  talk:
    glass("M6 8H58V42H32L18 57V42H6Z", "#ece0c6") +
    light("M14 17H50V21H14ZM14 28H42V32H14Z", "#7a5a34"),
  // A leaf that stands open, and one that is shut.
  open:
    DOOR +
    glass("M16 58V25C16 16 24 10 32 8V58Z", "#17121a") +
    glass("M32 8L48 16V56L32 60Z", "#a86a3a"),
  shut:
    DOOR +
    glass("M16 58V25C16 16 24 10 32 8C40 10 48 16 48 25V58Z", "#a86a3a") +
    `<path d="M26.5 11V58M37.5 11V58" stroke="#0b090d" stroke-width="2"/>` +
    glass("M16 24H48V29H16ZM16 44H48V49H16Z", "#8b939c") +
    light("M41 34H45V39H41Z", "#e8d08a"),
};
