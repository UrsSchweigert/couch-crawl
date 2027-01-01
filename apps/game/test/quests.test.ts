import { describe, expect, it } from "vitest";
import { NO_QUESTS, type QuestState } from "@couch-crawl/protocol";
import {
  FIRST_KEY,
  QUESTS,
  Quest,
  STAFF,
  addHero,
  createWorld,
  generateFloor,
  isPair,
  nodeOf,
  placeKeys,
  questSpots,
  questState,
  type Point,
  type QuestSpot,
  type Room,
} from "@couch-crawl/sim";
import { STORY } from "../src/storyText";
import { MouseControl } from "../src/mouse";
import { MARK_SHAPES } from "../src/questMarks";
import {
  NewsQueue,
  QuestNews,
  cardLine,
  favoured,
  giftLine,
  nearLine,
  nextStep,
  openSpots,
  questPlaces,
  readsLocks,
  thingName,
  trackerLines,
  unfinished,
  type QuestSight,
} from "../src/questText";

import { DeedBox, LATE_MS, deedMs, type Deed } from "../src/questDeeds";
import { QUEST_WORDS, favours } from "../src/questWords";
import { litFrame, nameUp, staffFrame, staffFrames, strandFrame } from "../src/staffLooks";

const { marks: MARKS, nothingHere: NOTHING_HERE, notFound: NOT_FOUND } = QUEST_WORDS;
const { askOthers: ASK_OTHERS, keyFirst: KEY_FIRST } = QUEST_WORDS;
const KEY_NOTE = QUEST_WORDS.news.taken;
/** Every line by a thing of the King's Staff. */
const FAVOUR_TEXTS = favours().flatMap(({ steps }) =>
  steps.flatMap(({ near, alone = near }) => [near, alone]),
);

const RUN = 40;
const floors = Array.from({ length: 10 }, (_, level) => generateFloor(RUN + level, level));
const floor = (level: number): Room => floors[level]!;
const LYING = Array.from({ length: 12 }, () => -1);
const both: QuestState = { ...NO_QUESTS, active: 3, keyHolder: LYING };
const holding = (...slots: (number | undefined)[]): number[] => LYING.map((k, i) => slots[i] ?? k);
const { marks } = placeKeys(RUN, 0);
const name = (key: number): string => MARKS[marks[key]!]!;

function sight(level: number, quest: Partial<QuestState>, at?: Point, able = [0, 1]): QuestSight {
  const room = floor(level);
  const { x, y } = at ?? room.spawn;
  return {
    room,
    quest: { ...both, ...quest },
    own: { slot: 0, x, y },
    able,
    places: [],
    beaten: 0,
  };
}
const spotsOf = (level: number, kind: string): QuestSpot[] =>
  questSpots(floor(level)).filter((s) => nodeOf(s).kind === kind);
const place = ({ x, y }: Point): Point => ({ x, y });

describe("the lines under the goal", () => {
  it("count what is done, for the quests that are on", () => {
    expect(trackerLines(sight(1, { active: 0 }))).toEqual([]);
    const quest = { done: [0b11, 0b1, 0, 0, 0, 0] as QuestState["done"], cageKeys: 4 };
    expect(trackerLines(sight(2, { ...quest, active: 1 }))).toEqual([
      { quest: 0, text: "Free the Fifty: 5 of 50 · keys 4" },
    ]);
    expect(trackerLines(sight(2, quest)).map((l) => l.text)).toEqual([
      "Free the Fifty: 5 of 50 · keys 4",
      "Sealed Doors: 1 of 3 · you hold: nothing",
    ]);
  });

  it("name the own key, and the marks wanted once the merchant has told them", () => {
    const quest = { active: 2, keyHolder: holding(1, undefined, 0) };
    const said = (level: number, more = {}): string =>
      trackerLines(sight(level, { ...quest, ...more }))[0]!.text;
    expect(said(3)).toBe(`Sealed Doors: 0 of 3 · you hold: ${name(2)} (floor 2)`);
    expect(said(2)).toBe(`Sealed Doors: 0 of 3 · you hold: ${name(2)}`);
    // In the next place it is still for the last one's door.
    expect(said(4)).toContain(`${name(2)} (floor 2)`);
    expect(said(1, { rubbed: 1 })).toContain(`wanted: ${name(0)} and ${name(1)}`);
    expect(said(4, { rubbed: 1 })).not.toContain("wanted");
    expect(said(9, { done: [0, 7, 0, 0, 0, 0], keyHolder: LYING.map(() => -2) })).toBe(
      "Sealed Doors: 3 of 3",
    );
  });
});

