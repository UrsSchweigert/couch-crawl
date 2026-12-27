import { describe, expect, it } from "vitest";
import {
  MAX_LATEST,
  cleanWords,
  decodeFailure,
  decodeStays,
  forKeeping,
  nothingPlayed,
  placesIn,
  versionOf,
  type StayCounts,
} from "../src";

const failure = {
  ...{ type: "failure", id: "0123456789abcdef", kind: "error", version: "v0.1.33" },
  ...{ text: "TypeError: x is undefined", place: "main-Bx1.js:1:2345" },
};
const decode = (more: object) => decodeFailure(JSON.stringify({ ...failure, ...more }));

describe("the words of an error", () => {
  it("lose whatever could be about somebody", () => {
    for (const [said, kept] of [
      ["Failed https://game.example.test/play/?code=ABCDEFGH#seat=x now", "Failed [link] now"],
      ["at wss://game.example.test/s/ABCDEFGH?role=client", "at [link]"],
      ["bad ?code=ABCDEFGH&seat=1", "bad [link]"],
      ["no session ABCDEFGH here", "no session [code] here"],
      ["from ada@example.test", "from [address]"],
      ["from 192.0.2.17", "from [address]"],
      ["token 0123456789abcdef0123456789abcdef", "token [token]"],
      ["seat Zm9vYmFy-_Zm9vYmFyMQ", "seat [token]"],
      ["Hello Ada Lovelace, ada!", "Hello [name], [name]!"],
      [`Unexpected token 'h', "hello Bob "x" y" is not valid JSON`, "Unexpected token 'h', [text] is not valid JSON"], // prettier-ignore
      ['Unexpected end of "secret words', "Unexpected end of [text]"],
      ["cannot use 'my secret line'", "cannot use [text]"],
      ["Cannot read properties of null (reading 'sprite')", "Cannot read properties of null (reading 'sprite')"], // prettier-ignore
      ["one\nfailure: crash\u001b[31m", "one failure: crash [31m"],
    ] as const) {
      expect(cleanWords(said, ["Ada", "Ada Lovelace", "B"])).toBe(kept);
    }
    expect(cleanWords("x ".repeat(5000)).length).toBeLessThanOrEqual(200);
  });

  it("take a name with any signs in it", () => {
    expect(cleanWords("no (Bo.*b) here", [".*", "Bo.*b"])).toBe("no ([name]) here");
  });

  it("are not cut within a name, a code or a token", () => {
    for (let n = 150; n < 320; n++) {
      const start = `${"x".repeat(n % 7)} ${"y ".repeat(n / 2)}`;
      for (const secret of ["Ada Lovelace", "ABCDEFGH", "0123456789abcdef0123456789abcdef"]) {
        // Once by the page, which knows no names, and again by the server.
        const words = cleanWords(cleanWords(`${start}${secret} ${"z ".repeat(200)}`), [
          "Ada Lovelace",
        ]);
        expect(words).not.toMatch(/Ada|AB|01/);
      }
    }
  });

  it("cost little, whatever somebody makes up", () => {
    const parts = ["?", "?a", "a.", "&a", "a", "a-", "'a", '"', ".js?", ".js", ".js?::", ":1", "1", "@", "a@", "://", "( ", "A2", "1."]; // prettier-ignore
    for (const part of parts) {
      for (const length of [1900, 100_000]) {
        const text = part.repeat(length / part.length);
        const from = performance.now();
        for (let i = 0; i < 50; i++) {
          cleanWords(text, ["Ada", "aaaa"]);
          placesIn(text);
          decode({ text });
        }
        // It was 5 ms for each of these, or 250 in all.
        expect(performance.now() - from, `${part} ${length}`).toBeLessThan(
          length < 2000 ? 60 : 200,
        );
      }
    }
  });

  it("say where, by our files alone", () => {
    const stack =
      "Error: at Ada\n    at Foo.bar (https://game.example.test/play/assets/main-Bx1.js?code=ABCDEFGH:1:2345)\n" +
      "    at https://game.example.test/play/assets/phaser.js:22:1";
    expect(placesIn(stack)).toBe("main-Bx1.js:1:2345 < phaser.js:22:1");
    expect(placesIn(placesIn(stack))).toBe(placesIn(stack));
    expect(placesIn("Ada was here")).toBe("");
  });
});

describe("a page's report", () => {
  it("is read, and cut", () => {
    expect(decode({})).toEqual(failure);
    expect(decode({ text: "x ".repeat(400) })!.text.length).toBeLessThanOrEqual(300);
    expect(decode({ text: "x ".repeat(1400) })).toBeUndefined();
    expect(decode({ name: "Ada" })).not.toHaveProperty("name");
    expect(decode({ text: 5, place: undefined })).toMatchObject({ text: "", place: "" });
  });

  it("is nothing if it is not right", () => {
    for (const bad of [
      ...[{ kind: "crash" }, { kind: "stall" }, { id: "Ada" }, { version: "Ada" }, { type: "x" }],
    ]) {
      expect(decode(bad)).toBeUndefined();
    }
    expect(decodeFailure("{")).toBeUndefined();
    expect(decodeFailure("null")).toBeUndefined();
  });

  it("names a version that a build can have", () => {
    expect(["v0.1.33", "0123abc", undefined, "", "main; rm"].map(versionOf)).toEqual([
      ...["v0.1.33", "0123abc", "dev", "dev", "dev"],
    ]);
  });
});

describe("the counts of stays", () => {
  const one = {
    at: "2027-01-05T09:00:00.000Z",
    kind: "error",
    version: "dev",
    browser: "edge",
    n: 1,
  };
  const stays = {
    ...{ version: "dev", n: 4, failed: 1, crashes: 0, stalls: 0, kinds: { error: 1 } },
    latest: [one],
  } as StayCounts;

  it("are taken only if all is right", () => {
    expect(decodeStays(JSON.parse(JSON.stringify(stays)))).toEqual(stays);
    for (const bad of [
      { failed: 5 },
      { n: 101 },
      { version: "x" },
      { kinds: { other: 1 } },
      { latest: Array(MAX_LATEST + 1).fill(one) },
      { latest: [{ ...one, at: "2027-01-05T09:12:00.000Z" }] },
      { latest: [{ ...one, browser: "Ada" }] },
      { latest: [null] },
    ]) {
      expect(decodeStays({ ...stays, ...bad })).toBeUndefined();
    }
  });

  it("do not say which browser somebody has who was alone", () => {
    const played = { ...nothingPlayed(), players: 1, stays };
    expect(forKeeping(played).stays!.latest).toEqual([
      { at: one.at, kind: "error", version: "dev", n: 1 },
    ]);
    expect(forKeeping({ ...played, players: 2 }).stays).toEqual(stays);
  });
});
