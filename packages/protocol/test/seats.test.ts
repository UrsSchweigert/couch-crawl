import { describe, expect, it } from "vitest";
import {
  SEAT_TOKEN,
  cleanName,
  decodeAdminMessage,
  decodeJoinMessage,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  personalLink,
  seatName,
  type ServerMessage,
} from "../src/index";

const SEAT = "aB3_-".repeat(8);

describe("a personal link", () => {
  it("keeps seat and name out of what servers see", () => {
    expect(SEAT).toMatch(SEAT_TOKEN);
    const link = new URL(personalLink("https://game.test/play/", "ABCDEFGH", SEAT, "Zoë O’Neil"));
    expect(link.pathname + link.search).toBe("/play/?code=ABCDEFGH");
    const after = new URLSearchParams(link.hash.slice(1));
    expect(Object.fromEntries(after)).toEqual({ seat: SEAT, name: "Zoë O'Neil" });
  });

  it("gives the invited name as one that a player may have", () => {
    for (const [name, shown] of [
      ["Anna Berg", "Anna Berg"],
      ["Exactly Sixteen!", "Exactly Sixteen"],
      ["Anna Maria Magdalena Berg", "Anna Maria"],
      ["Maria Magdalena Berg", "Maria Magdalena"],
      ["Wolfeschlegelsteinhausen", "Wolfeschlegelste"],
    ]) {
      expect(seatName(name!)).toBe(shown);
      expect(cleanName(shown!)).toBe(shown);
    }
  });
});

describe("the switch for the website's address", () => {
  it("goes to the server and comes back with the state", () => {
    for (const on of [true, false]) {
      expect(decodeAdminMessage(encodeMessage({ type: "website", on }))).toEqual({
        ...{ type: "website", on },
      });
      const state: ServerMessage = {
        ...{ type: "state", phase: "lobby", locked: false, shared: true },
        ...{ decorations: true, quests: 0, pictures: "none", website: on },
      };
      expect(decodeServerMessage(encodeMessage(state))).toEqual(state);
      // A game server from before the switch does not say, and nothing is made up for it.
      const before = JSON.stringify({ ...state, website: undefined });
      expect(decodeServerMessage(before)).not.toHaveProperty("website");
    }
    expect(decodeAdminMessage('{"type":"website","on":"no"}')).toBeUndefined();
  });
});

describe("the booked start in the state", () => {
  it("is there while it lies ahead, and dropped if it is no time", () => {
    const state: ServerMessage = {
      ...{ type: "state", phase: "lobby", locked: false, shared: true },
      ...{ decorations: true, quests: 0, pictures: "none", begins: "2027-01-05T10:00:00.000Z" },
    };
    expect(decodeServerMessage(encodeMessage(state))).toEqual(state);
    for (const begins of ["soon", "2027-99-99T10:00:00.000Z", 5, undefined]) {
      const read = decodeServerMessage(JSON.stringify({ ...state, begins }));
      expect(read).toMatchObject({ type: "state", phase: "lobby" });
      expect(read).not.toHaveProperty("begins");
    }
  });
});

describe("the messages about seats", () => {
  it("say which page asks, and whether it comes back by itself", () => {
    const wish = joinMessage("Ada", SEAT, true, undefined, undefined, undefined, "p1", true);
    expect(wish).toMatchObject({ token: SEAT, page: "p1", back: true });
    expect(decodeJoinMessage(encodeMessage(wish))).toEqual(wish);
    const odd = JSON.stringify({ ...wish, page: 7, back: "yes" });
    expect(decodeJoinMessage(odd)).not.toHaveProperty("page");
    expect(decodeJoinMessage(odd)).not.toHaveProperty("back");
    const long = JSON.stringify({ ...wish, page: "x".repeat(500) });
    expect(decodeJoinMessage(long)!.page).toHaveLength(32);
  });

  it("switch the shared link and tell how it stands", () => {
    for (const command of ["share", "unshare"] as const) {
      const message = { type: "admin", command } as const;
      expect(decodeAdminMessage(encodeMessage(message))).toEqual(message);
    }
    const state: ServerMessage = {
      ...{ type: "state", phase: "lobby", locked: false, shared: false },
      ...{ decorations: true, quests: 0, pictures: "none" },
    };
    expect(decodeServerMessage(encodeMessage(state))).toEqual(state);
    expect(decodeServerMessage(JSON.stringify({ ...state, shared: "no" }))).toBeUndefined();
    // The controls also work against a game server from before the switch.
    const before = JSON.stringify({ ...state, shared: undefined });
    expect(decodeServerMessage(before)).toEqual({ ...state, shared: true });
    for (const type of ["personal", "moved"] as const) {
      expect(decodeServerMessage(encodeMessage({ type }))).toEqual({ type });
    }
  });
});
