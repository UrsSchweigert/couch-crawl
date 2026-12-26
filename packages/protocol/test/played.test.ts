import { describe, expect, it } from "vitest";
import {
  boundPlayed,
  browserOf,
  decodeHealthMessage,
  decodePlayed,
  encodeMessage,
  joinPlayed,
  nothingPlayed,
  resultOf,
  forKeeping,
} from "../src";

const CHROME =
  "Mozilla/5.0 (X11; Linux) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

describe("a session as played", () => {
  it.each([
    [CHROME, "chrome"],
    [`${CHROME} Edg/140.0`, "edge"],
    [`${CHROME} OPR/120.0`, "other"],
    ["Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0", "firefox"],
    [
      "Mozilla/5.0 (Macintosh) AppleWebKit/605.1 (KHTML, like Gecko) Version/19.0 Safari/605.1",
      "safari",
    ],
    ["", "other"],
    [undefined, "other"],
  ])("knows the browser family of %s", (agent, family) => {
    expect(browserOf(agent)).toBe(family);
  });

  it("is taken only as counts within limits, without what else is sent", () => {
    const good = { ...nothingPlayed(), players: 5, fell: { 3: 1 }, browsers: { edge: 5 } };
    expect(decodePlayed({ ...good, name: "Ada" })).toEqual(good);
    const bads = [
      ...[{ players: 11 }, { minutes: 1.5 }, { runs: -1 }, { won: "1" }, { floor: undefined }],
      ...[{ fell: { 11: 1 } }, { fell: { Ada: 1 } }, { browsers: { "Ada's": 1 } }, { fell: null }],
    ];
    for (const bad of bads) expect(decodePlayed({ ...good, ...bad })).toBeUndefined();
    expect(decodePlayed(undefined)).toBeUndefined();
  });

  it("passes whatever was counted", () => {
    const wild = { ...nothingPlayed(), minutes: 1e9 + 0.5, reconnects: 1e9, fell: { 2: 1e9 } };
    expect(decodePlayed(boundPlayed(wild))).toMatchObject({ minutes: 600 });
  });

  it("is one also when the server was started again in between", () => {
    const part = { ...nothingPlayed(), players: 4, minutes: 30, floor: 3, fell: { 3: 1 } };
    const all = joinPlayed([part, { ...part, players: 3, floor: 5, fell: { 3: 1, 5: 1 } }]);
    expect(all).toMatchObject({ players: 4, minutes: 60, floor: 5, fell: { 3: 2, 5: 1 } });
  });

  it("has bosses, quests and secrets where the game server counts them, the most of one run", () => {
    const old = { ...nothingPlayed(), players: 4, minutes: 30, floor: 3, runs: 1 };
    expect(decodePlayed(old)).toEqual(old);
    expect(resultOf(old)).toEqual({ floor: 3, won: false, minutes: 30, players: 4 });
    const part = { ...old, bosses: 1, secrets: 4 };
    expect(decodePlayed(part)).toEqual(part);
    for (const bad of [{ bosses: 5 }, { quests: -1 }, { secrets: 1.5 }, { secrets: null }]) {
      expect(decodePlayed({ ...part, ...bad })).toBeUndefined();
    }
    const all = joinPlayed([old, part, { ...part, bosses: 2, secrets: 3, won: 1 }]);
    const result = { floor: 3, won: true, minutes: 90, players: 4, bosses: 2, secrets: 4 };
    expect(resultOf(all)).toEqual(result);
    const wild = { ...part, bosses: 99, quests: 99, secrets: 99 };
    expect(boundPlayed(wild)).toMatchObject({ bosses: 4, quests: 6, secrets: 9 });
  });

  it("has no result where no run was begun, and keeps that of one player alone", () => {
    expect(resultOf(undefined)).toBeUndefined();
    expect(resultOf({ ...nothingPlayed(), players: 3 })).toBeUndefined();
    const alone = { ...nothingPlayed(), players: 1, runs: 1, floor: 2, browsers: { edge: 1 } };
    expect(forKeeping(alone)).toEqual({ ...alone, browsers: {} });
    expect(resultOf(forKeeping(alone))).toMatchObject({ floor: 2, players: 1 });
  });

  it("takes from a computer how it does", () => {
    const message = { type: "health", load: 4, slow: true } as const;
    expect(decodeHealthMessage(encodeMessage(message))).toEqual(message);
    for (const bad of [{ load: -1 }, { load: 601 }, { load: null }, { slow: 1 }]) {
      expect(decodeHealthMessage(JSON.stringify({ ...message, ...bad }))).toBeUndefined();
    }
  });
});
