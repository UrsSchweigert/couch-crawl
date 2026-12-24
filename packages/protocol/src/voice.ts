/**
 * Voice chat: the sound goes through a media server, not through the game. The game server only
 * hands out the token to get in there. Who somebody is in the voice room says their slot, so that
 * a tab can show who speaks.
 */

/** A player asks for a fresh token, after the voice connection was lost. */
export interface VoiceRequest {
  type: "voice";
}

export const voiceIdentity = (slot: number, key: string): string => `${slot}.${key}`;

/** Undefined for an identity that no game server made. */
export function voiceMember(identity: string): { slot: number; key: string } | undefined {
  const match = /^(\d|10)\.([0-9a-f]+)$/.exec(identity);
  return match ? { slot: Number(match[1]), key: match[2]! } : undefined;
}
