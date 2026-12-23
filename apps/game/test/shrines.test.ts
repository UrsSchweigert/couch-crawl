import { describe, expect, it } from "vitest";
import { HeroClass } from "@couch-crawl/protocol";
import { Shrine, SHRINE_TICKS } from "@couch-crawl/sim";
import { boonLine, clock, nearLine } from "../src/shrineText";

describe("shrine lines", () => {
  it("say what one gets, what it replaces and how long it still runs", () => {
    expect(clock(SHRINE_TICKS)).toBe("3:00");
    expect(nearLine(Shrine.Hare, HeroClass.Warrior, { type: 0, ticks: 0 })).toBe(
      "Hare shrine: run faster for 3 minutes. Press E or click",
    );
    expect(nearLine(Shrine.Knack, HeroClass.Ranger, { type: Shrine.Hare, ticks: 6000 })).toBe(
      "Knack shrine: your volley has 4 more arrows for 3 minutes. Press E or click\nReplaces Hare (1:40 left)",
    );
    expect(boonLine(Shrine.Ember, HeroClass.Cleric, 60)).toBe("Ember: hit and heal harder · 0:01");
    expect(boonLine(Shrine.None, HeroClass.Cleric, 0)).toBe("");
  });
});
