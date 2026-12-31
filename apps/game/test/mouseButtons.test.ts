import { HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { buttonSkill, buttonWords, keptAs, nextSkill, type ButtonSkill } from "../src/mouseButtons";

describe("the choice for a mouse button", () => {
  it("goes round all four skills and the ultimate and back to the usual, and is kept", () => {
    let skill: ButtonSkill;
    const round = Array.from({ length: 6 }, () => {
      skill = nextSkill(skill);
      expect(buttonSkill(keptAs(skill))).toBe(skill);
      return skill;
    });
    expect(round).toEqual([0, 1, 2, 3, 4, undefined]);
  });

  it("is the usual one where nothing or nonsense is kept", () => {
    for (const kept of [undefined, "", "0", "skill6", "attack"]) {
      expect(buttonSkill(kept)).toBeUndefined();
    }
  });

  it("is said in the words of the class", () => {
    expect(buttonWords("right", undefined, HeroClass.Ranger)).toBe("the skill you used last");
    expect(buttonWords("right", 0, HeroClass.Ranger)).toBe("skill 1, volley");
    expect(buttonWords("left", undefined, HeroClass.Warrior)).toBe("attack");
    expect(buttonWords("left", 2, HeroClass.Warrior)).toBe("skill 3, taunt, then attack");
    expect(buttonWords("right", 3, HeroClass.Cleric)).toBe("skill 4, inspire");
    expect(buttonWords("right", 4, HeroClass.Ranger)).toBe("ultimate, arrow rain");
  });
});
