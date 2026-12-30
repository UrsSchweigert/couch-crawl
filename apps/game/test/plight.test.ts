import { HeroClass } from "@couch-crawl/protocol";
import {
  AILMENT_TICKS,
  Ailment,
  BELL_RADIUS,
  EnemyState,
  EnemyType,
  Marked,
} from "@couch-crawl/sim";
import { afterEach, describe, expect, it } from "vitest";
import { partyLines } from "../src/partyRows";
import {
  HelpProgress,
  PLIGHT_WORDS,
  bellSight,
  callText,
  plightCard,
  plightOf,
  type BellSight,
  type Sufferer,
} from "../src/plight";
import { keyMap } from "../src/keymap";
import { PLIGHT_ICONS, iconSvg } from "../src/plightIcons";
import { SoundWatcher, type SoundFrame } from "../src/soundEvents";

const hero = (slot: number, x: number, more: Partial<Sufferer> = {}): Sufferer => ({
  ...{ slot, x, y: 0, health: 50 },
  ...more,
});
const nameOf = (slot: number): string => ["Ada", "Bo", "Cy"][slot]!;
const card = (
  own: Sufferer,
  others: Sufferer[] = [],
  bell?: BellSight,
  left = 0,
  antidotes = { potion: true, cleric: false },
) => plightCard(own, [own, ...others], bell, left, () => 0.5, nameOf, antidotes);

afterEach(() => keyMap.reset());

describe("what is wrong with a hero", () => {
  it("has a word of its own, the bell before the rest, and none for the fallen", () => {
    const both = hero(0, 0, { ailment: Ailment.Burrs, slowed: true });
    expect(plightOf(both)).toBe("burrs");
    expect(plightOf(hero(0, 0, { slowed: true }))).toBe("slowed");
    expect(plightOf(hero(0, 0, { ailment: Ailment.Snuffed, health: 0 }))).toBeUndefined();
    const bell = { id: 1, slot: 0, x: 0, y: 0, fuse: 100, inside: 1, needed: 2 };
    expect(plightOf(both, bell)).toBe("bell");
    expect(new Set(Object.values(PLIGHT_WORDS)).size).toBe(6);
  });

  it("stands in the list of players in the place of the class", () => {
    const one = { slot: 0, heroClass: HeroClass.Cleric, health: 30, most: 60 };
    const row = (h: object) => partyLines([{ ...one, ...h }], [], 0, nameOf)[0]!;
    expect(row({ plight: "burrs" })).toMatchObject({ plight: "BURRS", role: "Cleric" });
    expect([row({}).plight, row({ plight: "burrs", health: 0 }).plight]).toEqual(["", ""]);
  });

  it("is what a call for help says", () => {
    expect(callText("snuffed", false)).toContain("lamp is out");
    const plain = [callText(undefined, true), callText("slowed", true)];
    expect(plain).toEqual(["Rescue needed!", "Rescue needed!"]);
    // Healing is asked for only of those who can heal.
    expect(callText("poisoned", true)).toBe("I am poisoned! Heal me!");
    expect(callText("poisoned", false)).toBe("Rescue needed!");
  });

  it("has a picture for each, no two of one shape", () => {
    const outlines = Object.values(PLIGHT_ICONS).map((shapes) => JSON.stringify(shapes[1]!.points));
    expect(new Set(outlines).size).toBe(6);
    expect(iconSvg("bell")).toMatch(/^<svg [^>]+>(<polygon [^>]+>)+<\/svg>$/);
  });
});

