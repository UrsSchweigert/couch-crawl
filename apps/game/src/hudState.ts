/** What the HUD shows, from the own hero's numbers. No Phaser, so it is tested in Node. */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  CLASSES,
  DODGE_COOLDOWN,
  POTION_COOLDOWN,
  STEALTH_COOLDOWN,
  STEALTH_TICKS,
  TICK_RATE,
  cooldownOf,
} from "@couch-crawl/sim";
import { keyMap } from "./keymap";

/** The keys of the three skills. */
export const SKILL_KEYS = ["skill1", "skill2", "skill3"] as const;

export const ICONS = [
  "sweep",
  "backOff",
  "taunt",
  "potion",
  "dodge",
  "mend",
  "circle",
  "flash",
  "volley",
  "snare",
  "stealth",
] as const;
export type IconName = (typeof ICONS)[number];

interface ClassLook {
  name: string;
  /** For the choice of a class, in a few words anybody understands. */
  role: string;
  /** The bar under the health: Grit is yellow, Mana blue (owner), Focus violet. */
  resource: string;
  color: number;
  skills: readonly (readonly [icon: IconName, name: string])[];
}

export const LOOKS: Record<HeroClassValue, ClassLook> = {
  [HeroClass.Warrior]: {
    name: "Warrior",
    role: "tough, fights up close and draws the fiends. Needs a Cleric",
    resource: "grit",
    color: 0xf2c21b,
    skills: [
      ["sweep", "sweep"],
      ["backOff", "back off"],
      ["taunt", "taunt"],
    ],
  },
  [HeroClass.Cleric]: {
    name: "Cleric",
    role: "heals the others from a distance. Falls quickly",
    resource: "mana",
    color: 0x2f7bff,
    skills: [
      ["mend", "mend"],
      ["circle", "circle"],
      ["flash", "flash"],
    ],
  },
  [HeroClass.Ranger]: {
    name: "Ranger",
    role: "shoots from afar and can walk unseen",
    resource: "focus",
    color: 0xb070ff,
    skills: [
      ["volley", "volley"],
      ["snare", "snare"],
      ["stealth", "stealth"],
    ],
  },
};

export interface Slot {
  key: string;
  icon: IconName;
  name: string;
  /** Share of the cooldown still to run, 0 to 1. */
  cooling: number;
  /** Whole seconds still to run, of the cooldown or of what is going on. */
  seconds: number;
  /** Off cooldown, but the class resource does not reach. */
  starved: boolean;
  /** Share left of a skill that is going on: Stealth. */
  active: number;
}

export interface SlotState {
  heroClass: HeroClassValue;
  resource: number;
  /** Ticks left for skills 1 to 3, the potion and the dodge. */
  ready: readonly number[];
  /** Ticks left of Stealth. */
  stealth: number;
  /** A charm shortens the cooldowns. */
  gear?: readonly number[];
}

export function hudSlots({ heroClass, resource, ready, stealth, gear }: SlotState): Slot[] {
  const { skills } = CLASSES[heroClass];
  const slots = [
    ...LOOKS[heroClass].skills.map(([icon, name], i) => ({
      key: keyMap.name(SKILL_KEYS[i]!),
      icon,
      name,
      cooldown: cooldownOf(
        { heroClass, gear },
        icon === "stealth" ? STEALTH_COOLDOWN : skills[i]!.cooldown,
      ),
      cost: skills[i]!.cost,
    })),
    {
      ...({ key: keyMap.name("potion"), icon: "potion", name: "potion" } as const),
      ...{ cooldown: POTION_COOLDOWN, cost: 0 },
    },
    {
      ...({ key: keyMap.name("dodge"), icon: "dodge", name: "dodge" } as const),
      ...{ cooldown: DODGE_COOLDOWN, cost: 0 },
    },
  ];
  return slots.map(({ key, icon, name, cooldown, cost }, i) => {
    const active = icon === "stealth" ? Math.max(stealth, 0) : 0;
    const left = active || Math.max(ready[i] ?? 0, 0);
    return {
      key,
      icon,
      name,
      cooling: active ? 0 : Math.min(left / cooldown, 1),
      seconds: Math.ceil(left / TICK_RATE),
      starved: left === 0 && resource < cost,
      active: active / STEALTH_TICKS,
    };
  });
}
