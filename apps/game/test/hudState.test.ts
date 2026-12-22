import { POTION_COOLDOWN, SKILLS } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { hudSlots } from "../src/hudState";

describe("HUD slots", () => {
  it("shows what is cooling and for how long", () => {
    const slots = hudSlots(100, [SKILLS[0].cooldown / 2, 0, 0, POTION_COOLDOWN, 0]);
    expect(slots.map((s) => [s.key, s.cooling, s.seconds])).toEqual([
      ["1", 0.5, 2],
      ["2", 0, 0],
      ["3", 0, 0],
      ["Q", 1, 20],
      ["Shift", 0, 0],
    ]);
  });

  it("marks the skills the Grit does not reach, not the potion or the dodge", () => {
    expect(hudSlots(30, [0, 0, 0, 0, 0]).map((s) => s.starved)).toEqual([
      true,
      false,
      true,
      false,
      false,
    ]);
  });
});
