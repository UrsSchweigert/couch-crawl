import { HeroClass, type LeadHero, type LeadState, type RosterEntry } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { BOSSES, FINAL_FLOOR, Ware, placeOf } from "../../../packages/sim/src/index";
import { placeLook } from "../../game/src/places";
import { placeName } from "../../game/src/placeText";
import {
  PLACE_NAMES,
  WARES,
  boughtLine,
  chronicleOf,
  connectionNote,
  floorOf,
  heroOf,
  leaders,
  signalOf,
  situation,
  type Action,
  type Known,
} from "../src/session/situation";

const NOW = 1_800_000_000_000;
const player = (slot: number, name: string, more: Partial<RosterEntry> = {}): RosterEntry =>
  ({ slot, name, color: slot, muted: false, away: false, bot: false, ...more }) as RosterEntry;
const hero = (slot: number, more: Partial<ReturnType<typeof heroOf>> = {}): LeadHero => {
  const { health = 100, delay = 20, done = false, stats } = more;
  const s = { kills: 0, healing: 0, revives: 0, damageTaken: 0, barrels: 0, explored: 0, ...stats };
  return [
    ...[slot, HeroClass.Warrior, health, delay, done ? 1 : 0],
    ...[s.kills, s.healing, s.revives, s.damageTaken, s.barrels, s.explored],
  ] as LeadHero;
};
const lead = (more: Partial<LeadState> = {}): LeadState => ({
  ...{ level: 5, seconds: 5880, beaten: 0, gold: 0, camp: 0, shop: false, bought: [] },
  ...{ boss: 0, bossHealth: 0, delay: 20, heroes: [hero(0), hero(1)], names: [] },
  ...more,
});
const progress = (more: object = {}): Known["progress"] => ({
  ...{ floor: 5, bosses: 1, result: 0, used: 1800, limit: 4 * 3600, since: 0 },
  ...{ target: 11, left: 2, retry: 4, intro: 0, at: NOW, ...more },
});
const at = (more: Partial<Known> = {}): Known => ({
  ...{ phase: "running", roster: [player(0, "Ana"), player(1, "Ben")], progress: progress() },
  ...{ lead: lead(), seats: 8, endsAt: NOW + 2 * 3600_000, now: NOW },
  ...more,
});
/** What a tap on it does. */
const does = (action: Action): string =>
  "command" in action ? action.command : "screen" in action ? action.screen : "leave";
const all = (known: Known): string[] => {
  const { main, others } = situation(known);
  return [main, ...others].map(does);
};

