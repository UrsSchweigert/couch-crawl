/** What the HUD shows, from the own hero's numbers. No Phaser, so it is tested in Node. */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  BRACE_TICKS,
  CLASSES,
  DANCE_TICKS,
  DODGE_COOLDOWN,
  DODGE_COST,
  GUARDIAN_TICKS,
  INSPIRE_TICKS,
  POTION_COOLDOWN,
  QUICK_TICKS,
  STEALTH_TICKS,
  TICK_RATE,
  cooldownOf,
} from "@couch-crawl/sim";
import { keyMap } from "./keymap";

/** The keys of the four skills and the ultimate. */
export const SKILL_KEYS = ["skill1", "skill2", "skill3", "skill4", "skill5"] as const;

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
  "brace",
  "inspire",
  "fireArrow",
  "guardian",
  "newDawn",
  "arrowRain",
  "pillar",
  "tide",
  "beam",
  "mark",
  "moonrise",
  "lunge",
  "trip",
  "soot",
  "quickHands",
  "everywhere",
] as const;
export type IconName = (typeof ICONS)[number];

interface ClassLook {
  name: string;
  /** For the choice of a class, in a few words anybody understands. */
  role: string;
  /**
   * The bar under the health: Grit is yellow, Mana blue (owner), Focus violet, Moonlight silver and Nerve
   * copper.
   */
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
      ["brace", "brace"],
      ["guardian", "guardian"],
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
      ["inspire", "inspire"],
      ["newDawn", "new dawn"],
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
      ["fireArrow", "fire arrow"],
      ["arrowRain", "arrow rain"],
    ],
  },
  [HeroClass.Battlemage]: {
    name: "Battlemage",
    role: "strikes whole groups from afar. Falls quickly",
    resource: "moonlight",
    color: 0xd5dcea,
    skills: [
      ["pillar", "pillar"],
      ["tide", "tide"],
      ["beam", "beam"],
      ["mark", "mark"],
      ["moonrise", "moonrise"],
    ],
  },
  [HeroClass.Rogue]: {
    name: "Rogue",
    role: "fast, deadly to one fiend at a time. Falls quickly",
    resource: "nerve",
    color: 0xcb7a48,
    skills: [
      ["lunge", "lunge"],
      ["trip", "trip"],
      ["soot", "soot"],
      ["quickHands", "quick hands"],
      ["everywhere", "everywhere"],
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
  /** Off cooldown, but the class resource does not reach, or there is no potion left. */
  starved: boolean;
  /** Share left of a skill that is going on. */
  active: number;
  /** How many are left: the potions. */
  count?: number;
}

export interface SlotState {
  heroClass: HeroClassValue;
  resource: number;
  /** Ticks left for skills 1 to 4, the ultimate, the potion and the dodge. */
  ready: readonly number[];
  potions: number;
  /** Ticks left of what the fourth skill and the ultimate do to the hero (`runningOf`). */
  running: readonly [fourth: number, ultimate: number];
  /** Ticks left of Stealth. */
  stealth: number;
  /** A charm shortens the cooldowns. */
  gear?: readonly number[];
}

/** What goes on for a while, and how long in all. */
const LASTS: Partial<Record<IconName, number>> = {
  stealth: STEALTH_TICKS,
  brace: BRACE_TICKS,
  inspire: INSPIRE_TICKS,
  guardian: GUARDIAN_TICKS,
  soot: CLASSES[HeroClass.Rogue].stealth?.ticks,
  quickHands: QUICK_TICKS,
  everywhere: DANCE_TICKS,
};

export function hudSlots(state: SlotState): Slot[] {
  const { heroClass, resource, ready, stealth, gear, potions, running } = state;
  const { skills, stealth: unseen } = CLASSES[heroClass];
  const goesOn = [0, 0, stealth, ...running];
  const slots: (Pick<Slot, "key" | "icon" | "name" | "count"> & {
    cooldown: number;
    cost: number;
  })[] = [
    ...LOOKS[heroClass].skills.map(([icon, name], i) => ({
      key: keyMap.name(SKILL_KEYS[i]!),
      icon,
      name,
      cooldown: cooldownOf(
        { heroClass, gear },
        // That of Stealth and Soot runs from their end.
        (i === 2 && unseen?.cooldown) || skills[i]!.cooldown,
      ),
      cost: skills[i]!.cost,
    })),
    {
      ...({ key: keyMap.name("potion"), icon: "potion", name: "potion" } as const),
      ...{ cooldown: POTION_COOLDOWN, cost: 0, count: potions },
    },
    {
      ...({ key: keyMap.name("dodge"), icon: "dodge", name: "dodge" } as const),
      ...{ cooldown: DODGE_COOLDOWN, cost: DODGE_COST },
    },
  ];
  return slots.map(({ key, icon, name, cooldown, cost, count }, i) => {
    const lasts = LASTS[icon] ?? 0;
    const active = lasts ? Math.max(goesOn[i] ?? 0, 0) : 0;
    const left = active || Math.max(ready[i] ?? 0, 0);
    return {
      key,
      icon,
      name,
      cooling: active ? 0 : Math.min(left / cooldown, 1),
      seconds: Math.ceil(left / TICK_RATE),
      starved: count === 0 || (left === 0 && resource < cost),
      active: lasts && Math.min(active / lasts, 1),
      ...(count === undefined ? {} : { count }),
    };
  });
}