describe("a click on such a line", () => {
  const [plain, winched, winch] = spotsOf(3, "cage") as [QuestSpot, QuestSpot, QuestSpot];

  it("leads to a cage, or first to its winch, once there is a key", () => {
    const next = (quest: Partial<QuestState>, at: Point): unknown =>
      nextStep(sight(3, quest, at), Quest.Fifty);
    expect(next({}, plain)).toBe(KEY_FIRST);
    expect(next({ cageKeys: 1 }, plain)).toMatchObject(place(plain));
    expect(next({ cageKeys: 1 }, winched)).toMatchObject(place(winch));
    const turned: QuestState["turned"] = [[0, winched.node, 1, 5]];
    expect(next({ cageKeys: 1, turned }, winch)).toMatchObject(place(winched));
    expect(next({ cageKeys: 1, done: [0b110000, 0, 0, 0, 0, 0] }, plain)).toBe(NOTHING_HERE);
  });

  it("shows the way to nothing that the party has not found while the map is silent", () => {
    const keyed = sight(3, { cageKeys: 1 }, plain);
    expect(nextStep(keyed, Quest.Fifty, () => false)).toBe(NOT_FOUND);
    const onlyWinched = (at: Point): boolean => at.x === winch.x && at.y === winch.y;
    expect(nextStep(sight(3, { cageKeys: 1 }, winched), Quest.Fifty, onlyWinched)).toMatchObject(
      place(winch),
    );
    expect(nextStep(sight(2, {}), Quest.Doors, () => false)).toBe(NOT_FOUND);
    expect(nextStep(sight(2, { keyHolder: holding(0) }), Quest.Doors, () => false)).toBe(NOT_FOUND);
  });

  it("leads to a key, and with the right one to its lock", () => {
    const [left, right] = spotsOf(2, "door") as [QuestSpot, QuestSpot];
    const keys = spotsOf(2, "key");
    const next = (quest: Partial<QuestState>, able?: number[]): unknown =>
      nextStep(sight(2, quest, undefined, able), Quest.Doors);
    expect(keys.map(place)).toContainEqual(place(next({}) as Point));
    expect(next({ keyHolder: holding(0) })).toMatchObject(place(left));
    expect(next({ keyHolder: holding(1, 0) })).toMatchObject(place(right));
    // A key that does not fit is not swapped for the next one and back.
    const wrong = holding(undefined, undefined, 0);
    expect(next({ keyHolder: wrong })).toBe(ASK_OTHERS);
    expect(nextStep(sight(3, { keyHolder: wrong }), Quest.Doors)).toContain("on floor 2");
    // Nothing lies here any more: go and read a lock.
    const none = Array.from({ length: 12 }, (_, i) => (i < 4 ? 1 : -1));
    expect([left, right].map(place)).toContainEqual(place(next({ keyHolder: none }) as Point));
    // Alone: both keys, then one lock after the other.
    expect(next({ keyHolder: holding(0, 0) }, [0])).toMatchObject(place(left));
    const turned: QuestState["turned"] = [[1, 0, 0, 10]];
    expect(next({ keyHolder: holding(0, 0), turned }, [0])).toMatchObject(place(right));
    expect(next({ done: [0, 1, 0, 0, 0, 0], keyHolder: holding(-2, -2, -2, -2) })).toBe(
      NOTHING_HERE,
    );
  });

  it("walks there, around walls, and forgets what was clicked before", () => {
    const room = floor(3);
    const mouse = new MouseControl();
    mouse.leftPress({ x: 1, y: 1 }, []);
    mouse.walkTo(plain);
    const still = { stickX: 0, stickY: 0, buttons: 0 };
    const input = mouse.input(still, room.spawn, [], room);
    expect(mouse.destination).toMatchObject(place(plain));
    expect(Math.hypot(input.stickX, input.stickY)).toBeCloseTo(1);
    mouse.input({ ...still, stickX: 1 }, room.spawn, [], room);
    expect(mouse.destination).toBeUndefined();
  });
});

describe("the line by a thing", () => {
  const said = (
    level: number,
    quest: Partial<QuestState>,
    at: Point,
    able?: number[],
  ): string | undefined => nearLine(sight(level, quest, at, able))?.text;

  it("says how a cage is opened", () => {
    const [plain, winched, winch] = spotsOf(3, "cage") as [QuestSpot, QuestSpot, QuestSpot];
    expect(said(3, {}, plain)).toBe("Locked. A big fiend has the key.");
    expect(said(3, { cageKeys: 1 }, plain)).toBe("Stand by the cage to unlock it.");
    for (const at of [winched, winch]) {
      expect(said(3, { cageKeys: 1 }, at)).toBe("One holds the winch, another opens the cage.");
      expect(said(3, { cageKeys: 1 }, at, [0])).toBe("Turn the winch, then run to the cage.");
    }
    expect(said(3, { cageKeys: 1, done: [0b110000, 0, 0, 0, 0, 0] }, plain)).toBeUndefined();
    expect(said(3, { cageKeys: 1 }, { x: -500, y: -500 })).toBeUndefined();
  });

  it("lets one read a lock and another turn it", () => {
    const [left] = spotsOf(2, "door") as [QuestSpot];
    expect(said(2, {}, left)).toBe(`This lock wants the ${name(0)} key. Tell the others!`);
    expect(said(2, {}, left, [0])).toBe(`This lock wants the ${name(0)} key.`);
    const wrong = `Your ${name(2)} key does not fit this lock.`;
    expect(said(2, { keyHolder: holding(1, undefined, 0) }, left)).toBe(wrong);
    expect(said(2, { keyHolder: holding(0) }, left)).toBe("It fits! Now both locks at once.");
    expect(said(2, { keyHolder: holding(0, 0) }, left, [0])).toContain("ten seconds");
    expect(said(2, { keyHolder: holding(0) }, left, [0])).toContain("find the key for the other");
  });

  it("shows the marks on the locks to those with no key to this door, or to all if need be", () => {
    const reads = (quest: Partial<QuestState>, able?: number[]): boolean =>
      readsLocks(sight(2, quest, undefined, able));
    expect(reads({})).toBe(true);
    expect(reads({ keyHolder: holding(0) })).toBe(false);
    expect(reads({ keyHolder: holding(1) })).toBe(true);
    expect(reads({ keyHolder: holding(0, 1) })).toBe(true);
    expect(reads({ keyHolder: holding(0) }, [0])).toBe(true);
    expect(reads({ keyHolder: holding(0), rubbed: 1 })).toBe(true);
    // A key to the next place's door.
    expect(reads({ keyHolder: holding(undefined, undefined, undefined, undefined, 0) })).toBe(true);
  });
});

