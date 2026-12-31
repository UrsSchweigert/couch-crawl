import { describe, expect, it } from "vitest";
import {
  NO_QUESTS,
  SHOP_ACTS,
  decodeServerMessage,
  decodeShopMessage,
  encodeMessage,
  type ServerMessage,
  type ShopState,
} from "../src/index";

describe("messages about the camp merchant", () => {
  it("carry a wish, and refuse what is none", () => {
    for (const act of SHOP_ACTS) {
      const message = { type: "shop", act, ware: 2, target: 9 } as const;
      const heard = act === "done" ? { ...message, ware: -1, target: -1 } : message;
      expect(decodeShopMessage(encodeMessage(message))).toEqual(heard);
    }
    expect(decodeShopMessage('{"type":"shop","act":"propose","ware":0,"target":-1}')).toBeDefined();
    expect(decodeShopMessage('{"type":"shop","act":"done"}')).toBeDefined();
    for (const bad of [
      '{"type":"shop"}',
      '{"type":"shop","act":"steal","ware":0,"target":-1}',
      '{"type":"shop","act":"yes","ware":-1,"target":-1}',
      '{"type":"shop","act":"yes","ware":1.5,"target":-1}',
      '{"type":"shop","act":"yes","ware":0,"target":-2}',
      '{"type":"shop","act":"yes","ware":0,"target":"all"}',
      '{"type":"shop","act":"yes","ware":0}',
      '{"type":"boon","act":"yes","ware":0,"target":0}',
      "shop",
    ]) {
      expect(decodeShopMessage(bad)).toBeUndefined();
    }
  });

  it("carry the barrow with the floor", () => {
    const shop: ShopState = {
      offers: [
        [0, -1, 60, -1, 0],
        [2, 1, 50, 0, 2],
      ],
      proposals: [[2, 0, 1, 0b101]],
      bought: [[1, -1, 90]],
      shopped: 0b10,
      needed: 2,
    };
    const nothing = { open: [], broken: [], traps: [], drops: [], chests: [] };
    const floor: ServerMessage = {
      type: "floor",
      seed: 1,
      level: 2,
      ...nothing,
      gold: 70,
      camp: 5000,
      intro: 0,
      depart: 0,
      load: 0,
      stairs: false,
      questMarks: false,
      floorMap: false,
      secret: { found: 0, beaten: 0, step: 0, lit: [0, 0, 0], hint: false, ring: null },
      shrines: { count: 0, used: 0 },
      shop,
      quest: NO_QUESTS,
      holiday: "",
    };
    expect(decodeServerMessage(encodeMessage(floor))).toEqual(floor);
    const mapped: ServerMessage = { ...floor, floorMap: true };
    expect(decodeServerMessage(encodeMessage(mapped))).toEqual(mapped);
    for (const no of [undefined, 1, "yes"]) {
      expect(decodeServerMessage(JSON.stringify({ ...floor, floorMap: no }))).toBeUndefined();
    }
    for (const bad of [
      undefined,
      null,
      { ...shop, offers: [[0, -1, 60]] },
      { ...shop, proposals: [[0, 1, 2, "3"]] },
      { ...shop, bought: 1 },
      { ...shop, needed: undefined },
    ]) {
      expect(decodeServerMessage(JSON.stringify({ ...floor, shop: bad }))).toBeUndefined();
    }
  });
});
