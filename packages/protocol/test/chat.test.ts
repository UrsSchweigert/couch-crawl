import { describe, expect, it } from "vitest";
import {
  MAX_CHAT_LENGTH,
  cleanChat,
  decodeAdminMessage,
  decodeChatMessage,
  decodeServerMessage,
  encodeMessage,
} from "../src/index";

const cp = (code: number): string => String.fromCodePoint(code);

describe("chat messages", () => {
  it("makes one line of plain text of anything, and leaves markup as the text it is", () => {
    // A line break, a null, a right-to-left override and a zero-width space.
    expect(cleanChat(`  a\n\tb${cp(0)}c${cp(0x202e)}d${cp(0x200b)}e `)).toBe("a b c d e");
    expect(cleanChat("<img src=x onerror=alert(1)> & co")).toBe(
      "<img src=x onerror=alert(1)> & co",
    );
    expect(cleanChat("Grüße, 你好 👍")).toBe("Grüße, 你好 👍");
  });

  it("keeps joined emoji and words in one piece, but not a line of nothing else", () => {
    const joined = `${cp(0x1f469)}${cp(0x200d)}${cp(0x1f4bb)} a${cp(0x200c)}b`;
    expect(cleanChat(joined)).toBe(joined);
    expect(cleanChat(`${cp(0x200d)} ${cp(0x200c)}`)).toBe("");
  });

  it("cuts by characters, not through one", () => {
    const long = cleanChat("👍".repeat(MAX_CHAT_LENGTH + 5));
    expect([...long]).toHaveLength(MAX_CHAT_LENGTH);
    expect(long.endsWith("👍")).toBe(true);
  });

  it("takes only lines with something in them from a player", () => {
    expect(decodeChatMessage(encodeMessage({ type: "chat", text: " hi " }))).toEqual({
      type: "chat",
      text: "hi",
    });
    for (const bad of ['{"type":"chat"}', '{"type":"chat","text":5}', '{"type":"chat","text":" "}'])
      expect(decodeChatMessage(bad)).toBeUndefined();
  });

  it("checks and cleans what comes from the server", () => {
    const line = { type: "chat", slot: 3, text: "hi" } as const;
    expect(decodeServerMessage(encodeMessage(line))).toEqual(line);
    expect(decodeServerMessage('{"type":"chat","slot":1,"text":"a\\nb"}')).toMatchObject({
      text: "a b",
    });
    expect(decodeServerMessage('{"type":"chat","slot":"1","text":"a"}')).toBeUndefined();
    const refused = { type: "chatRefused", reason: "fast", text: "hi" } as const;
    expect(decodeServerMessage(encodeMessage(refused))).toEqual(refused);
    expect(decodeServerMessage('{"type":"chatRefused","reason":"x","text":"a"}')).toBeUndefined();
  });

  it("needs to know whom to mute", () => {
    const mute = { type: "admin", command: "mute", slot: 2 } as const;
    expect(decodeAdminMessage(encodeMessage(mute))).toEqual(mute);
    expect(decodeAdminMessage('{"type":"admin","command":"mute"}')).toBeUndefined();
    expect(decodeAdminMessage('{"type":"admin","command":"unmute"}')).toBeUndefined();
  });
});