describe("news of the quests", () => {
  const texts = (news: QuestNews, s: QuestSight): string[] => news.update(s).map((n) => n.text);

  it("begins with what the quests are, once a run, and again after a restart", () => {
    const news = new QuestNews();
    expect(texts(news, sight(0, { active: 0, keyHolder: [] }))).toEqual([]);
    const start = texts(news, sight(0, {}));
    expect(start).toHaveLength(2);
    expect(start[0]).toContain("fifty townsfolk");
    expect(start[1]).toContain("three old doors");
    expect(texts(news, sight(0, {}))).toEqual([]);
    expect(texts(news, sight(1, {}))).toEqual([]);
    expect(texts(news, sight(2, {}))).toEqual(["A sealed door is on this floor."]);
    expect(texts(news, sight(2, { done: [1, 0, 0, 0, 0, 0] }))).toHaveLength(1);
    expect(texts(news, sight(2, {}))).toHaveLength(2);
    expect(texts(news, sight(3, { done: [0, 1, 0, 0, 0, 0] }))).toHaveLength(1);
    expect(texts(news, sight(2, { done: [0, 1, 0, 0, 0, 0] }))).toEqual([]);
  });

  it("tells of keys, cages and doors", () => {
    const news = new QuestNews();
    texts(news, sight(1, {}));
    const now = (quest: Partial<QuestState>): string[] => texts(news, sight(1, quest));
    expect(now({ cageKeys: 2 })).toEqual(["A cage key! You have 2. Each opens one cage."]);
    expect(now({ cageKeys: 1, done: [1, 0, 0, 0, 0, 0] })).toEqual([
      "Thank you! 2 of 50 are free. They leave gold at the next camp.",
    ]);
    const all = 2 ** 18 - 1;
    expect(now({ done: [all, 0, 0, 0, 0, 0] })[0]).toContain("All fifty are home");
    expect(now({ done: [all, 1, 0, 0, 0, 0] })[0]).toContain("The door swings open");
    now({ done: [all, 3, 0, 0, 0, 0] });
    expect(now({ done: [all, 7, 0, 0, 0, 0] })[0]).toContain("All three doors");
  });

  it("tells a player which key is the own, and the others once that somebody has one", () => {
    const news = new QuestNews();
    texts(news, sight(1, {}));
    const now = (...slots: (number | undefined)[]): string[] =>
      texts(news, sight(1, { keyHolder: holding(...slots) }));
    expect(now(1)).toEqual([KEY_NOTE]);
    expect(now()).toEqual([]);
    expect(now(1)).toEqual([]);
    expect(now(1, 0)).toEqual([`You have the ${name(1)} key.`]);
    expect(now(1, undefined, 0)).toEqual([
      `The ${name(1)} key is back where it lay.`,
      `You have the ${name(2)} key.`,
    ]);
  });

  it("come one at a time, the latest of a kind, and wait while something is in the way", () => {
    const queue = new NewsQueue();
    queue.add({ kind: "doors", text: "a" });
    queue.add({ kind: "keys", text: "1" });
    queue.add({ kind: "keys", text: "2" });
    expect(queue.now(16)).toBe("a");
    for (let i = 0; i < 9; i++) expect(queue.now(0)).toBe("a");
    expect(queue.now(2900)).toBe("a");
    expect(queue.now(200)).toBe("2");
    expect(queue.now(3100)).toBe("");
  });

  it("tell what happens before what the quests are, and nothing that is long past", () => {
    const queue = new NewsQueue();
    queue.add({ kind: "start", text: "long ".repeat(30) });
    queue.now(16);
    queue.add({ kind: "start", text: "second" });
    queue.add({ kind: "keys", text: "past" });
    queue.now(8000);
    queue.add({ kind: "cages", text: "fresh" });
    expect(queue.now(1100)).toBe("fresh");
    expect(queue.now(3100)).toBe("second");
    expect(queue.now(3100)).toBe("");
  });

  it("say what the freed have left", () => {
    expect(giftLine(0)).toBe("");
    expect(giftLine(20)).toBe("Freed friends left 20 gold by the fire.");
  });
});

