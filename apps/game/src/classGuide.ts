/**
 * What the classes can do, in words for people who do not play games. The numbers come from the
 * simulation, so they are always the real ones. No DOM, so it is tested in Node.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  BRACE_PERCENT,
  BRACE_TICKS,
  BURN_TICKS,
  CIRCLE_EVERY,
  CIRCLE_HEAL,
  CIRCLE_TICKS,
  CLASSES,
  DAWN_HEAL,
  DAWN_PERCENT,
  DODGE_COOLDOWN,
  DODGE_COST,
  GUARDIAN_PERCENT,
  GUARDIAN_TICKS,
  INSPIRE_ARMOUR,
  INSPIRE_MIGHT,
  INSPIRE_TICKS,
  MEND_AFTER,
  MEND_HEAL,
  MEND_TICKS,
  POTIONS_MOST,
  POTION_COOLDOWN,
  POTION_HEAL,
  RAIN_EVERY,
  RAIN_TICKS,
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
    () => `Take ${BRACE_PERCENT}% less damage for ${seconds(BRACE_TICKS)}.`,
    () =>
      `Your ultimate: you and all friends near you take ${GUARDIAN_PERCENT}% less damage for ${seconds(GUARDIAN_TICKS)}, and the fiends near you come for you.`,
  ],
  [HeroClass.Cleric]: [
    () =>
      `Give a hurt friend, or yourself, ${MEND_HEAL} health at once and ${MEND_AFTER} more over ${seconds(MEND_TICKS)}.`,
    () =>
      `A circle on the floor heals everybody in it, ${Math.floor(CIRCLE_TICKS / CIRCLE_EVERY) * CIRCLE_HEAL} health over ${seconds(CIRCLE_TICKS)}.`,
    (d) => `A burst of light pushes the fiends around you away and hits them for ${d}.`,
    () =>
      `You and the friends near you do ${INSPIRE_MIGHT}% more damage and healing and take ${INSPIRE_ARMOUR}% less damage for ${seconds(INSPIRE_TICKS)}.`,
    () =>
      `Your ultimate: every fallen friend near you gets up with ${DAWN_PERCENT}% health, and everybody else gets ${DAWN_HEAL} health.`,
  ],
  [HeroClass.Ranger]: [
    (d) =>
      `Shoot ${VOLLEY_ARROWS} arrows at once, each at another fiend in front of you, ${d} damage each.`,
    () =>
      `Throw a net: fiends in it walk at ${SNARE_SLOW * 100}% of their speed for ${seconds(SNARE_TICKS)}.`,
    () => `Fiends do not see you for ${seconds(STEALTH_TICKS)}. Attacking ends it.`,
    (d) =>
      `A burning arrow: the fiend it hits takes ${d} damage every second for ${seconds(BURN_TICKS)}.`,
    (d) =>
      `Your ultimate: arrows rain where most fiends stand, ${(RAIN_TICKS / RAIN_EVERY) * d} damage to each over ${seconds(RAIN_TICKS)}.`,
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
      text: `Drink to get ${POTION_HEAL} health back. You carry up to ${POTIONS_MOST}; every camp fills them up, and barrels sometimes hold one. ${seconds(POTION_COOLDOWN)} between two.`,
    },
    {
      icon: "dodge",
      key: keyMap.name("dodge"),
      name: "dodge",
      text: `A quick leap, during which nothing can hurt you. Costs ${DODGE_COST} ${look.resource}; with less it is only a small hop that does not protect you. Ready again after ${seconds(DODGE_COOLDOWN)}.`,
    },
  ];
}
