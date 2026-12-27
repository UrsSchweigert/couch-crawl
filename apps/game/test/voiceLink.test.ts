import { ParticipantEvent, Room, RoomEvent } from "livekit-client";
import { describe, expect, it, vi } from "vitest";
import { guardAudioStart } from "../src/voiceLink";

/** As a connect does it: the library hangs its listeners on, then says that it is there. */
function connected(room: Room): void {
  (room as unknown as { setupLocalParticipantEvents(): void }).setupLocalParticipantEvents();
  room.emit(RoomEvent.SignalConnected);
}

describe("the library's start of the audio", () => {
  const event = ParticipantEvent.AudioStreamAcquired;

  it("is the one that nobody catches, so this stays needed", () => {
    const room = new Room();
    connected(room);
    expect(room.localParticipant.listeners(event)).toEqual([room.startAudio]);
  });

  it("is replaced by one that catches, also after connecting again", async () => {
    const room = new Room();
    guardAudioStart(room);
    connected(room);
    connected(room);
    expect(room.localParticipant.listeners(event)).toHaveLength(1);
    expect(room.localParticipant.listeners(event)).not.toContain(room.startAudio);
    const start = vi.fn(() => Promise.reject(new DOMException("aborted", "AbortError")));
    room.startAudio = start;
    // Vitest fails the run on a rejection that nobody catches.
    room.localParticipant.emit(event);
    await new Promise((resolve) => setTimeout(resolve));
    expect(start).toHaveBeenCalledTimes(1);
  });
});