describe("what is marked", () => {
  it("is everything still of use, and the packs that have keys", () => {
    const room = floor(2);
    const active = both.active | STAFF;
    const elites = room.packs.flatMap((p, i) => (p.elite ? [i] : []));
    const places = questPlaces(sight(2, { active, elitesAhead: elites }), true);
    expect(places.filter((p) => p.elite)).toHaveLength(elites.length);
    expect(places).toHaveLength(questSpots(room).length + elites.length);
    const taken = spotsOf(2, "key")[0]!;
    const keyHolder = LYING.map((k, i) => (i === taken.node - FIRST_KEY ? 3 : k));
    expect(openSpots(sight(2, { active, keyHolder }))).toHaveLength(questSpots(room).length - 1);
    expect(openSpots(sight(2, { active: 0 }))).toEqual([]);
    const told = questPlaces(sight(2, { rubbed: 1 }), true);
    expect(told.length).toBeLessThanOrEqual(questSpots(room).length);
  });

  it("is what is done from the moment it is, and what is not only once the map tells", () => {
    const [plain, winched] = spotsOf(2, "cage").filter(({ part }) => part === 0);
    const cage = (told: boolean, done: number) =>
      questPlaces(sight(2, { active: 1 << Quest.Fifty, done: [done, 0, 0, 0, 0, 0] }), told);
    expect(cage(false, 0)).toEqual([]);
    const tick = { x: plain!.x, y: plain!.y, done: true };
    expect(cage(false, 1 << plain!.node)).toEqual([tick]);
    // The winch has a ring of its own while there is something to do, but one tick is enough.
    const both = (1 << plain!.node) | (1 << winched!.node);
    expect(cage(false, both)).toHaveLength(2);
    const some = cage(true, 1 << plain!.node);
    expect(some[0]).toEqual(tick);
    expect(some.slice(1).map((p) => p.done)).toEqual([undefined, undefined]);
  });

  it("matches what the simulation tells", () => {
    const world = createWorld(RUN, floor(2));
    world.quests = 3 | STAFF;
    addHero(world, 0);
    const s: QuestSight = {
      room: world.room,
      quest: questState(world),
      own: world.heroes[0],
      able: [0],
      places: [],
      beaten: 0,
    };
    expect(openSpots(s)).toHaveLength(questSpots(world.room).length);
    // The favour of the boss ahead, and the King's.
    expect(trackerLines(s)).toHaveLength(4);
  });

  it("has a shape for every mark, inside its sign", () => {
    expect(MARK_SHAPES).toHaveLength(MARKS.length);
    for (const { fill, cut } of MARK_SHAPES) {
      expect(fill.length).toBeGreaterThan(0);
      for (const p of [...fill, ...cut].flat()) {
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThanOrEqual(1.3);
      }
    }
  });
});

