import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  CLASSES,
  DOOR_REACH,
  EARLY_PRESS_TICKS,
  SHRINE_RADIUS,
  STAIR_RADIUS,
  TILE_SIZE,
  type HeroInput,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { TAP_TICKS } from "../src/input";
import { STRIKE_AIM_TICKS, type Target } from "../src/mouse";
import { MOST_HEALERS } from "../src/phoneChoice";
import {
  Drag,
  LOW,
  Stick,
  Thumbs,
  faceOf,
  fanPick,
  fanWays,
  kindOf,
  nearestTarget,
  useNear,
  useOf,
  type Sight,
  type Useful,
} from "../src/thumbs";
import { screenDirToWorld } from "../src/view";

const HERO = { x: 500, y: 500 };
const fiend = (id: number, dx: number, dy: number, radius = 10): Target => ({
  ...{ id, radius, x: HERO.x + dx, y: HERO.y + dy },
});
const sight = (heroClass: HeroClassValue, more: Partial<Sight> = {}): Sight => ({
  ...{ hero: HERO, heroClass, fiends: [], things: [], seen: () => true, turned: false },
  ...more,
});
const length = ({ stickX, stickY }: HeroInput): number => Math.hypot(stickX, stickY);
/** The stick pushed one ring this way on the screen. */
function push(thumbs: Thumbs, x: number, y: number): void {
  thumbs.stick.press({ x: 100, y: 200 }, 50);
  thumbs.stick.move({ x: 100 + 50 * x, y: 200 + 50 * y });
}
const { Warrior, Cleric, Ranger } = HeroClass;

describe("the stick", () => {
  it("stands where the thumb lands, and a thumb at rest does not walk", () => {
    const stick = new Stick();
    expect(stick.way).toBeUndefined();
    stick.press({ x: 80, y: 300 }, 50);
    expect(stick.base).toEqual({ x: 80, y: 300 });
    expect(stick.way).toBeUndefined();
    stick.move({ x: 86, y: 300 });
    expect(stick.way).toBeUndefined();
    stick.move({ x: 100, y: 300 });
    // At full speed at once: there is no walking slowly.
    expect(stick.way).toEqual({ x: 1, y: 0 });
    stick.release();
    expect(stick.way).toBeUndefined();
    expect(stick.base).toBeUndefined();
  });

  it("stays in its place for who wants it so", () => {
    const stick = new Stick();
    const rest = { x: 100, y: 300 };
    // Too far away: that is a tap on the room.
    expect(stick.press({ x: 200, y: 300 }, 50, rest)).toBe(false);
    expect(stick.base).toBeUndefined();
    expect(stick.press({ x: 140, y: 300 }, 50, rest)).toBe(true);
    expect(stick.base).toEqual(rest);
    expect(stick.way).toEqual({ x: 1, y: 0 });
    stick.move({ x: 400, y: 300 });
    expect(stick.base).toEqual(rest);
    expect(stick.knob).toEqual({ x: 1, y: 0 });
    stick.release();
    expect(stick.press({ x: 300, y: 300 }, 50)).toBe(true);
    expect(stick.base).toEqual({ x: 300, y: 300 });
  });

  it("comes along with a thumb that goes far, so that turning back is short", () => {
    const stick = new Stick();
    stick.press({ x: 80, y: 300 }, 50);
    stick.move({ x: 280, y: 300 });
    expect(stick.knob).toEqual({ x: 1, y: 0 });
    expect(280 - stick.base!.x).toBeLessThanOrEqual(65);
    stick.move({ x: 180, y: 300 });
    expect(stick.way!.x).toBe(-1);
  });
});

describe("a finger on the window of a skill", () => {
  const drag = (): Drag => new Drag({ x: 105, y: 100 }, { x: 100, y: 100 }, 31);

  it("is a tap as long as it stays there", () => {
    const finger = drag();
    finger.move({ x: 120, y: 110 });
    expect(finger.phase).toBe("held");
  });

  it("aims from the window to the finger, and cancels back over it", () => {
    const finger = drag();
    finger.move({ x: 160, y: 100 });
    expect(finger.phase).toBe("aimed");
    expect(finger.way).toEqual({ x: 1, y: 0 });
    finger.move({ x: 110, y: 100 });
    expect(finger.phase).toBe("back");
    finger.move({ x: 100, y: 40 });
    expect(finger.phase).toBe("aimed");
    expect(finger.way.y).toBe(-1);
  });

  it("does not aim if it landed at the edge and only rolls over it", () => {
    const finger = new Drag({ x: 129, y: 100 }, { x: 100, y: 100 }, 31);
    finger.move({ x: 135, y: 100 });
    expect(finger.phase).toBe("held");
  });
});