describe("what the lead's first screen offers", () => {
  it.each<[string, Partial<Known>, kind: string, main: string, room: string]>([
    ["waiting to start", { phase: "lobby" }, "lobby", "start", "crypt"],
    ["nobody there yet", { phase: "lobby", roster: [] }, "lobby", "setup/link", "crypt"],
    ["exploring", {}, "exploring", "pause", "moss"],
    [
      "somebody away",
      { roster: [player(0, "Ana"), player(1, "Ben", { away: true })] },
      ...(["away", "bot", "moss"] as const),
    ],
    ["choosing in a camp", { lead: lead({ camp: 42, shop: true }) }, "camp", "pause", "moss"],
    [
      "a boss fight",
      { lead: lead({ level: 6, boss: 11, bossHealth: 62 }) },
      ...(["boss", "intervene", "moss"] as const),
    ],
    [
      "a boss that cannot be weakened further",
      { lead: lead({ boss: 11 }), progress: progress({ left: 0 }) },
      ...(["boss", "pause", "moss"] as const),
    ],
    ["the introduction", { progress: progress({ intro: 11 }) }, "intro", "skip", "moss"],
    ["paused", { phase: "paused" }, "paused", "resume", "moss"],
    [
      "everybody down",
      { phase: "over", progress: progress({ result: 2 }) },
      ...(["wiped", "retry", "moss"] as const),
    ],
    [
      "everybody down before a boss was beaten",
      { phase: "over", progress: progress({ result: 2, retry: 0 }) },
      ...(["wiped", "restart", "moss"] as const),
    ],
    [
      "won",
      { phase: "over", progress: progress({ result: 1 }) },
      ...(["won", "chronicle", "hall"] as const),
    ],
    ["ended", { phase: "ended" }, "ended", "restart", "crypt"],
    [
      "ended with its time over",
      { phase: "ended", endsAt: NOW - 1 },
      ...(["ended", "chronicle", "crypt"] as const),
    ],
    [
      "ended without a run",
      { phase: "ended", endsAt: NOW - 1, lead: lead({ heroes: [] }) },
      ...(["ended", "leave", "crypt"] as const),
    ],
  ])("%s", (_, more, kind, main, room) => {
    const now = situation(at(more));
    expect([now.kind, does(now.main), now.room]).toEqual([kind, main, room]);
    expect(now.title).not.toBe("");
    expect(now.sub).not.toBe("");
  });

  it("shows the start of the run before the booked start, but not to be tapped", () => {
    const begins = new Date(NOW + 300_000).toISOString();
    const time = new Date(begins).toLocaleTimeString("en-GB", {
      ...{ hour: "2-digit", minute: "2-digit" },
    });
    const early = situation(at({ phase: "lobby", begins }));
    expect(early.sub).toBe(`In the village. The session begins at ${time}`);
    expect(early.main).toMatchObject({ command: "start", waits: true, sub: `From ${time} on` });
    // With nobody there yet the link comes first, and the start waits below it.
    const empty = situation(at({ phase: "lobby", begins, roster: [] }));
    expect(empty.main).toMatchObject({ screen: "setup/link" });
    expect(empty.others).toContainEqual(expect.objectContaining({ command: "start", waits: true }));
    const now = situation(at({ phase: "lobby" }));
    expect(now).toMatchObject({ sub: "In the village, not started", main: { waits: false } });
  });

  it("shows the vote below the King, which the lead can hold and has no say in", () => {
    const vote = { yes: 4, needed: 4, voters: 6, seconds: 95 };
    const won = progress({ result: 1, floor: 10, retry: 0 });
    const voting = at({ phase: "over", progress: won, lead: lead({ level: 10, vote }) });
    expect(situation(voting)).toMatchObject({
      ...{ kind: "vote", room: "hall", title: "The King is beaten. One more shift?" },
      sub: "4 of 6 want to go down, 4 needed · 1:35 left",
    });
    expect(all(voting)).toEqual(["pause", "chronicle", "restart"]);
    const paused = situation({ ...voting, phase: "paused" });
    expect(paused).toMatchObject({ kind: "paused", main: { command: "resume" } });
    expect(paused.sub).toBe("The vote waits: 4 of 6 want to go down, 4 needed");
    // Decided against it.
    expect(situation({ ...voting, lead: lead({ level: 10 }) }).kind).toBe("won");
  });

  it("knows how it went in the hall below him", () => {
    const below = (result: number, more: Partial<LeadState> = {}, phase: Known["phase"] = "over") =>
      situation(
        at({
          ...{ phase, progress: progress({ result, floor: 13, retry: 13 }) },
          lead: lead({ level: 13, ...more }),
        }),
      );
    expect(below(2)).toMatchObject({
      ...{ kind: "wiped", sub: "The win over the King stands. 2:00 of your session left" },
      main: { command: "retry", words: "Restart from the Casting Hall" },
    });
    expect(below(1)).toMatchObject({
      ...{ kind: "won", title: "All four bosses are beaten" },
      sub: "The King, then all four at once, in 1:38",
    });
    expect(below(0, {}, "running")).toMatchObject({ kind: "exploring", title: "The Casting Hall" });
    const foundry = (result: number, phase: Known["phase"], more: Partial<LeadState> = {}) =>
      situation(
        at({
          ...{ phase, progress: progress({ result, floor: 11, retry: 11 }) },
          lead: lead({ level: 11, ...more }),
        }),
      );
    expect(foundry(2, "over")).toMatchObject({
      ...{ kind: "wiped", sub: "The win over the King stands. 2:00 of your session left" },
      main: { command: "retry", words: "Restart from floor 11" },
    });
    expect(foundry(0, "running")).toMatchObject({ kind: "exploring", title: "The Old Foundry" });
    expect(foundry(0, "running", { camp: 42 }).sub).toMatch(/^Down to floor 11 in 0:42/);
    expect(below(0, { camp: 42 }, "running").sub).toMatch(/^Down to the Casting Hall in 0:42/);
  });

  it("keeps pausing within reach while something else comes first", () => {
    expect(all(at({ lead: lead({ boss: 11 }) }))).toContain("pause");
    expect(all(at({ progress: progress({ intro: 11 }) }))).toContain("pause");
    expect(all(at({ roster: [player(0, "Ana", { away: true })] }))).toContain("pause");
    expect(all(at({ phase: "lobby", roster: [] }))).toContain("start");
  });

  it("lets an introduction be skipped in a pause too", () => {
    const paused = at({ phase: "paused", progress: progress({ intro: 11 }) });
    expect(all(paused)).toEqual(["resume", "skip"]);
    expect(all(at({ phase: "paused" }))).toEqual(["resume"]);
  });

  it("says after the end that the chronicle is of the run on the final screen", () => {
    expect(chronicleOf("running")).toBe("This run, so far");
    expect(chronicleOf("ended")).toBe("The run on your players' final screen");
  });

  it("offers no bot where one plays already, and names whom it would play for", () => {
    const away = player(1, "Ben", { away: true });
    const { main, title } = situation(at({ roster: [player(0, "Ana"), away] }));
    expect(title).toBe("Ben is away");
    expect(main).toMatchObject({ slot: 1, sub: expect.stringContaining("Ben") });
    expect(situation(at({ roster: [{ ...away, bot: true }] })).kind).toBe("exploring");
  });

  it("opens an ended session with one tap, as nothing is lost by it", () => {
    expect(situation(at({ phase: "ended" })).main).toMatchObject({ atOnce: true });
    const { others } = situation(at({ phase: "over", progress: progress({ result: 1 }) }));
    expect(others[0]).toMatchObject({ command: "restart" });
    expect(others[0]).not.toHaveProperty("atOnce");
  });

  it("gives the figures as the server has them", () => {
    const fight = lead({ boss: 12, bossHealth: 62, heroes: [hero(0, { health: 0 }), hero(1)] });
    expect(situation(at({ lead: fight }))).toMatchObject({
      title: "The Hoarfrost Hog",
      sub: "62 % of its health left, 1 of 2 is down",
    });
    const four = lead({ level: 13, boss: 14, bossHealth: 40 });
    expect(
      situation(at({ lead: four, progress: progress({ target: 14, left: 1 }) })),
    ).toMatchObject({
      ...{ title: "All four bosses", sub: "40 % of their health left, nobody is down" },
      main: { command: "intervene", sub: "A quarter off all four · 1 left" },
    });
    const won = { phase: "over", progress: progress({ result: 1 }) } as const;
    expect(situation(at(won)).sub).toBe("All ten floors in 1:38");
    expect(situation(at({ lead: lead({ camp: 42, level: 9, shop: true }) }))).toMatchObject({
      ...{ title: "The merchant", sub: "Down to floor 9 in 0:42 at the latest", room: "ice" },
    });
    expect(situation(at({ lead: lead({ camp: 42 }) })).title).toBe("Choosing boons");
  });

  it("works with a server that tells nothing of the party", () => {
    const old = at({ lead: undefined });
    expect(floorOf(old)).toBe(5);
    expect(situation(old)).toMatchObject({ kind: "exploring", room: "moss" });
    expect(situation({ ...old, phase: "over", progress: progress({ result: 1 }) }).sub).toBe(
      "All ten floors in one run",
    );
    expect(connectionNote(old.roster, undefined)).toBeUndefined();
  });
});