describe("the King's Staff", () => {
  const staff = (level: number, done: number, more: Partial<QuestSight> = {}): QuestSight => ({
    ...sight(level, { active: 1 << Quest.Afternoons, done: [0, 0, done, 0, 0, 0] }),
    ...more,
  });
  const line = (at: QuestSight): string | undefined => trackerLines(at)[0]?.text;
  const steps = (level: number): QuestSpot[] =>
    questSpots(floor(level)).filter((s) => s.quest === Quest.Afternoons);
  const by = (level: number, done: number, spot: Point, able = [0, 1]): QuestSight =>
    staff(level, done, { own: { slot: 0, ...place(spot) }, able });

  it("has one line, which names the next step, and none once the boss has fallen", () => {
    expect(line(staff(0, 0))).toBe("Afternoons Off: 0 of 3 · next: the duty roster, floor 1");
    expect(line(staff(1, 1))).toBe("Afternoons Off: 1 of 3 · next: the practice bells, floor 2");
    // Nobody is sent back up without need.
    expect(line(staff(2, 0))).toContain("next: the practice bells, floor 2");
    expect(line(staff(3, 1))).toContain("next: the great sock, floor 3");
    expect(line(staff(3, 0))).toContain("next: the practice bells, floor 2");
    expect(line(staff(3, 0b101))).toBe("Afternoons Off: done, he wears the sock");
    expect(line(staff(3, 1, { beaten: 1 }))).toBeUndefined();
    expect(openSpots(staff(3, 1, { beaten: 1 }))).toEqual([]);
    // Too late is not done: the sock stays half knitted.
    const late = staff(3, 1, { beaten: 1 });
    expect(steps(3).map((spot) => unfinished(late.quest, spot))).toEqual([true, true]);
    expect(trackerLines(sight(1, {}))).toHaveLength(2);
  });

  it("leads to the thing to stand at, or names the floor", () => {
    const [bells, rope] = steps(2) as [QuestSpot, QuestSpot];
    const next = (at: QuestSight): unknown => nextStep(at, Quest.Afternoons);
    expect(next(by(2, 1, bells))).toMatchObject(place(rope));
    const held = by(2, 1, rope);
    held.quest.turned = [[Quest.Afternoons, 1, 1, 10]];
    expect(next(held)).toMatchObject(place(bells));
    expect(next(staff(1, 1))).toBe("Next: the practice bells, on floor 2.");
    expect(next(staff(3, 0))).toBe("Next: the practice bells, on floor 2.");
    expect(next(staff(3, 0b111))).toBe(NOTHING_HERE);
    expect(next(staff(3, 1, { beaten: 1 }))).toBe(NOTHING_HERE);
  });

  it("says by each thing what to do", () => {
    const near = (level: number, done: number, able?: number[]): string | undefined =>
      nearLine(by(level, done, steps(level)[0]!, able))?.text;
    expect(near(1, 0)).toBe("A duty roster. Stand here to read it.");
    expect(near(2, 0)).toBe("One pulls the big rope, another the little ones.");
    expect(near(2, 0, [0])).toBe("Pull the big rope, then run to the little ones.");
    expect(near(3, 0)).toBe("First one of the steps on the floors above.");
    expect(near(3, 1)).toContain("One holds the wool");
    expect(near(3, 0b101)).toBeUndefined();
    expect([1, 2, 3].flatMap((level) => steps(level).map(thingName))).toEqual([
      "Duty roster",
      "Little bells",
      "Big rope",
      "Needles",
      "Wool",
    ]);
  });

  it("begins with a line, tells what each step says, and shows his attacks after the bells", () => {
    const news = new QuestNews();
    const start = news.update(staff(1, 0));
    expect(start.map((n) => n.kind)).toEqual(["start"]);
    expect(start[0]!.text).toContain("The King's Staff");
    const told = [0b001, 0b011, 0b111].flatMap((done, i) => news.update(staff(i + 1, done)));
    expect(told.map((n) => n.text.slice(0, 12))).toEqual([
      "Your team re",
      "Your team ra",
      "Your team kn",
    ]);
    expect(told.map((n) => n.demo)).toEqual([
      undefined,
      { quest: Quest.Afternoons, node: 1 },
      undefined,
    ]);
    for (const { text } of [...start, ...told]) expect(text.length).toBeLessThanOrEqual(200);
    expect(news.update(staff(3, 0b111))).toEqual([]);
    // A new run: it is all to be done again.
    expect(news.update(staff(1, 0)).map((n) => n.kind)).toEqual(["start"]);
    // Whoever joins later is not told what was done before.
    expect(new QuestNews().update(staff(2, 0b011)).map((n) => n.kind)).toEqual(["start"]);
  });

  it("has its boss say something else once the favour is done", () => {
    const state = (done: number): QuestState => staff(3, done).quest;
    expect([0, 0b011, 0b101].map((done) => favoured(state(done), 3))).toEqual([false, false, true]);
    expect([1, 6, 9, 10].map((level) => favoured(state(0b111), level))).not.toContain(true);
    expect(favoured({ ...state(0b111), active: 3 }, 3)).toBe(false);
    expect(STORY.clapperSock.speaker).toBe(STORY.clapper.speaker);
  });
});

