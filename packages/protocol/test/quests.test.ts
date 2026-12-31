import { describe, expect, it } from "vitest";
import {
  NO_QUESTS,
  decodeAdminMessage,
  decodeServerMessage,
  encodeMessage,
  type QuestState,
  type ServerMessage,
} from "../src/index";

const shop = { offers: [], proposals: [], bought: [], shopped: 0, needed: 1 };
const nothing = {
  open: [],
  broken: [],
  traps: [],
  drops: [],
  chests: [],
  gold: 0,
  camp: 0,
  intro: 0,
  depart: 0,
  load: 0,
  stairs: false,
  questMarks: false,
  floorMap: false,
  secret: { found: 0, beaten: 0, step: 0, lit: [0, 0, 0], hint: false, ring: null },
  shrines: { count: 0, used: 0 },
  shop,
};
const floorWith = (quest: unknown): string =>
  JSON.stringify({ type: "floor", seed: 1, level: 2, ...nothing, quest, holiday: "" });

const quest: QuestState = {
  active: 63,
  done: [2 ** 18 - 1, 0b101, 0b111, 0b111, 0b011, 0b1111],
  work: [
    [0, 17, 10],
    [1, 2, 1],
    [1, 14, 7],
    [2, 2, 3],
    [5, 3, 4],
  ],
  turned: [
    [0, 3, 1, 10],
    [2, 1, 1, 4],
    [4, 2, 1, 9],
  ],
  cageKeys: 18,
  keyHolder: [-2, -2, -2, -2, 0, 9, -1, -1, -1, -1, -1, -1],
  elitesAhead: [2, 35],
  gift: 1000,
  rubbed: 7,
};

describe("messages about quests", () => {
  it("carry the lead's choice, and refuse quests there are not", () => {
    for (const mask of [0, 1, 2, 3, 4, 7, 60, 63]) {
      const message = { type: "quests", mask } as const;
      expect(decodeAdminMessage(encodeMessage(message))).toEqual(message);
      const state: ServerMessage = {
        ...{ type: "state", phase: "lobby", locked: false, shared: true },
        ...{ decorations: true, quests: mask, pictures: "none" },
      };
      expect(decodeServerMessage(encodeMessage(state))).toEqual(state);
    }
    for (const mask of [-1, 64, 1.5, "3", null, undefined]) {
      expect(decodeAdminMessage(JSON.stringify({ type: "quests", mask }))).toBeUndefined();
      const state = {
        type: "state",
        phase: "lobby",
        locked: false,
        shared: true,
        decorations: true,
      };
      expect(decodeServerMessage(JSON.stringify({ ...state, quests: mask }))).toBeUndefined();
    }
  });

  it("carry how far the party is with the floor", () => {
    for (const told of [quest, NO_QUESTS]) {
      expect(decodeServerMessage(floorWith(told))).toMatchObject({ quest: told });
    }
    for (const bad of [
      undefined,
      null,
      [],
      { ...quest, active: 64 },
      { ...quest, done: [2 ** 18, 0, 0, 0, 0, 0] },
      { ...quest, done: [0, 8, 0, 0, 0, 0] },
      { ...quest, done: [0, 0, 8, 0, 0, 0] },
      { ...quest, done: [0, 0, 0, 8, 0, 0] },
      { ...quest, done: [0, 0, 0, 0, 8, 0] },
      { ...quest, done: [0, 0, 0, 0, 0, 16] },
      { ...quest, done: [0, 0, 0] },
      { ...quest, done: [0] },
      { ...quest, work: [[6, 0, 1]] },
      { ...quest, work: [[2, 3, 1]] },
      { ...quest, work: [[4, 3, 1]] },
      { ...quest, work: [[5, 4, 1]] },
      { ...quest, work: [[1, 15, 1]] },
      { ...quest, work: [[0, 0, 11]] },
      { ...quest, turned: [[0, 1, 2, 5]] },
      { ...quest, turned: [[0, 18, 1, 5]] },
      { ...quest, cageKeys: 19 },
      { ...quest, keyHolder: [0] },
      { ...quest, keyHolder: quest.keyHolder.map(() => 10) },
      { ...quest, keyHolder: quest.keyHolder.map(() => -3) },
      { ...quest, elitesAhead: [-1] },
      { ...quest, elitesAhead: ["1"] },
      { ...quest, gift: -5 },
      { ...quest, rubbed: 8 },
    ]) {
      expect(decodeServerMessage(floorWith(bad))).toBeUndefined();
    }
  });

  it("carry the result with the summary", () => {
    const summary = {
      ...{ type: "summary", won: false, floor: 4, bosses: 1, seconds: 9, beaten: 2, revives: 0 },
      awards: [],
      quests: [
        [0, 45, 50],
        [1, 2, 3],
        [2, 1, 1],
        [5, 0, 1],
      ],
    };
    expect(decodeServerMessage(JSON.stringify(summary))).toEqual(summary);
    for (const row of [
      [2, 0, 3],
      [2, 2, 1],
      [5, 1, 4],
      [6, 0, 1],
      [0, 51, 50],
      [0, 5, 49],
      [1, -1, 3],
      [1, 1],
    ]) {
      expect(decodeServerMessage(JSON.stringify({ ...summary, quests: [row] }))).toBeUndefined();
    }
    expect(decodeServerMessage(JSON.stringify({ ...summary, quests: undefined }))).toBeUndefined();
  });
});
