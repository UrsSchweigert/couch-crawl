/** The LiveKit media server as a `MediaServer`, configured by environment variables. */
import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";
import type { MediaServer } from "./voice";

/** Only to get in: who is in stays, and the media server renews their token itself. */
export const TOKEN_SECONDS = 60;
const REQUEST_SECONDS = 5;
/** What `livekit-server --dev` uses; known to everybody. */
const DEV_KEY = "devkey";
const DEV_SECRET = "secret";

export interface LiveKitSettings {
  /** As the players' tabs reach it, like wss://voice.example.org. */
  url: string;
  key: string;
  secret: string;
  /** As this server reaches it, if differently. */
  apiUrl?: string;
}

const onThisComputer = (url: string): boolean => {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};

/** Voice permissions: the microphone only, so no video or screen, and no data messages. */
const permissions = (canSpeak: boolean) => ({
  canSubscribe: true,
  canPublish: canSpeak,
  canPublishSources: [TrackSource.MICROPHONE],
  canPublishData: false,
});

export function liveKit({ url, key, secret, apiUrl }: LiveKitSettings): MediaServer {
  const host = (apiUrl ?? url).replace(/^ws/, "http");
  const rooms = new RoomServiceClient(host, key, secret, { requestTimeout: REQUEST_SECONDS });
  return {
    url,
    async createRoom(room) {
      await rooms.createRoom({ name: room });
    },
    token(room, identity, canSpeak) {
      const token = new AccessToken(key, secret, { identity, ttl: TOKEN_SECONDS });
      token.addGrant({ room, roomJoin: true, ...permissions(canSpeak) });
      return token.toJwt();
    },
    async setCanSpeak(room, identity, canSpeak) {
      await rooms.updateParticipant(room, identity, { permission: permissions(canSpeak) });
    },
    async remove(room, identity) {
      await rooms.removeParticipant(room, identity);
    },
    async participants(room) {
      return (await rooms.listParticipants(room)).map((p) => ({
        identity: p.identity,
        canSpeak: p.permission?.canPublish ?? false,
      }));
    },
    async deleteRoom(room) {
      await rooms.deleteRoom(room);
    },
  };
}

/** Undefined, and so no voice chat, unless the address and both keys are set. */
export function mediaFromEnv(
  env: Record<string, string | undefined>,
  warn: (text: string) => void = console.warn,
): MediaServer | undefined {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = env;
  if (!url || !key || !secret) {
    if (url || key || secret) warn("voice chat is off: LIVEKIT_URL, _API_KEY, _API_SECRET");
    return undefined;
  }
  if ((key === DEV_KEY || secret === DEV_SECRET) && !onThisComputer(url)) {
    warn("voice chat is off: the development keys are only for a media server on this computer");
    return undefined;
  }
  return liveKit({ url, key, secret, apiUrl: env.LIVEKIT_API_URL });
}