describe("whom an attack is for", () => {
  const all = [fiend(1, 40, 0), fiend(2, -60, 0), fiend(3, 0, 200)];
  const seen = (): boolean => true;

  it("is the nearest, and where the stick points if somebody is there", () => {
    expect(nearestTarget(HERO, undefined, all, 100, seen)?.id).toBe(1);
    expect(nearestTarget(HERO, { x: -1, y: 0 }, all, 100, seen)?.id).toBe(2);
    // Nobody there: then all round.
    expect(nearestTarget(HERO, { x: 0, y: -1 }, all, 100, seen)?.id).toBe(1);
  });

  it("is nobody out of reach or behind a wall", () => {
    expect(nearestTarget(HERO, undefined, all, 20, seen)).toBeUndefined();
    expect(nearestTarget(HERO, undefined, all, 100, (at) => at.x < 500)?.id).toBe(2);
  });

  it("stays the same until another is much nearer", () => {
    const pair = [fiend(1, 50, 0), fiend(2, 0, 60)];
    expect(nearestTarget(HERO, undefined, pair, 100, seen, 2)?.id).toBe(2);
    expect(nearestTarget(HERO, undefined, [fiend(1, 20, 0), pair[1]!], 100, seen, 2)?.id).toBe(1);
  });
});

describe("the attack button", () => {
  it.each([Warrior, Cleric, Ranger])("goes on while it is held (class %i)", (heroClass) => {
    const thumbs = new Thumbs();
    thumbs.attack(true);
    const at = sight(heroClass, { fiends: [fiend(7, 30, 0)] });
    for (let t = 0; t < 200; t++) {
      const input = thumbs.sample(at);
      expect(input.buttons & Button.Attack).toBeTruthy();
      expect([input.aimX, input.aimY]).toEqual([1, 0]);
    }
    expect(thumbs.target).toBe(7);
    thumbs.attack(false);
    for (let t = 0; t < STRIKE_AIM_TICKS; t++) thumbs.sample(at);
    expect(thumbs.sample(at)).toEqual({ stickX: 0, stickY: 0, buttons: 0 });
    expect(thumbs.target).toBeUndefined();
  });

  it("reaches the simulation from a short tap, which keeps its aim until it strikes", () => {
    const thumbs = new Thumbs();
    thumbs.attack(true);
    thumbs.attack(false);
    const at = sight(Ranger, { fiends: [fiend(7, 0, 150)] });
    const inputs = Array.from({ length: TAP_TICKS + 5 }, () => thumbs.sample(at));
    expect(inputs.filter((i) => i.buttons & Button.Attack)).toHaveLength(TAP_TICKS);
    expect(inputs.at(-1)).toMatchObject({ aimX: 0, aimY: 1 });
  });

  it("goes on until the last of several fingers is gone", () => {
    const thumbs = new Thumbs();
    const at = sight(Warrior, { fiends: [fiend(7, 30, 0)] });
    const attacks = (): boolean => {
      for (let t = 0; t < TAP_TICKS; t++) thumbs.sample(at);
      return (thumbs.sample(at).buttons & Button.Attack) > 0;
    };
    thumbs.attack(true);
    thumbs.attack(true);
    thumbs.attack(false);
    expect(attacks()).toBe(true);
    thumbs.attack(false);
    expect(attacks()).toBe(false);
    // Taken away while held: the next finger is the first again.
    thumbs.attack(true);
    thumbs.clear();
    thumbs.attack(true);
    thumbs.attack(false);
    expect(attacks()).toBe(false);
  });

  it("strikes the air the way the hero looks when nobody is there", () => {
    const thumbs = new Thumbs();
    thumbs.attack(true);
    expect(thumbs.sample(sight(Warrior))).toEqual({ stickX: 0, stickY: 0, buttons: Button.Attack });
  });

  it("walks and attacks at the same time", () => {
    const thumbs = new Thumbs();
    push(thumbs, 1, 0);
    thumbs.attack(true);
    const input = thumbs.sample(sight(Ranger, { fiends: [fiend(7, -100, 0)] }));
    const way = screenDirToWorld(1, 0);
    expect([input.stickX, input.stickY]).toEqual([way.x, way.y]);
    expect(input).toMatchObject({ aimX: -1, aimY: 0 });
    expect(input.buttons).toBe(Button.Attack);
  });

  it("takes a Warrior who stands still up to a fiend just out of reach", () => {
    const near = sight(Warrior, { fiends: [fiend(7, 0, 110)] });
    const thumbs = new Thumbs();
    thumbs.attack(true);
    expect(thumbs.sample(near)).toEqual({ stickX: 0, stickY: 1, buttons: 0 });
    // Confused, the simulation turns the stick round.
    expect(thumbs.sample({ ...near, turned: true })).toMatchObject({ stickX: -0, stickY: -1 });
    // Not across the room, and not against the stick.
    const far = thumbs.sample(sight(Warrior, { fiends: [fiend(7, 0, 300)] }));
    expect(length(far)).toBe(0);
    push(thumbs, 0, -1);
    expect(thumbs.sample(near).stickY).toBeLessThan(0);
  });

  it("breaks barrels only when no fiend is in reach", () => {
    const thumbs = new Thumbs();
    thumbs.attack(true);
    const things = [fiend(-1, 20, 0)];
    expect(thumbs.sample(sight(Ranger, { things }))).toMatchObject({ aimX: 1, aimY: 0 });
    const both = sight(Ranger, { things, fiends: [fiend(7, 0, 200)] });
    expect(thumbs.sample(both)).toMatchObject({ aimX: 0, aimY: 1 });
  });
});