describe("the card over the skills", () => {
  it("tells the own ailment with the time left", () => {
    const ill = hero(0, 0, { ailment: Ailment.Burrs });
    const half = AILMENT_TICKS[Ailment.Burrs]! / 2;
    expect(card(ill, [], undefined, half)).toEqual({
      ...{ plight: "burrs", share: 0.5, text: "Burrs! Stand by a friend" },
    });
    const dark = card(hero(0, 0, { ailment: Ailment.Snuffed }));
    expect(dark?.text).toBe("Your lamp is out! Stand by a friend");
  });

  it("tells what to drink against poison, and that one walks backwards", () => {
    expect(card(hero(0, 0, { ailment: Ailment.Poisoned }))?.text).toBe("Poisoned! Drink (Q)");
    const cooling = (heroClass: number, cleric: boolean) =>
      card(hero(0, 0, { ailment: Ailment.Poisoned, heroClass }), [], undefined, 0, {
        ...{ potion: false, cleric },
      })?.text;
    expect(cooling(HeroClass.Warrior, true)).toBe("Poisoned! Find a Cleric");
    expect(cooling(HeroClass.Warrior, false)).toBe("Poisoned! It wears off");
    expect(cooling(HeroClass.Cleric, false)).toBe("Poisoned! Heal yourself (1)");
    // By the keys the player has chosen.
    keyMap.choose("potion", "KeyC");
    keyMap.choose("skill1", "KeyJ");
    expect(card(hero(0, 0, { ailment: Ailment.Poisoned }))?.text).toBe("Poisoned! Drink (C)");
    expect(cooling(HeroClass.Cleric, false)).toBe("Poisoned! Heal yourself (J)");
    const dizzy = card(hero(0, 0, { ailment: Ailment.Confused }));
    expect(dizzy?.text).toBe("Confused! You walk backwards");
    expect(card(hero(0, 0), [hero(1, 9, { ailment: Ailment.Confused })])?.text).toContain("Stand");
    // Only a Cleric can do something about a friend's poison.
    const ill = [hero(1, 9, { ailment: Ailment.Poisoned })];
    expect(card(hero(0, 0, { heroClass: HeroClass.Warrior }), ill)).toBeUndefined();
    const cleric = card(hero(0, 0, { heroClass: HeroClass.Cleric }), ill);
    expect(cleric).toEqual({ plight: "poisoned", text: "Heal Bo of the poison" });
  });

  it("tells whoever is near how to help, and nobody who is far, down or ill", () => {
    const friend = (x: number) => [hero(1, x, { ailment: Ailment.Burrs })];
    const help = { plight: "burrs", text: "Stand by Bo to help", share: 0.5 };
    expect(card(hero(0, 0), friend(149))).toEqual(help);
    expect(card(hero(0, 0), friend(151))).toBeUndefined();
    expect(card(hero(0, 0, { health: 0 }), friend(10))).toBeUndefined();
    const ill = card(hero(0, 0, { ailment: Ailment.Snuffed }), friend(10));
    expect(ill?.plight).toBe("snuffed");
  });

  it("puts the bell first, with how many are under it, and the moss last", () => {
    const bell = { id: 1, slot: 1, x: 100, y: 0, fuse: 90, inside: 3, needed: 2 };
    const ill = hero(0, 0, { ailment: Ailment.Burrs });
    expect(card(ill, [], bell)?.text).toBe("Get under the bell with Bo: 2 of 2");
    expect(card(ill, [], { ...bell, slot: 0, inside: 1 })?.text).toBe(
      "Bell on you! Call everybody in: 1 of 2",
    );
    const still = { ...bell, slot: 0, inside: 1, fuse: 60 };
    expect(card(ill, [], still)?.text).toBe("Stay in the ring! 1 of 2");
    expect(card(ill, [], { ...still, fuse: 61 })?.text).toContain("Bell on you!");
    expect(card(hero(0, 900), [], bell)).toBeUndefined();
    expect(card(hero(0, 0, { slowed: true }))).toEqual({
      ...{ plight: "slowed", text: "Slowed! It wears off" },
    });
  });
});

describe("the bell in sight", () => {
  it("counts who stands under it, the fallen excepted", () => {
    const shot = { id: 4, x: 0, y: 0, fuse: 100, kind: Marked.Bell, slot: 0 };
    const party = [0, BELL_RADIUS, BELL_RADIUS + 1, 5, 400].map((x, slot) =>
      hero(slot, x, slot === 3 ? { health: 0 } : {}),
    );
    expect(bellSight([shot], party)).toMatchObject({ slot: 0, inside: 2, needed: 2 });
    expect(bellSight([{ ...shot, kind: Marked.Smoke }], party)).toBeUndefined();
  });

  it("counts its own hero outside of the ring, too, and needs only those in the arena", () => {
    const shot = { id: 4, x: 0, y: 0, fuse: 30, kind: Marked.Bell, slot: 0 };
    const party = [hero(0, BELL_RADIUS + 2), hero(1, 0), ...[2, 3, 4].map((s) => hero(s, 900))];
    expect(bellSight([shot], party)).toMatchObject({ inside: 2, needed: 3 });
    const arena = { x: 0, y: 0, half: 300, bosses: [10] } as const;
    expect(bellSight([shot], party, arena)).toMatchObject({ inside: 2, needed: 2 });
  });
});

