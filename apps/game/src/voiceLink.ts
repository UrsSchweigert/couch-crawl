/**
 * The connection to the LiveKit media server. Loaded only when a session has voice chat. The
 * others are played through audio elements; nothing is recorded.
 */
import { Room, RoomEvent, Track } from "livekit-client";
import { voiceMember } from "@couch-crawl/protocol";
import type { Connect } from "./voice";

export const connectVoice: Connect = async (url, token, events) => {
  const room = new Room({
    audioCaptureDefaults: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    // Off is off: the browser lets go of the microphone.
    publishDefaults: { stopMicTrackOnMute: true },
  });
  // Kept here: the library has let go of them by the time it says that a track is gone.
  const players = new Map<unknown, HTMLMediaElement>();
  const silence = (track: unknown): void => {
    players.get(track)?.remove();
    players.delete(track);
  };
  room
    .on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind !== Track.Kind.Audio) return;
      silence(track);
      const player = track.attach();
      player.dataset.voice = "";
      document.body.append(player);
      players.set(track, player);
    })
    .on(RoomEvent.TrackUnsubscribed, (track) => {
      track.detach();
      silence(track);
    })
    .on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      const slots = speakers.flatMap(({ identity }) => voiceMember(identity)?.slot ?? []);
      events.speaking(new Set(slots));
    })
    .on(RoomEvent.AudioPlaybackStatusChanged, () => events.blocked(!room.canPlaybackAudio))
    .on(RoomEvent.ParticipantPermissionsChanged, (_before, participant) => {
      if (participant !== room.localParticipant) return;
      if (participant.permissions?.canPublish === false) events.forbidden();
    })
    .on(RoomEvent.Disconnected, () => {
      for (const track of [...players.keys()]) silence(track);
      events.lost();
    });
  try {
    await room.connect(url, token);
  } catch (error) {
    void room.disconnect();
    throw error;
  }
  events.blocked(!room.canPlaybackAudio);
  return {
    async setMicrophone(on) {
      await room.localParticipant.setMicrophoneEnabled(on);
    },
    startAudio: () => room.startAudio(),
    close: () => void room.disconnect(),
  };
};
