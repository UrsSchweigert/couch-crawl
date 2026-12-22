/** What the HUD shows, from the own hero's numbers. No Phaser, so it is tested in Node. */
import { DODGE_COOLDOWN, POTION_COOLDOWN, SKILLS, TICK_RATE } from "@couch-crawl/sim";

export interface Slot {
  key: string;
  name: string;
  /** Share of the cooldown still to run, 0 to 1. */
  cooling: number;
  /** Whole seconds still to run. */
  seconds: number;
  /** Off cooldown, but the Grit does not reach. */
  starved: boolean;
}

/** `ready`: ticks left for skills 1 to 3, the potion and the dodge. */
export function hudSlots(grit: number, ready: readonly number[]): Slot[] {
  const [sweep, backOff, pepTalk] = SKILLS;
  const slots = [
    { key: "1", name: "sweep", cooldown: sweep.cooldown, cost: sweep.cost },
    { key: "2", name: "back off", cooldown: backOff.cooldown, cost: backOff.cost },
    { key: "3", name: "pep talk", cooldown: pepTalk.cooldown, cost: pepTalk.cost },
    { key: "Q", name: "potion", cooldown: POTION_COOLDOWN, cost: 0 },
    { key: "Shift", name: "dodge", cooldown: DODGE_COOLDOWN, cost: 0 },
  ];
  return slots.map(({ key, name, cooldown, cost }, i) => {
    const left = Math.max(ready[i] ?? 0, 0);
    return {
      key,
      name,
      cooling: Math.min(left / cooldown, 1),
      seconds: Math.ceil(left / TICK_RATE),
      starved: left === 0 && grit < cost,
    };
  });
}
