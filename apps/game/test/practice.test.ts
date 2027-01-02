import { say } from "../src/keymap";
import { describe, expect, it } from "vitest";
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  Practice,
  TIP_TICKS,
  Tips,
  pointer,
  type ForThumbs,
  type PracticeTick,
} from "../src/practice";
import { GOOD, HOLD_TO, SKILL_TEXT, STEP_TEXT, STEP_TOUCH, TIP_TEXT } from "../src/storyText";

const STAIRS = { x: 1000, y: 0 };

function setup(
  heroClass: HeroClassValue = HeroClass.Warrior,
  done = false,
  thumbs?: ForThumbs,
  level = 0,
) {
  const stored: boolean[] = [];
  const practice = new Practice(done, (d) => stored.push(d), thumbs);
  const now: PracticeTick = {
    buttons: 0,
    at: { x: 0, y: 0 },
    heroClass,
    level,
    stairs: STAIRS,
    visible: true,
  };
  const tick = (change: Partial<PracticeTick> = {}, times = 1): void => {
    Object.assign(now, change);
    for (let i = 0; i < times; i++) practice.tick(now);
    now.buttons = 0;
  };
  const walk = (): void => {
    for (let i = 0; i <= 20; i++) tick({ at: { x: i * 8, y: 0 } });
  };
  return { practice, stored, tick, walk };
}
const press = (buttons: number) => (s: ReturnType<typeof setup>) => s.tick({ buttons });
const DEEDS = [
  ["walk", (s) => s.walk()],
  ["attack", press(Button.Attack)],
  ["skill1", press(Button.Skill1)],
  ["skill2", press(Button.Skill2)],
  ["skill3", press(Button.Skill3)],
  ["dodge", press(Button.Dodge)],
  ["stairs", (s) => s.tick({ at: { x: STAIRS.x - 150, y: 0 } })],
] satisfies [string, (s: ReturnType<typeof setup>) => void][];

describe("the guided first minute", () => {
  it.each(Object.entries(HeroClass))("is done step by step by a %s", (_, heroClass) => {
    const s = setup(heroClass);
    for (const [step, deed] of DEEDS) {
      expect(s.practice.step).toBe(step);
      deed(s);
    }
    expect(s.practice.step).toBe("done");
    expect(s.practice.running).toBe(true);
    s.tick({}, 8 * 60);
    expect(s.practice.running).toBe(false);
    expect(s.stored).toEqual([true]);
  });

  it.each(Object.entries(HeroClass))("takes the steps of a %s in any order", (_, heroClass) => {
    const s = setup(heroClass);
    for (const [, deed] of [...DEEDS].reverse()) {
      expect(s.practice.step).toBe("walk");
      deed(s);
    }
    expect(s.practice.step).toBe("done");
  });

  it("counts steps walked, not a jump", () => {
    const s = setup();
    s.tick();
    s.tick({ at: { x: 500, y: 0 } });
    expect(s.practice.step).toBe("walk");
  });

  it("praises the press of a Mend that heals nobody", () => {
    const s = setup(HeroClass.Cleric);
    s.walk();
    s.tick({ buttons: Button.Attack });
    expect(s.practice.card).toMatchObject({
      text: say(SKILL_TEXT[HeroClass.Cleric][0]),
      kind: "step",
    });
    s.tick({ buttons: Button.Skill1 });
    expect(s.practice.card).toEqual({ text: GOOD, kind: "good" });
    s.tick({}, 60);
    expect(s.practice.card?.text).toBe(say(SKILL_TEXT[HeroClass.Cleric][1]));
  });

  it("can be skipped, is not shown again, and starts over when asked", () => {
    const s = setup();
    s.practice.finish();
    expect(s.stored).toEqual([true]);
    expect(setup(HeroClass.Warrior, true).practice.card).toBeUndefined();
    s.walk();
    expect(s.practice.card).toBeUndefined();
    s.practice.again();
    expect(s.stored).toEqual([true, false]);
    expect(s.practice.card?.text).toBe(say(STEP_TEXT.walk));
  });

  it("goes to the end with Next alone", () => {
    const s = setup();
    for (let i = 0; i < DEEDS.length; i++) s.practice.next();
    expect(s.practice.step).toBe("done");
    s.practice.next();
    expect(s.practice.running).toBe(false);
    expect(s.stored).toEqual([true]);
  });

  it("asks for the skills again after a change of class, and for nothing else", () => {
    const s = setup();
    for (const [, deed] of DEEDS) deed(s);
    s.tick({ heroClass: HeroClass.Ranger });
    for (const [skill, button] of [
      ["skill1", Button.Skill1],
      ["skill2", Button.Skill2],
      ["skill3", Button.Skill3],
    ] as const) {
      expect(s.practice.step).toBe(skill);
      s.tick({ buttons: button });
    }
    expect(s.practice.step).toBe("done");
  });

  it("tells of the friends further down in place of the stairs, while it can be read", () => {
    const s = setup();
    for (const [step, deed] of DEEDS) if (step !== "stairs") deed(s);
    expect(s.practice.step).toBe("stairs");
    s.tick({ level: 1 });
    expect(s.practice.step).toBe("friends");
    s.tick({ visible: false }, 1000);
    expect(s.practice.step).toBe("friends");
    s.tick({ visible: true }, 8 * 60);
    expect(s.practice.step).toBe("done");
  });
});

