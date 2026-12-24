import { describe, expect, it } from "vitest";
import {
  HOST_SLOT,
  decodeServerMessage,
  decodeVoiceRequest,
  encodeMessage,
  voiceIdentity,
  voiceMember,
} from "../src/index";

describe("voice messages", () => {
  it("carries the address and the token to the player, and the request back", () => {
    const offer = { type: "voice", url: "wss://voice.example.test", token: "abc" } as const;
    expect(decodeServerMessage(encodeMessage(offer))).toEqual(offer);
    expect(decodeServerMessage('{"type":"voice","url":1,"token":"a"}')).toBeUndefined();
    expect(decodeVoiceRequest(encodeMessage({ type: "voice" }))).toEqual({ type: "voice" });
    expect(decodeVoiceRequest('{"type":"chat"}')).toBeUndefined();
  });

  it("reads the slot out of an identity, and nothing out of any other", () => {
    expect(voiceMember(voiceIdentity(9, "0af3"))).toEqual({ slot: 9, key: "0af3" });
    // The host has the number after every player's.
    expect(voiceMember(voiceIdentity(HOST_SLOT, "ab"))).toEqual({ slot: 10, key: "ab" });
    for (const other of ["", "egress", "11.ab", "1.<b>", "1."]) {
      expect(voiceMember(other)).toBeUndefined();
    }
  });
});
