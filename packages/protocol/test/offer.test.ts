/** The vote on going on below the King, and the floor below it, on the way over the network. */
import { describe, expect, it } from "vitest";
import {
  NO_QUESTS,
  boundPlayed,
  decodeDeeperMessage,
  decodePlayed,
  decodeServerMessage,
  encodeMessage,
  isLevel,
  nothingPlayed,
  resultOf,
  type LeadState,
  type ServerMessage,
} from "../src/index";

describe("the vote below the King", () => {
  const offer: ServerMessage = {
    ...{ type: "offer", until: 7200, yes: [0, 9], needed: 6, voters: 10, own: 1 },
  };
  const changed = (change: object) => decodeServerMessage(JSON.stringify({ ...offer, ...change }));

  it("reaches the players", () => {
    expect(decodeServerMessage(encodeMessage(offer))).toEqual(offer);
    const none = { until: 0, yes: [], needed: 0, voters: 0, own: -1 };
    expect(changed(none)).toEqual({ type: "offer", ...none });
  });

  it.each([
    ...[{ until: -1 }, { until: "7" }, { yes: [10] }, { yes: "0" }, { yes: undefined }],
    ...[{ needed: 11 }, { voters: 1.5 }, { own: 2 }, { own: undefined }],
  ])("is refused where it is malformed: %j", (change) => {
    expect(changed(change)).toBeUndefined();
  });

  it("comes back as a yes or a no and nothing else", () => {
    for (const yes of [true, false]) {
      const message = { type: "deeper", yes } as const;
      expect(decodeDeeperMessage(encodeMessage(message))).toEqual(message);
    }
    for (const text of ['{"type":"deeper"}', '{"type":"deeper","yes":1}', '{"yes":true}', "null"]) {
      expect(decodeDeeperMessage(text)).toBeUndefined();
    }
  });

  it("is told to the lead with the time left, and is not there otherwise", () => {
    const state: LeadState = {
      ...{ level: 10, seconds: 5900, beaten: 700, gold: 0, camp: 0, shop: false, bought: [] },
      ...{ boss: 0, bossHealth: 0, delay: 30, heroes: [], names: [] },
    };
    const told = (more: object) =>
      decodeServerMessage(JSON.stringify({ type: "lead", ...state, ...more }));
    expect(told({})).toEqual({ type: "lead", ...state });
    const vote = { yes: 4, needed: 4, voters: 6, seconds: 95 };
    expect(told({ vote })).toEqual({ type: "lead", ...state, vote });
    for (const bad of [null, 4, { ...vote, yes: 11 }, { ...vote, seconds: -1 }]) {
      expect(told({ vote: bad })).toBeUndefined();
    }
  });
});

describe("the floors after the last hall", () => {
  it("are the two of the Old Foundry and the one with all four bosses", () => {
    expect(Array.from({ length: 16 }, (_, i) => i - 1).filter(isLevel)).toEqual([
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    ]);
  });

  it("have a floor message also once all four have fallen there after the King", () => {
    const floor = (beaten: number) => ({
      ...{
        type: "floor",
        seed: 14,
        level: 13,
        open: [],
        broken: [],
        traps: [],
        drops: [],
        chests: [],
      },
      ...{
        gold: 0,
        camp: 0,
        intro: 0,
        depart: 0,
        load: 0,
        stairs: false,
        questMarks: false,
        floorMap: false,
      },
      ...{ holiday: "", shrines: { count: 0, used: 0 }, quest: NO_QUESTS },
      secret: { found: 0, beaten, step: 0, lit: [0, 0, 0], hint: false, ring: null },
      shop: { offers: [], proposals: [], bought: [], shopped: 0, needed: 1 },
    });
    expect(decodeServerMessage(JSON.stringify(floor(5)))).toEqual(floor(5));
    expect(decodeServerMessage(JSON.stringify(floor(6)))).toBeUndefined();
    // The ring of a solved secret: how many of how many, for how long.
    const ringed = (ring: unknown) => {
      const message = floor(5);
      return { ...message, secret: { ...message.secret, ring } };
    };
    const good = ringed([3, 4, 9]);
    expect(decodeServerMessage(JSON.stringify(good))).toEqual(good);
    for (const bad of [undefined, [], [3, 4], [3, 4, -1], [3, 4, 11], [3, 4, 1.5], "ring"]) {
      expect(decodeServerMessage(JSON.stringify(ringed(bad)))).toBeUndefined();
    }
  });

  it("are in the counts of a session, and all four at once by themselves", () => {
    const played = { ...nothingPlayed(), players: 4, runs: 1, won: 1, floor: 13, bosses: 4 };
    for (const allHands of [0, 1]) {
      const all = { ...played, allHands, fell: { 13: 2 } };
      expect(decodePlayed(all)).toEqual(all);
      expect(boundPlayed({ ...all, bosses: 5 })).toEqual(all);
      expect(resultOf(all)).toMatchObject({ floor: 13, won: true, bosses: 4, allHands });
    }
    expect(resultOf(played)).not.toHaveProperty("allHands");
    const bads = [{ floor: 1.5 }, { floor: 14 }, { fell: { 14: 1 } }, { fell: { "013": 1 } }];
    for (const bad of [...bads, { allHands: 2 }]) {
      expect(decodePlayed({ ...played, ...bad })).toBeUndefined();
    }
  });
});