describe("the other favours of the King's Staff", () => {
  type Done = QuestState["done"];
  const FLOORS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const done = (table = 0, race = 0, card = 0): Done => [0, 0, 0, table, race, card];
  const staff = (level: number, masks: Done, more: Partial<QuestSight> = {}): QuestSight => ({
    ...sight(level, { active: STAFF, done: masks }),
    ...{ beaten: Math.floor((level - 1) / 3), ...more },
  });
  const spot = (level: number, quest: number, part = 0): QuestSpot =>
    questSpots(floor(level)).find((s) => s.quest === quest && s.part === part)!;
  const lines = (at: QuestSight): string[] => trackerLines(at).map(({ text }) => text);

  it("show that of the boss ahead, and always the King's but for his hall", () => {
    expect(lines(staff(1, done()))).toEqual([
      "Afternoons Off: 0 of 3 · next: the duty roster, floor 1",
      "The Thank-You Card: 0 of 4 · next: his first lamp, floor 1",
    ]);
    expect(lines(staff(5, done(1, 0, 1)))).toEqual([
      "A Place at the Table: 1 of 3 · next: the great onion, floor 5",
      "The Thank-You Card: 1 of 4 · next: the snowed-in lamp, floor 7",
    ]);
    expect(lines(staff(9, done(7, 7, 0b1111)))).toEqual([
      "Second Place: done, he has his ribbon",
      "The Thank-You Card: done, signed by all of you",
    ]);
    // There is no way back from there.
    const hall = floors[0]!;
    const inHall = (card: number): string[] =>
      lines({ ...staff(9, done(7, 7, card)), room: { ...hall, level: 10 }, beaten: 3 });
    expect(inHall(0b0111)).toEqual([]);
    expect(inHall(0b1111)).toEqual(["The Thank-You Card: done, signed by all of you"]);
  });

  it("have a name, a line and a picture for everything there is, to be done and done", () => {
    expect(FAVOUR_TEXTS).toHaveLength(2 * 13);
    for (const text of FAVOUR_TEXTS) {
      expect(text.length).toBeGreaterThan(20);
      expect(text.length).toBeLessThanOrEqual(200);
    }
    for (const level of FLOORS) {
      const spots = questSpots(floor(level)).filter((s) => s.quest >= Quest.Afternoons);
      const frames = staffFrames(level);
      expect(spots.map(thingName).filter((text) => text === "")).toEqual([]);
      const used = spots.flatMap((s) => [
        ...[staffFrame(s, true), staffFrame(s, false)],
        ...[strandFrame(s)].filter((frame) => frame !== undefined),
        ...[true, false].flatMap((open) => litFrame(staffFrame(s, open)) ?? []),
      ]);
      expect([...new Set(used)].sort(), `floor ${level}`).toEqual([...frames].sort());
      for (const s of spots) {
        expect(nameUp(s)).toBeGreaterThan(60);
        // Two that belong together are seen to do so.
        expect(strandFrame(s) !== undefined, `floor ${level}`).toBe(isPair(nodeOf(s)));
      }
    }
  });

  it("count at the card who is there, and how many it takes", () => {
    const card = spot(9, Quest.Card);
    const own = { slot: 0, ...place(card) };
    const near = (able: number[], places: Point[], lamps = 1): string | undefined =>
      nearLine(staff(9, done(0, 0, lamps), { own, able, places }))?.text;
    const at = (away: number): Point => ({ x: card.x + away, y: card.y });
    expect(near([0, 1, 2], [at(0), at(109), at(112)])).toBe(
      "A card for the watchman. Everybody together: 2 of 2 are here.",
    );
    // More than it takes is as good.
    expect(near([0, 1, 2], [at(0), at(10), at(20)])).toContain("2 of 2 are here");
    const ten = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(near(ten, [at(0), at(50)])).toContain("2 of 6 are here");
    expect(near([0], [at(0)])).toBe("A card for the watchman. Stand here to sign it.");
    expect(near([0, 1], [at(0)], 0)).toBe("First one of the steps on the floors above.");
    expect(nextStep(staff(9, done(0, 0, 1), { own }), Quest.Card)).toMatchObject(place(card));
  });

  it("say at the last stairs that the card is not signed, while it could be", () => {
    const line = (card: number, active = STAFF): string =>
      cardLine({ ...staff(9, done(0, 0, card)).quest, active });
    expect([line(0b0001), line(0b0111)]).toEqual(Array(2).fill("The card is not signed yet"));
    expect([line(0), line(0b1001), line(1, 3)]).toEqual(["", "", ""]);
  });

  it("show a rush after the onion, and three after the race", () => {
    const demos = (from: Done, to: Done, level: number): unknown[] => {
      const news = new QuestNews();
      news.update(staff(level, from));
      return news.update(staff(level, to)).flatMap(({ demo }) => demo ?? []);
    };
    expect(demos(done(1), done(3), 5)).toEqual([{ quest: Quest.Table, node: 1 }]);
    expect(demos(done(1, 1), done(1, 3), 8)).toEqual([{ quest: Quest.Race, node: 1 }]);
    expect(demos(done(3), done(7), 6)).toEqual([]);
  });

  it("are heard: a soft bell at the practice, a page at whatever is read or signed", () => {
    const news = new QuestNews();
    news.update(staff(1, [0, 0, 0, 0, 0, 0]));
    const all = news.update(staff(1, [0, 0, 7, 7, 7, 15])).flatMap(({ sound }) => sound ?? []);
    expect(all.map(({ name, quest, node }) => [name, quest, node])).toEqual([
      ["page", Quest.Afternoons, 0],
      ["softBell", Quest.Afternoons, 1],
      ...[0, 1, 2, 3].map((node) => ["page", Quest.Card, node]),
    ]);
  });

  it("change what each boss says", () => {
    const bosses = (masks: Done): number[] =>
      [3, 6, 9, 10].filter((level) => favoured(staff(9, masks).quest, level));
    expect(bosses(done(0b101, 0b110, 0b1001))).toEqual([6, 9, 10]);
    expect(bosses(done(0b011, 0b011, 0b0111))).toEqual([]);
    expect([1, 2, 4, 5, 7, 8, 0].some((l) => favoured(staff(9, done(7, 7, 15)).quest, l))).toBe(
      false,
    );
  });
});