describe("the place behind the controls", () => {
  it("is that of the floor, as the simulation counts them", () => {
    for (let floor = 1; floor <= FINAL_FLOOR; floor++) {
      const place = floor === FINAL_FLOOR ? 3 : placeOf(floor);
      const now = situation(at({ lead: lead({ level: floor }) }));
      expect(now.title).toBe(PLACE_NAMES[place]);
      expect(now.room).toBe(["crypt", "moss", "ice", "hall"][place]);
      expect(placeLook(floor).name).toBe(PLACE_NAMES[place]);
    }
  });
  it("is the Crypt above the first floor, which is named as in the game", () => {
    const now = situation(at({ lead: lead({ level: 0 }), progress: progress({ floor: 0 }) }));
    expect(now).toMatchObject({ kind: "exploring", room: "crypt", title: placeName(0) });
  });
  it("follows the party up again", () => {
    const up = at({ lead: lead({ level: 3 }), progress: progress({ floor: 4 }) });
    expect(situation(up).room).toBe("crypt");
  });
});

describe("the words about the party", () => {
  it("say whose connection is lost or weak, and where a bot plays", () => {
    expect([signalOf(-1), signalOf(24), signalOf(180), signalOf(380)]).toEqual([
      undefined,
      3,
      2,
      1,
    ]);
    const slow = lead({ heroes: [hero(0, { delay: 380 }), hero(1)] });
    const roster = [player(0, "Ana"), player(1, "Ben", { bot: true })];
    expect(connectionNote(roster, slow)).toEqual({
      ...{ words: "Ana's connection is weak · Ben: a bot plays", signal: 1, bad: true },
    });
    const lost = [player(0, "Ana"), player(1, "Ben", { away: true })];
    expect(connectionNote(lost, lead())).toMatchObject({ words: "Ben is away", signal: 0 });
    expect(connectionNote([player(0, "Ana")], lead())?.words).toContain("good connection");
    // Not said before it is known.
    const unknown = lead({ heroes: [hero(0, { delay: -1 })] });
    expect(connectionNote([player(0, "Ana")], unknown)).toBeUndefined();
  });

  it("name what was bought as the game does", () => {
    expect(WARES).toHaveLength(Object.keys(Ware).length);
    const bought: LeadState["bought"] = [
      [Ware.Wick, -1, 60],
      [Ware.Polish, 1, 80],
    ];
    const words = boughtLine(lead({ bought }), (slot) => ["Ana", "Ben"][slot]!);
    expect(words).toBe("Bought so far: Spare Wick, Mend and Polish for Ben");
    expect(boughtLine(lead(), () => "")).toBe("");
  });

  it("praise different heroes, and nobody for nothing", () => {
    const stats = { healing: 0, revives: 0, damageTaken: 0, barrels: 0, explored: 0 };
    expect(leaders(lead())).toEqual([]);
    const one = lead({ heroes: [hero(0, { stats: { ...stats, kills: 5 } }), hero(1)] });
    expect(leaders(one).map(({ slot, value }) => [slot, value])).toEqual([[0, 5]]);
    const party = lead({
      heroes: [
        hero(0, { stats: { ...stats, kills: 61, healing: 3 } }),
        hero(1, { stats: { ...stats, kills: 8, revives: 4 } }),
      ],
    });
    expect(leaders(party).map(({ slot, award }) => [slot, award.stat])).toEqual([
      [0, "kills"],
      [1, "revives"],
      [0, "healing"],
    ]);
  });

  it("know every boss", () => {
    for (const type of Object.keys(BOSSES)) {
      const { title } = situation(at({ lead: lead({ boss: Number(type) }) }));
      expect(title).toBe(BOSSES[Number(type)]!.name);
    }
  });
});
