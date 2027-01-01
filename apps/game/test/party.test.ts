import { HOST_SLOT, HeroClass } from "@couch-crawl/protocol";
import { CLASSES, DODGE_COST, POTION_HEAL } from "@couch-crawl/sim";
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
        { slot: 0, name: "Ada", away: false, color: 0, muted: false, bot: false },
        { slot: 1, name: "Bo", away: true, color: 1, muted: false, bot: false },
        { slot: 2, name: "Cy", away: false, color: 2, muted: false, bot: false },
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

  it("says who is calling, help before to me", () => {
    const hero = { heroClass: HeroClass.Cleric, most: 60, health: 30 };
    const on = new Set(["0 here", "1 here", "1 help"]);
    const lines = partyLines(
      [
        { ...hero, slot: 0 },
        { ...hero, slot: 1 },
        { ...hero, slot: 2 },
      ],
      [],
      0,
      String,
      new Set(),
      (slot, signal) => on.has(`${slot} ${signal}`),
    );
    expect(lines.map((l) => l.call)).toEqual(["To me!", "Rescue needed", ""]);
  });

  it("shows a hero that a bot plays with its health, also when the player is disconnected", () => {
    const hero = { heroClass: HeroClass.Cleric, most: 60, health: 30 };
    const entry = { name: "", color: 0, muted: false, bot: true };
    const lines = partyLines(
      [
        { ...hero, slot: 0 },
        { ...hero, slot: 1 },
      ],
      [
        { ...entry, slot: 0, away: false },
        { ...entry, slot: 1, away: true },
      ],
      undefined,
      String,
    );
    expect(lines.map((l) => [l.bot, l.away, l.text])).toEqual([
      [true, false, "bot, 30 / 60"],
      [true, false, "bot, 30 / 60"],
    ]);
  });

  it("lists the host last, without a hero's health", () => {
    const roster = [0, HOST_SLOT].map((slot) => ({
      slot,
      name: String(slot),
      away: false,
      color: 0,
      muted: false,
      bot: false,
    }));
    const lines = partyLines([], roster, HOST_SLOT, String);
    expect(lines.map((l) => [l.role, l.host, l.own, l.text])).toEqual([
      ["", false, false, ""],
      ["Host", true, true, ""],
    ]);
  });

  it("marks who is speaking", () => {
    const lines = partyLines(
      [],
      [
        { slot: 0, name: "Ada", away: false, color: 0, muted: false, bot: false },
        { slot: 1, name: "Bo", away: false, color: 1, muted: false, bot: false },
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
      expect(rows).toHaveLength(8);
      expect(rows[0]!.text).toMatch(new RegExp(`for ${attack.damage}\\b`));
      skills.forEach((skill, i) => {
        expect(rows[i + 1]!.text).toContain(skill.cost > 0 ? `Costs ${skill.cost} ` : "Free");
      });
      expect(rows[6]!.text).toContain(String(POTION_HEAL));
      expect(rows[7]!.text).toContain(`Costs ${DODGE_COST} `);
      expect(rows[5]!.text).toContain("Your ultimate");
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
