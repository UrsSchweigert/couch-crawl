import { HeroClass } from "@couch-crawl/protocol";
import {
  BRACE_TICKS,
  GUARDIAN_TICKS,
  POTION_COOLDOWN,
  SKILLS,
  STEALTH_COOLDOWN,
  STEALTH_TICKS,
  TICK_RATE,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { hudSlots, type SlotState } from "../src/hudState";

const { Warrior, Cleric, Ranger } = HeroClass;
const fresh: SlotState = {
  heroClass: Warrior,
  resource: 100,
  ready: [0, 0, 0, 0, 0, 0, 0],
  potions: 2,
  running: [0, 0],
  stealth: 0,
};

describe("HUD slots", () => {
  it("shows what is cooling and for how long", () => {
    const ready = [SKILLS[0].cooldown / 2, 0, 0, 0, SKILLS[4].cooldown, POTION_COOLDOWN, 0];
    const slots = hudSlots({ ...fresh, ready });
    expect(slots.map((s) => [s.key, s.cooling, s.seconds])).toEqual([
      ["1", 0.5, 2],
      ["2", 0, 0],
      ["3", 0, 0],
      ["4", 0, 0],
      ["5", 1, 90],
      ["Q", 1, 5],
      ["Shift", 0, 0],
    ]);
  });

  it("marks the skills and the dodge that the class resource does not reach", () => {
    const starved = (heroClass: SlotState["heroClass"], resource: number) =>
      hudSlots({ ...fresh, heroClass, resource }).map((s) => s.starved);
    expect(starved(Warrior, 28)).toEqual([true, false, true, true, false, false, false]);
    expect(starved(Cleric, 28)).toEqual([false, true, true, true, false, false, false]);
    expect(starved(Ranger, 0)).toEqual([true, true, false, true, false, false, true]);
  });

  it("counts the potions, and marks that there are none", () => {
    const potion = (potions: number) => hudSlots({ ...fresh, potions })[5]!;
    expect([potion(3).count, potion(3).starved]).toEqual([3, false]);
    expect([potion(0).count, potion(0).starved]).toEqual([0, true]);
  });

  it("shows how long the fourth skill and the ultimate go on, where they do for the hero", () => {
    const active = (heroClass: SlotState["heroClass"]) =>
      hudSlots({ ...fresh, heroClass, running: [BRACE_TICKS / 2, GUARDIAN_TICKS] })
        .slice(3, 5)
        .map((s) => s.active);
    expect(active(Warrior)).toEqual([0.5, 1]);
    expect(active(Ranger)).toEqual([0, 0]);
  });

  it("names the skills of each class", () => {
    const names = (heroClass: SlotState["heroClass"]) =>
      hudSlots({ ...fresh, heroClass })
        .slice(0, 5)
        .map((s) => s.name);
    expect(names(Warrior)).toEqual(["sweep", "back off", "taunt", "brace", "guardian"]);
    expect(names(Cleric)).toEqual(["mend", "circle", "flash", "inspire", "new dawn"]);
    expect(names(Ranger)).toEqual(["volley", "snare", "stealth", "fire arrow", "arrow rain"]);
  });

  it("counts Stealth down, then its cooldown", () => {
    const on = hudSlots({ ...fresh, heroClass: Ranger, stealth: STEALTH_TICKS / 2 })[2]!;
    expect([on.active, on.cooling, on.seconds]).toEqual([0.5, 0, STEALTH_TICKS / TICK_RATE / 2]);
    const ready = [0, 0, STEALTH_COOLDOWN, 0, 0, 0, 0];
    const off = hudSlots({ ...fresh, heroClass: Ranger, ready })[2]!;
    expect([off.active, off.cooling]).toEqual([0, 1]);
  });
});