describe("the box after a step", () => {
  const NOTHING: QuestState["done"] = [0, 0, 0, 0, 0, 0];
  const all = (1 << 6) - 1;
  const at = (level: number, own: Point, done = NOTHING, more: Partial<QuestState> = {}) =>
    sight(level, { active: all, done, ...more }, own);
  const nodes = QUESTS.flatMap(({ nodes: list }, quest) =>
    list.flatMap((n, node) => (n.kind === "key" ? [] : [{ quest, node, level: n.floor! }])),
  );
  /** What is told as this step is done, with the own hero there or at the stairs. */
  const told = (s: { quest: number; node: number; level: number }, there: boolean, part = 0) => {
    const spot = questSpots(floor(s.level)).find(
      (o) => o.quest === s.quest && o.node === s.node && o.part === part,
    )!;
    const own = there ? spot : floor(s.level).spawn;
    const news = new QuestNews();
    news.update(at(s.level, own));
    const after = NOTHING.map((mask, q) => (q === s.quest ? mask | (1 << s.node) : mask));
    return news.update(at(s.level, own, after as QuestState["done"]), 16);
  };
  const deed = (title: string, text = "Why."): Deed => ({ title, text, next: "Next." });
  const calm = { covered: false, busy: false, level: 3, beaten: 0 };
  const fight = { ...calm, busy: true };
  const wait = (box: DeedBox, ms: number, scene = calm): Deed | undefined => {
    let seen: Deed | undefined;
    for (let t = 0; t < ms; t += 100) seen = box.frame(scene, 100);
    return seen;
  };

  it("has a text for every step of every quest, and a shorter note for the others", () => {
    expect(nodes).toHaveLength(18 + 3 + 13);
    const seen = new Set<string>();
    for (const step of nodes) {
      const which = `quest ${step.quest}, step ${step.node}`;
      const [mine, ...more] = told(step, true);
      expect(more, which).toEqual([]);
      expect(mine!.deed, which).toBeDefined();
      const { title, text, next } = mine!.deed!;
      expect(title, which).toMatch(/^You .+\.$/);
      expect(text.length, which).toBeGreaterThan(80);
      // Four lines or so, also in a low window.
      expect(title.length + text.length + next.length, which).toBeLessThanOrEqual(330);
      expect(next, which).toMatch(/^Next: /);
      seen.add(text);
      const [note] = told(step, false);
      expect(note!.deed, which).toBeUndefined();
      expect(note!.text.length, which).toBeGreaterThan(20);
      expect(note!.text.length, which).toBeLessThanOrEqual(120);
      expect(note!.text.length, which).toBeLessThan(text.length);
    }
    expect(seen.size).toBe(nodes.length);
  });

  it("is for whoever held the other end too, and for who has just walked off", () => {
    const pairs = nodes.filter((s) => isPair(nodeOf(s)));
    for (const step of pairs) expect(told(step, true, 1)[0]!.deed).toBeDefined();
    const roster = questSpots(floor(1)).find((s) => s.quest === Quest.Afternoons)!;
    const after = (ms: number): Deed | undefined => {
      const news = new QuestNews();
      news.update(at(1, roster));
      news.update(at(1, floor(1).spawn), ms);
      return news.update(at(1, floor(1).spawn, [0, 0, 1, 0, 0, 0]), 16)[0]!.deed;
    };
    expect(after(500)).toBeDefined();
    expect(after(1500)).toBeUndefined();
  });

  it("says what comes next: the step ahead, then whom it was for", () => {
    const next = (quest: number, node: number): string =>
      told(
        nodes.find((s) => s.quest === quest && s.node === node)!,
        true,
      )[0]!.deed!.next;
    expect(next(Quest.Race, 0)).toBe("Next: the old race, on floor 8.");
    expect(next(Quest.Race, 1)).toBe("Next: the first prize, on floor 9.");
    expect(next(Quest.Race, 2)).toBe("Next: the Hoarfrost Hog, on this floor.");
    expect(next(Quest.Card, 3)).toBe("Next: the Lantern King, on floor 10.");
    expect(next(Quest.Doors, 0)).toContain("the sealed door on floor 5");
    expect(next(Quest.Doors, 2)).toContain("the sealed door on floor 5");
    expect(next(Quest.Fifty, 0)).toContain("beat a big fiend");
  });

  it("tells the last cage and the last door from the others", () => {
    const last = (quest: number, level: number, bit: number, count: number): Deed => {
      const spot = questSpots(floor(level)).find((s) => s.quest === quest && s.node === bit)!;
      const whole = 2 ** count - 1;
      const done = (mask: number): QuestState["done"] =>
        quest === Quest.Fifty ? [mask, 0, 0, 0, 0, 0] : [0, mask, 0, 0, 0, 0];
      const news = new QuestNews();
      news.update(at(level, spot, done(whole & ~(1 << bit))));
      return news.update(at(level, spot, done(whole)), 16)[0]!.deed!;
    };
    expect(last(Quest.Fifty, 9, 17, 18).title).toContain("all fifty are free");
    expect(last(Quest.Doors, 8, 2, 3).next).toContain("That was the last one");
  });

  it("explains each key to a sealed door once", () => {
    const news = new QuestNews();
    news.update(sight(1, {}));
    const now = (...slots: (number | undefined)[]): (Deed | undefined)[] =>
      news.update(sight(1, { keyHolder: holding(...slots) })).map((n) => n.deed);
    expect(now(0)[0]).toMatchObject({ title: `You have the ${name(0)} key.` });
    expect(now(undefined, 0).at(-1)).toMatchObject({ title: `You have the ${name(1)} key.` });
    expect(now(0)).toEqual([undefined, undefined]);
  });

  it("stays long enough to be read, goes by itself and can be closed", () => {
    const box = new DeedBox();
    const [a, b] = [deed("A", "word ".repeat(40)), deed("B")];
    box.add("step", a, calm);
    box.add("step", b, calm);
    expect(deedMs(a)).toBeGreaterThan(15_000);
    expect(wait(box, deedMs(a) - 200)).toBe(a);
    expect(wait(box, 400)).toBe(b);
    box.close();
    expect(wait(box, 100)).toBeUndefined();
  });

  it("is away in a fight or under a panel, and comes back with the time it had", () => {
    const box = new DeedBox();
    const a = deed("A");
    box.add("step", a, calm);
    expect(wait(box, 100)).toBe(a);
    expect(wait(box, 60_000, fight)).toBeUndefined();
    // Not between two blows.
    expect(wait(box, 1000)).toBeUndefined();
    expect(wait(box, 1000)).toBe(a);
    expect(wait(box, 2 * LATE_MS, { ...calm, covered: true })).toBeUndefined();
    expect(wait(box, 100)).toBe(a);
    wait(box, LATE_MS, fight);
    expect(wait(box, 3000)).toBeUndefined();
  });

  it("keeps only the latest cage waiting, but every step of a story", () => {
    const box = new DeedBox();
    for (const title of ["a", "b"]) box.add("step", deed(title), calm);
    for (const title of ["c", "d"]) box.add("cages", deed(title), calm);
    const seen: string[] = [];
    for (let left = box.frame(calm, 16); left; left = box.frame(calm, 16)) {
      seen.push(left.title);
      box.close();
    }
    expect(seen).toEqual(["a", "b", "d"]);
  });

  it("has the short line tell of it as well while the box cannot be seen", () => {
    expect(new DeedBox().add("step", deed("A"), calm)).toBe(true);
    expect(new DeedBox().add("step", deed("A"), fight)).toBe(false);
    expect(new DeedBox().add("step", deed("A"), { ...calm, covered: true })).toBe(false);
    const box = new DeedBox();
    // Just after a fight, and behind another box.
    wait(box, 100, fight);
    expect(box.add("step", deed("A"), calm)).toBe(false);
    wait(box, 3000);
    expect(box.add("step", deed("B"), calm)).toBe(false);
  });

  it("goes with the floor, and a favour with its boss", () => {
    const box = new DeedBox();
    box.add("step", deed("A"), fight);
    expect(wait(box, 3000, { ...calm, level: 4 })).toBeUndefined();
    expect(wait(box, 3000)).toBeUndefined();
    const sock = told({ quest: Quest.Afternoons, node: 2, level: 3 }, true)[0]!.deed!;
    const roster = told({ quest: Quest.Afternoons, node: 0, level: 1 }, true)[0]!.deed!;
    expect([sock.favour, roster.favour]).toEqual([Quest.Afternoons, undefined]);
    box.add("step", sock, fight);
    expect(wait(box, 3000)).toBe(sock);
    expect(wait(box, 3000, { ...calm, beaten: 1 })).toBeUndefined();
    // The card is for the last boss.
    const card = told({ quest: Quest.Card, node: 3, level: 9 }, true)[0]!.deed!;
    box.add("step", card, { ...calm, beaten: 3 });
    expect(wait(box, 100, { ...calm, beaten: 3 })).toBe(card);
  });

  it("keeps the X key from the practice for a moment after it has gone", () => {
    const box = new DeedBox();
    expect(box.close()).toBe(false);
    box.add("step", deed("A"), calm);
    wait(box, 100);
    wait(box, 500, fight);
    // Meant for the box that a fight has just taken away: it does not come back.
    expect(box.close()).toBe(true);
    expect(wait(box, 3000)).toBeUndefined();
    expect(box.close()).toBe(false);
    // Gone by itself: the next one, not seen yet, stays.
    box.add("step", deed("B"), calm);
    wait(box, 100);
    box.add("step", deed("C"), calm);
    wait(box, 900, fight);
    expect(box.close()).toBe(true);
    expect(wait(box, 3000)?.title).toBe("C");
    // Also while there is no floor.
    box.frame(undefined, 600);
    expect(box.close()).toBe(true);
    box.frame(undefined, 600);
    expect(box.close()).toBe(false);
  });

  it("is not for a hero who is down or steered by nobody", () => {
    const cage = questSpots(floor(1)).find((s) => s.quest === Quest.Fifty)!;
    const news = new QuestNews();
    news.update({ ...at(1, cage), able: [1] });
    const [told1] = news.update({ ...at(1, cage, [1, 0, 0, 0, 0, 0]), able: [1] }, 16);
    expect(told1).toMatchObject({ kind: "cages" });
    expect(told1!.deed).toBeUndefined();
  });

  it("does not take where one stood before a lost connection for just now", () => {
    const cage = questSpots(floor(1)).find((s) => s.quest === Quest.Fifty)!;
    const after = (gap: (news: QuestNews) => void, ms: number): Deed | undefined => {
      const news = new QuestNews();
      news.update(at(1, cage));
      gap(news);
      return news.update(at(1, floor(1).spawn, [1, 0, 0, 0, 0, 0]), ms)[0]!.deed;
    };
    expect(after(() => {}, 16)).toBeDefined();
    expect(after((news) => news.reset(), 16)).toBeUndefined();
    // A hidden tab: one long frame.
    expect(after(() => {}, 60_000)).toBeUndefined();
  });

  it("replaces a waiting cage that nobody has seen, but not the one being read", () => {
    const box = new DeedBox();
    box.add("cages", deed("a"), fight);
    box.add("cages", deed("b"), fight);
    expect(wait(box, 3000)?.title).toBe("b");
    box.add("cages", deed("c"), calm);
    expect(wait(box, 100)?.title).toBe("b");
    box.close();
    expect(wait(box, 100)?.title).toBe("c");
  });
});