describe("the circle of help", () => {
  it("fills in a second and a half, empties when nobody is there, and starts anew", () => {
    const progress = new HelpProgress();
    const ill = (helped: boolean) => [hero(0, 0, { ailment: Ailment.Burrs, helped })];
    progress.update(ill(true), 750);
    expect(progress.of(0)).toBe(0.5);
    progress.update(ill(false), 375);
    expect(progress.of(0)).toBe(0.25);
    progress.update(ill(true), 5000);
    expect(progress.of(0)).toBe(1);
    progress.update([hero(0, 0)], 16);
    expect(progress.of(0)).toBe(0);
  });
});

describe("what one hears of it", () => {
  const start: SoundFrame = {
    ...{ floor: "a", ownSlot: 0, enemies: [], gold: 0, gear: 0 },
    ...{ exitOpen: false, cleared: false, over: false },
    heroes: [{ slot: 0, x: 0, y: 0, health: 100, most: 100, action: 0 }],
  };
  const heard = (before: Partial<SoundFrame>, after: Partial<SoundFrame>): string[] => {
    const watcher = new SoundWatcher();
    watcher.watch({ ...start, ...before });
    return watcher.watch({ ...start, ...after }).map((cue) => cue.name);
  };
  const own = (health: number, ailment: number) => ({
    heroes: [{ ...start.heroes[0]!, health, ailment }],
  });

  it("is a sound as each comes and as it goes, and no cry at every bite", () => {
    expect(heard(own(100, 0), own(100, Ailment.Burrs))).toEqual(["burrs"]);
    expect(heard(own(100, 0), own(100, Ailment.Snuffed))).toEqual(["snuffed"]);
    expect(heard(own(100, Ailment.Burrs), own(100, 0))).toEqual(["relief"]);
    expect(heard(own(100, Ailment.Burrs), own(97, Ailment.Burrs))).toEqual([]);
    expect(heard(own(100, 0), own(100, Ailment.Poisoned))).toEqual(["poisoned"]);
    expect(heard(own(100, 0), own(100, Ailment.Confused))).toEqual(["confused"]);
    expect(heard(own(100, Ailment.Poisoned), own(95, Ailment.Poisoned))).toEqual([]);
    expect(heard(own(100, Ailment.Confused), own(95, Ailment.Confused))).toEqual(["hurt"]);
    expect(heard(own(100, Ailment.Burrs), own(85, Ailment.Burrs))).toEqual(["hurt"]);
    // Falling is no relief.
    expect(heard(own(5, Ailment.Burrs), own(0, 0))).toEqual(["downed"]);
  });

  it("is the bell as it appears and as it falls, but not if its hero went down", () => {
    const bell = { id: 7, x: 0, y: 0, fuse: 180 };
    expect(heard({}, { bell })).toEqual(["bellWarn"]);
    expect(heard({ bell: { ...bell, fuse: 2 } }, {})).toEqual(["bellFall"]);
    expect(heard({ bell: { ...bell, fuse: 90 } }, {})).toEqual([]);
  });

  it("is an elite that shakes itself, in place of its windup and its blow", () => {
    const mud = { id: 1, type: EnemyType.Mudling, x: 0, y: 0, health: 1 };
    const at = (state: number) => ({ enemies: [{ ...mud, state }] });
    expect(heard(at(EnemyState.Walk), at(EnemyState.Cast))).toEqual(["shake"]);
    expect(heard(at(EnemyState.Cast), at(EnemyState.Recover))).toEqual([]);
  });
});