describe("the skills", () => {
  it("are of three kinds, for every class", () => {
    const kinds = (heroClass: HeroClassValue): string[] =>
      [0, 1, 2, 3, 4].map((skill) => kindOf(heroClass, skill));
    expect(kinds(Warrior)).toEqual(["round", "way", "round", "round", "round"]);
    expect(kinds(Cleric)).toEqual(["friend", "friend", "round", "round", "round"]);
    expect(kinds(Ranger)).toEqual(["way", "way", "round", "way", "way"]);
    // One for whoever comes later too.
    for (const heroClass of Object.keys(CLASSES))
      expect(kinds(Number(heroClass) as HeroClassValue)).toHaveLength(5);
  });

  it("for a friend are for oneself where there is none", () => {
    expect([0, 1, 2].map((skill) => useOf(Cleric, skill, 0))).toEqual(["round", "round", "round"]);
    expect([0, 1, 2].map((skill) => useOf(Cleric, skill, 1))).toEqual([
      ...["friend", "friend", "round"],
    ]);
    expect(useOf(Ranger, 0, 0)).toBe("way");
  });

  it("aim by themselves when tapped, and by hand when slid", () => {
    const at = sight(Ranger, { fiends: [fiend(7, 0, 150)] });
    const thumbs = new Thumbs();
    thumbs.use(0);
    expect(thumbs.sample(at)).toMatchObject({ aimX: 0, aimY: 1, buttons: Button.Skill1 });
    thumbs.use(1, { way: { x: 1, y: 0 } });
    const way = screenDirToWorld(1, 0);
    const input = thumbs.sample(at);
    expect(input.aimX).toBeCloseTo(way.x);
    expect(input.aimY).toBeCloseTo(way.y);
    expect(input.buttons & Button.Skill2).toBeTruthy();
  });

  it("keep their aim as long as the simulation keeps the press", () => {
    const thumbs = new Thumbs();
    thumbs.attack(true);
    thumbs.use(0, { way: { x: 1, y: 0 } });
    const at = sight(Ranger, { fiends: [fiend(7, 0, 150)] });
    const inputs = Array.from({ length: EARLY_PRESS_TICKS + 1 }, () => thumbs.sample(at));
    expect(inputs.filter((i) => i.buttons & Button.Skill1)).toHaveLength(TAP_TICKS);
    // The attack that goes on meanwhile does not take the aim away.
    expect(inputs[EARLY_PRESS_TICKS - 1]!.aimX).toBeGreaterThan(0.5);
    expect(inputs[EARLY_PRESS_TICKS]!.aimX).toBe(0);
  });

  it("heal the friend that was chosen, or let the simulation choose", () => {
    const thumbs = new Thumbs();
    thumbs.use(0, { friend: 2 });
    expect(thumbs.sample(sight(Cleric))).toEqual({
      ...{ stickX: 0, stickY: 0, buttons: Button.Skill1, target: 2 },
    });
    thumbs.clear();
    thumbs.use(0);
    expect(thumbs.sample(sight(Cleric)).target).toBeUndefined();
  });

  it("go together with walking, attacking, dodging and the potion", () => {
    const thumbs = new Thumbs();
    push(thumbs, 0, 1);
    thumbs.attack(true);
    thumbs.tap(Button.Dodge);
    thumbs.tap(Button.Potion);
    thumbs.use(2);
    const input = thumbs.sample(sight(Warrior, { fiends: [fiend(7, 20, 0)] }));
    const { Attack, Dodge, Potion, Skill3 } = Button;
    expect(input.buttons).toBe(Attack | Dodge | Potion | Skill3);
    expect(length(input)).toBeCloseTo(1);
    thumbs.clear();
    expect(thumbs.sample(sight(Warrior))).toEqual({ stickX: 0, stickY: 0, buttons: 0 });
  });
});

