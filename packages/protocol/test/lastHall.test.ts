import { describe, expect, it } from "vitest";
import {
  NO_QUESTS,
  decodeServerMessage,
  encodeMessage,
  isLoadedMessage,
  type ServerMessage,
} from "../src/index";

describe("the way to the last hall", () => {
  const floor: ServerMessage = {
    ...{
      type: "floor",
      seed: 14,
      level: 9,
      open: [],
      broken: [],
      traps: [],
      drops: [],
      chests: [],
      gold: 0,
    },
    ...{
      camp: 0,
      intro: 0,
      depart: 5000,
      load: 0,
      stairs: false,
      questMarks: false,
      floorMap: false,
      holiday: "",
    },
    secret: { found: 0, beaten: 3, step: 0, lit: [0, 0, 0], hint: false, ring: null },
    shrines: { count: 0, used: 0 },
    shop: { offers: [], proposals: [], bought: [], shopped: 0, needed: 1 },
    quest: NO_QUESTS,
  };

  it("carries the ends of the countdown and of the wait with the floor", () => {
    for (const ends of [{}, { depart: 0, load: 7000 }]) {
      const message = { ...floor, ...ends };
      expect(decodeServerMessage(encodeMessage(message))).toEqual(message);
    }
    for (const bad of [{ depart: undefined }, { load: "7" }, { depart: 1.5 }]) {
      expect(decodeServerMessage(JSON.stringify({ ...floor, ...bad }))).toBeUndefined();
    }
  });

  it("knows the word of a player who has loaded it", () => {
    expect(isLoadedMessage(encodeMessage({ type: "loaded" }))).toBe(true);
    for (const text of ['{"type":"voice"}', "loaded", "null", ""]) {
      expect(isLoadedMessage(text)).toBe(false);
    }
  });
});