describe("going down with the card still open", () => {
  it("does not bring a step back once the stairs were found", () => {
    const s = setup();
    for (const [, deed] of DEEDS) deed(s);
    s.tick({}, 100);
    s.tick({ level: 1 });
    expect(s.practice.step).toBe("done");
  });

  it("gives the friends their whole time", () => {
    const s = setup();
    for (const [step, deed] of DEEDS) if (step !== "stairs") deed(s);
    s.tick({ level: 1 }, 8 * 60 - 1);
    expect(s.practice.step).toBe("friends");
    s.tick();
    expect(s.practice.step).toBe("done");
    s.tick({}, 8 * 60 - 1);
    expect(s.practice.step).toBe("done");
    s.tick();
    expect(s.practice.running).toBe(false);
  });
});

describe("the first minute with thumbs, on the first floor", () => {
  const begin = (healers: number, left = false, heroClass: HeroClassValue = HeroClass.Warrior) =>
    setup(heroClass, false, { left: () => left, healers }, 1);
  const SKILLS = ["skill1", "skill2", "skill3"];
  const { way, friend } = HOLD_TO;
  type Named = keyof typeof HeroClass;
  /** What may be slid is said with the first skill of its kind; nothing where there is nothing to slide. */
  const SMALL: Record<Named, readonly (string | undefined)[]> = {
    Warrior: [undefined, way, undefined],
    Cleric: [friend, undefined, undefined],
    Ranger: [way, undefined, undefined],
    Battlemage: [way, undefined, undefined],
    Rogue: [way, undefined, undefined],
  };

  it.each(Object.entries(HeroClass))(
    "names what glows, step by step, for a %s",
    (name, heroClass) => {
      const s = begin(2, false, heroClass);
      for (const [step, deed] of DEEDS) {
        if (step === "stairs") continue;
        expect(s.practice.card).toMatchObject({ kind: "step", wants: step });
        const nth = SKILLS.indexOf(step);
        expect(s.practice.card?.small).toBe(nth < 0 ? undefined : SMALL[name as Named][nth]);
        deed(s);
        if (!SKILLS.includes(step)) continue;
        // Nothing glows while it says "Good."
        expect(s.practice.card).toEqual({ text: GOOD, kind: "good" });
        s.tick({}, 60);
      }
      expect(s.practice.card).toEqual({
        ...{ text: STEP_TOUCH.friends, kind: "step", wants: "friends" },
      });
      s.tick({}, 8 * 60);
      expect(s.practice.card?.text).toBe(STEP_TOUCH.done);
      s.tick({}, 8 * 60);
      expect(s.stored).toEqual([true]);
    },
  );

  it("has no face to slide to for a Cleric without healers", () => {
    const s = begin(0, false, HeroClass.Cleric);
    s.walk();
    s.tick({ buttons: Button.Attack });
    expect(s.practice.card).toMatchObject({ wants: "skill1" });
    expect(s.practice.card?.small).toBeUndefined();
  });

  it("says nothing of healers to whoever has none", () => {
    const s = begin(0);
    for (const [step, deed] of DEEDS) if (step !== "stairs") deed(s);
    expect(s.practice.step).toBe("done");
  });

  it("names the thumb that is at the stick", () => {
    expect(begin(2).practice.card?.text).toContain("your left thumb on the left half");
    expect(begin(2, true).practice.card?.text).toContain("your right thumb on the right half");
  });
});

describe("tips", () => {
  it("come once each, one at a time", () => {
    let stored = "";
    const tips = new Tips("", (seen) => (stored = seen));
    tips.tick({ revive: () => false, potion: () => false });
    expect(tips.card).toBeUndefined();
    const both = { revive: () => true, potion: () => true };
    tips.tick(both);
    expect(tips.card?.text).toBe(say(TIP_TEXT.revive));
    for (let i = 0; i < TIP_TICKS; i++) tips.tick(both);
    expect(tips.card).toBeUndefined();
    tips.tick(both);
    expect(tips.card?.text).toBe(say(TIP_TEXT.potion));
    tips.close();
    tips.tick(both);
    expect(tips.card).toBeUndefined();
    const later = new Tips(stored, () => {});
    later.tick(both);
    expect(later.card).toBeUndefined();
  });
});

describe("the arrow", () => {
  it("stands over what is in sight and points to what is not", () => {
    expect(pointer({ x: 0, y: 0 }, { x: 100, y: 50 })).toMatchObject({
      x: 100,
      angle: Math.PI / 2,
    });
    const far = pointer({ x: 0, y: 0 }, { x: 2000, y: 0 });
    expect(far.angle).toBe(0);
    expect(Math.hypot(far.x, far.y)).toBeLessThan(150);
  });
});