describe("the button with words", () => {
  const nothing: Useful = { shrines: [], people: [], doors: [], bodies: [] };
  const off = (x: number) => ({ x: HERO.x + x, y: HERO.y });
  const door = (x: number, open: boolean) => ({ ...off(x), open, cells: [off(x)] });

  it("is there only for what the simulation would use from here", () => {
    expect(useNear(HERO, nothing)).toBeUndefined();
    expect(useNear(HERO, { ...nothing, down: off(STAIR_RADIUS) })).toBe("down");
    expect(useNear(HERO, { ...nothing, down: off(STAIR_RADIUS + 1) })).toBeUndefined();
    expect(useNear(HERO, { ...nothing, up: off(10) })).toBe("up");
    expect(useNear(HERO, { ...nothing, shrines: [off(SHRINE_RADIUS)] })).toBe("shrine");
    expect(useNear(HERO, { ...nothing, shrines: [off(SHRINE_RADIUS + 1)] })).toBeUndefined();
    expect(useNear(HERO, { ...nothing, people: [{ ...off(30), reach: 48 }] })).toBe("talk");
    expect(useNear(HERO, { ...nothing, doors: [door(DOOR_REACH, false)] })).toBe("open");
    expect(useNear(HERO, { ...nothing, doors: [door(DOOR_REACH + 1, false)] })).toBeUndefined();
  });

  it("says the most important of several, and of doors the nearest", () => {
    const doors = [door(40, false), door(-30, true)];
    expect(useNear(HERO, { ...nothing, doors })).toBe("shut");
    expect(useNear(HERO, { ...nothing, doors, shrines: [off(20)], down: off(30) })).toBe("down");
  });

  it("buys the floorkeeper's map, but not where the stairs or a shrine are in reach", () => {
    const beside = { ...nothing, map: "map" as const };
    expect(useNear(HERO, beside)).toBe("map");
    expect(useNear(HERO, { ...beside, down: off(30) })).toBe("down");
    expect(useNear(HERO, { ...beside, shrines: [off(20)] })).toBe("shrine");
    expect(useNear(HERO, { ...nothing, map: "nextMap" })).toBe("nextMap");
    expect(useNear(HERO, { ...nothing, map: undefined })).toBeUndefined();
  });

  it("does not offer to shut a door somebody stands in", () => {
    const doors = [door(40, true)];
    const at = (x: number) => ({ ...off(x), radius: 12 });
    expect(useNear(HERO, { ...nothing, doors, bodies: [at(40)] })).toBeUndefined();
    const beside = 40 - TILE_SIZE / 2 - 13;
    expect(useNear(HERO, { ...nothing, doors, bodies: [at(beside)] })).toBe("shut");
  });
});

