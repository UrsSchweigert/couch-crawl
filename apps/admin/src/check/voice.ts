/**
 * Tries one way of the sound at a time: joins an empty room of the media server, as the game does, but
 * lets the browser know of that way only. It counts once the encrypted connection for sound stands and
 * the browser says that it took this way. No microphone is asked for and no sound is sent.
 */
import { Room, RoomEvent } from "livekit-client";
import type { Way } from "./answers";

const JOIN_MS = 12_000;

/** Whether a line that offers an address belongs to that way. */
export function fits(way: Way, candidate: string): boolean {
  const [, , protocol = "", , , , , type = ""] = candidate.replace(/^a=/, "").split(" ");
  return way === "tls" ? type === "relay" : type !== "relay" && protocol.toLowerCase() === way;
}

/** The description of a connection without the addresses of the other ways. */
export const only = (way: Way, sdp: string): string =>
  sdp
    .split("\r\n")
    .filter((line) => !line.startsWith("a=candidate:") || way === "tls" || fits(way, line))
    .join("\r\n");

const RELAY = /^turns:/;
const urlsOf = ({ urls }: RTCIceServer): string[] => [urls].flat();

/** Which way the connection has taken in the end, by the browser's own word. */
async function taken(connection: RTCPeerConnection): Promise<Way | undefined> {
  // The browser's own type leaves out what it does not promise.
  type Stat = Record<string, unknown> & { id: string; type: string };
  const all = new Map<string, Stat>();
  (await connection.getStats()).forEach((stat: Stat) => all.set(stat.id, stat));
  const stats = [...all.values()];
  const transport = stats.find(({ type }) => type === "transport");
  const pair =
    all.get(String(transport?.selectedCandidatePairId)) ??
    // Firefox has no such word.
    stats.find((s) => s.type === "candidate-pair" && s.nominated && s.state === "succeeded");
  const local = all.get(String(pair?.localCandidateId));
  if (local?.candidateType === "relay") return "tls";
  return local?.protocol === "udp" || local?.protocol === "tcp" ? local.protocol : undefined;
}

/** Undefined if our server did not offer this way. Without a way into the room there is no voice at all. */
export async function tryVoice(way: Way, url: string, token: string): Promise<boolean | undefined> {
  const Real = window.RTCPeerConnection;
  const made: RTCPeerConnection[] = [];
  let offered = way !== "tls";
  /** Our server names its relay only once the room is joined, so this comes twice. */
  const narrowed = (config: RTCConfiguration = {}): RTCConfiguration => {
    const relays = (config.iceServers ?? []).filter((s) => urlsOf(s).some((u) => RELAY.test(u)));
    if (relays.length > 0) offered = true;
    return {
      ...config,
      // Without a server that tells the browser its own address: the direct ways do not need it.
      iceServers: way === "tls" ? relays : [],
      iceTransportPolicy: way === "tls" ? "relay" : "all",
    };
  };
  class OneWay extends Real {
    constructor(config?: RTCConfiguration) {
      super(narrowed(config));
      made.push(this);
      // Nor does our server learn addresses for another way: it would call back there, and that way
      // would win. This listener is the first, so LiveKit's own does not hear of them.
      this.addEventListener("icecandidate", (event) => {
        const words = event.candidate?.candidate;
        if (words && way !== "tls" && !fits(way, words)) event.stopImmediatePropagation();
      });
    }
    override createOffer(options?: RTCOfferOptions): Promise<RTCSessionDescriptionInit>;
    override createOffer(
      made: RTCSessionDescriptionCallback,
      failed: RTCPeerConnectionErrorCallback,
    ): Promise<void>;
    override async createOffer(options?: unknown): Promise<unknown> {
      const { type, sdp = "" } = await super.createOffer(options as RTCOfferOptions | undefined);
      return { type, sdp: only(way, sdp) };
    }
    override setConfiguration(config?: RTCConfiguration): void {
      super.setConfiguration(narrowed(config));
    }
    override setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
      const { type, sdp = "" } = description;
      return super.setRemoteDescription({ type, sdp: only(way, sdp) });
    }
    override addIceCandidate(candidate?: RTCIceCandidateInit | null): Promise<void> {
      const words = candidate?.candidate;
      if (words && way !== "tls" && !fits(way, words)) return Promise.resolve();
      return super.addIceCandidate(candidate ?? undefined);
    }
  }
  window.RTCPeerConnection = OneWay;
  const room = new Room();
  let joined = false;
  room.on(RoomEvent.SignalConnected, () => (joined = true));
  try {
    await room.connect(url, token, {
      autoSubscribe: false,
      maxRetries: 0,
      peerConnectionTimeout: JOIN_MS,
      websocketTimeout: JOIN_MS,
    });
    const ways = await Promise.all(made.map(taken));
    return ways.includes(way);
  } catch {
    return offered || !joined ? false : undefined;
  } finally {
    window.RTCPeerConnection = Real;
    await room.disconnect().catch(() => {});
  }
}
