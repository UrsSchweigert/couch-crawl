import { HeroClass } from "@couch-crawl/protocol";
import { CLASSES, POTION_HEAL } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { classGuide } from "../src/classGuide";
import { KeyTaps, TAP_TICKS } from "../src/input";
import { partyLines } from "../src/partyRows";
import { pixelScale } from "../src/pixelScale";

describe("the party list", () => {
  it("shows everybody's health, who is down and who is away", () => {
    const hero = { heroClass: HeroClass.Cleric, most: 60 };
    const lines = partyLines(
      [
        { ...hero, slot: 2, health: 0 },
        { ...hero, slot: 0, health: 30 },
      ],
      [
        { slot: 0, name: "Ada", away: false, color: 0, muted: false },
        { slot: 1, name: "Bo", away: true, color: 1, muted: false },
        { slot: 2, name: "Cy", away: false, color: 2, muted: false },
      ],
      0,
      (slot) => ["Ada", "Bo", "Cy"][slot]!,
    );
    expect(lines.map((l) => [l.name, l.role, l.own, l.share, l.text])).toEqual([
      ["Ada", "Cleric", true, 0.5, "30 / 60"],
      ["Bo", "", false, 0, "away"],
      ["Cy", "Cleric", false, 0, "DOWN"],
    ]);
  });

  it("marks who is speaking", () => {
    const lines = partyLines(
      [],
      [
        { slot: 0, name: "Ada", away: false, color: 0, muted: false },
        { slot: 1, name: "Bo", away: false, color: 1, muted: false },
      ],
      0,
      String,
      new Set([1]),
    );
    expect(lines.map((l) => l.speaking)).toEqual([false, true]);
  });
});

describe("the class guide", () => {
  it("explains attack, skills, potion and dodge with the real numbers", () => {
    for (const heroClass of Object.values(HeroClass)) {
      const rows = classGuide(heroClass);
      const { attack, skills } = CLASSES[heroClass];
      expect(rows).toHaveLength(6);
      expect(rows[0]!.text).toContain(`for ${attack.damage}.`);
      skills.forEach((skill, i) => {
        expect(rows[i + 1]!.text).toContain(skill.cost > 0 ? `Costs ${skill.cost} ` : "Free");
      });
      expect(rows[4]!.text).toContain(String(POTION_HEAL));
      expect(rows.every((r) => !/NaN|undefined/.test(r.text))).toBe(true);
    }
  });
});

describe("the pixels drawn", () => {
  it("are those the screen shows, between once and twice the layout", () => {
    expect(pixelScale(1920, 1, true)).toBe(1.5);
    expect(pixelScale(1280, 2, true)).toBe(2);
    expect(pixelScale(1728, 2, true)).toBe(2);
    expect(pixelScale(640, 1, true)).toBe(1);
    expect(pixelScale(1920, 2, false)).toBe(1);
  });
});

describe("short taps", () => {
  it("reach the simulation even when they end between two ticks", () => {
    const taps = new KeyTaps();
    taps.down("Space");
    taps.down("KeyW");
    const seen = Array.from({ length: TAP_TICKS + 1 }, () => [...taps.sample(new Set())]);
    expect(seen).toEqual([...Array(TAP_TICKS).fill(["Space"]), []]);
  });
});