describe("the faces of the healers", () => {
  const healer = { slot: 2, heroClass: Cleric, x: 500, y: 600, health: 40, most: 60 };

  it("say how somebody is, in numbers once it matters", () => {
    expect(faceOf(healer, HERO)).toMatchObject({ note: "", low: false, healable: true });
    expect(faceOf({ ...healer, health: 20 }, HERO)).toMatchObject({ note: "20", low: true });
    expect(20 / 60).toBeLessThanOrEqual(LOW);
    const down = faceOf({ ...healer, health: 0 }, HERO);
    expect(down).toMatchObject({ note: "Down", down: true, low: false, healable: false });
  });

  it("can be healed when hurt or ill, and in reach of a Mend", () => {
    const well = { ...healer, health: 60 };
    expect(faceOf(well, HERO).healable).toBe(false);
    expect(faceOf(well, HERO, { treatable: true, plight: "Burrs" })).toMatchObject({
      ...{ healable: true, note: "Burrs" },
    });
    const { range } = CLASSES[Cleric].skills[0];
    expect(faceOf({ ...healer, y: 500 + range + 1 }, HERO).healable).toBe(false);
  });

  const parties = Array.from({ length: MOST_HEALERS }, (_, i) => i + 1);
  it.each(parties)("fan out apart from each other, %i of them", (count) => {
    for (const left of [false, true]) {
      const ways = fanWays(count, left);
      expect(ways).toHaveLength(count);
      ways.forEach((way, i) => {
        expect(Math.hypot(way.x, way.y)).toBeCloseTo(1);
        expect(fanPick(way, ways)).toBe(i);
        for (const other of ways.slice(i + 1))
          expect(Math.hypot(way.x - other.x, way.y - other.y)).toBeGreaterThan(0.6);
      });
    }
  });

  it("are not meant by a finger that goes elsewhere", () => {
    expect(fanPick({ x: 0, y: 1 }, fanWays(3, false))).toBe(-1);
    // Mirrored for the left hand.
    const [right, left] = [fanWays(2, false), fanWays(2, true)];
    expect(left.map((way) => -way.x)).toEqual(right.map((way) => way.x));
  });
});

describe("without automatic aim", () => {
  const looks = { x: 0, y: -1 };
  const free = (): Thumbs => {
    const thumbs = new Thumbs();
    thumbs.finds = false;
    return thumbs;
  };

  it("an attack goes where the stick points, or else where the hero looks", () => {
    const thumbs = free();
    const near = sight(Warrior, { fiends: [fiend(1, 30, 0)], looks });
    thumbs.attack(true);
    expect(thumbs.sample(near)).toMatchObject({ aimX: 0, aimY: -1, buttons: Button.Attack });
    expect(thumbs.target).toBeUndefined();
    push(thumbs, 0, 1);
    const down = screenDirToWorld(0, 1);
    const input = thumbs.sample(near);
    expect(input.aimX).toBeCloseTo(down.x);
    expect(input.aimY).toBeCloseTo(down.y);
  });

  it("nobody steps up to a fiend out of reach", () => {
    const thumbs = free();
    thumbs.attack(true);
    const far = sight(Warrior, {
      fiends: [fiend(1, CLASSES[Warrior].attack.range + 40, 0)],
      looks,
    });
    expect(length(thumbs.sample(far))).toBe(0);
  });

  it("a tapped skill goes the same way, one aimed by hand where it is aimed", () => {
    const thumbs = free();
    const near = sight(Ranger, { fiends: [fiend(1, 30, 0)], looks });
    thumbs.use(0);
    expect(thumbs.sample(near)).toMatchObject({ aimX: 0, aimY: -1 });
    const way = screenDirToWorld(1, 0);
    thumbs.use(0, { way: { x: 1, y: 0 } });
    expect(thumbs.sample(near).aimX).toBeCloseTo(way.x);
  });
});

it("walks by the stick of a controller, but a thumb goes first", () => {
  const thumbs = new Thumbs();
  thumbs.padWay = { x: 1, y: 0 };
  const right = screenDirToWorld(1, 0);
  expect(thumbs.sample(sight(Warrior)).stickX).toBeCloseTo(right.x);
  push(thumbs, 0, 1);
  expect(thumbs.sample(sight(Warrior)).stickX).toBeCloseTo(screenDirToWorld(0, 1).x);
  thumbs.clear();
  expect(length(thumbs.sample(sight(Warrior)))).toBe(0);
});
