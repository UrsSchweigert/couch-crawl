/**
 * What the classes can do, in words for people who do not play games. The numbers come from the
 * simulation, so they are always the real ones. No DOM, so it is tested in Node.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  CIRCLE_EVERY,
  CIRCLE_HEAL,
  CIRCLE_TICKS,
  CLASSES,
  DODGE_COOLDOWN,
  MEND_AFTER,
  MEND_HEAL,
  MEND_TICKS,
  POTION_COOLDOWN,
  POTION_HEAL,
  SHIELD_PERCENT,
  SNARE_SLOW,
  SNARE_TICKS,
  STEALTH_COOLDOWN,
  STEALTH_TICKS,
  TAUNT_TICKS,
  TICK_RATE,
  VOLLEY_ARROWS,
} from "@couch-crawl/sim";
import { LOOKS, SKILL_KEYS, type IconName } from "./hudState";
import { keyMap, say } from "./keymap";

export interface GuideRow {
  /** The basic attack has no picture. */
  icon?: IconName;
  key: string;
  name: string;
  text: string;
}

/** "4 s", "0.5 s" */
const seconds = (ticks: number): string => `${Number((ticks / TICK_RATE).toFixed(1))} s`;

const ATTACKS: Record<HeroClassValue, (damage: number) => string> = {
  [HeroClass.Warrior]: (d) => `Your sword hits everything in front of you for ${d}.`,
  [HeroClass.Cleric]: (d) =>
    `A bolt of light hits the first fiend in its way for ${d}. Your Mana also shields you: it takes ${SHIELD_PERCENT}% of every hit.`,
  [HeroClass.Ranger]: (d) => `An arrow hits the first fiend in its way for ${d}.`,
};

const SKILL_TEXTS: Record<HeroClassValue, readonly ((damage: number) => string)[]> = {
  [HeroClass.Warrior]: [
    (d) => `Spin and hit every fiend around you for ${d}.`,
    (d) => `Shove the fiends in front of you away and hit them for ${d}.`,
    () =>
      `Shout, so that the fiends near you attack you and not your friends for ${seconds(TAUNT_TICKS)}.`,
  ],
  [HeroClass.Cleric]: [
    () =>
      `Give a hurt friend, or yourself, ${MEND_HEAL} health at once and ${MEND_AFTER} more over ${seconds(MEND_TICKS)}.`,
    () =>
      `A circle on the floor heals everybody in it, ${Math.floor(CIRCLE_TICKS / CIRCLE_EVERY) * CIRCLE_HEAL} health over ${seconds(CIRCLE_TICKS)}.`,
    (d) => `A burst of light pushes the fiends around you away and hits them for ${d}.`,
  ],
  [HeroClass.Ranger]: [
    (d) =>
      `Shoot ${VOLLEY_ARROWS} arrows at once, each at another fiend in front of you, ${d} damage each.`,
    () =>
      `Throw a net: fiends in it walk at ${SNARE_SLOW * 100}% of their speed for ${seconds(SNARE_TICKS)}.`,
    () => `Fiends do not see you for ${seconds(STEALTH_TICKS)}. Attacking ends it.`,
  ],
};

export function classGuide(heroClass: HeroClassValue): GuideRow[] {
  const { attack, skills } = CLASSES[heroClass];
  const look = LOOKS[heroClass];
  return [
    { key: say("Click / {attack}"), name: "attack", text: ATTACKS[heroClass](attack.damage) },
    ...skills.map((skill, i): GuideRow => {
      const [icon, name] = look.skills[i]!;
      const wait =
        icon === "stealth"
          ? `ready ${seconds(STEALTH_COOLDOWN)} after it ends`
          : `ready again after ${seconds(skill.cooldown)}`;
      const cost =
        skill.cost > 0 ? `Costs ${skill.cost} ${look.resource}, ${wait}` : `Free, ${wait}`;
      return {
        icon,
        key: keyMap.name(SKILL_KEYS[i]!),
        name,
        text: `${SKILL_TEXTS[heroClass][i]!(skill.damage)} ${cost}.`,
      };
    }),
    {
      icon: "potion",
      key: keyMap.name("potion"),
      name: "potion",
      text: `Drink to get ${POTION_HEAL} health back. Ready again after ${seconds(POTION_COOLDOWN)}.`,
    },
    {
      icon: "dodge",
      key: keyMap.name("dodge"),
      name: "dodge",
      text: `A quick hop, during which nothing can hurt you. Ready again after ${seconds(DODGE_COOLDOWN)}.`,
    },
  ];
}
