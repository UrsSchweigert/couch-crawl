/**
 * The voice room of one session, seen from the game server: it makes the tokens and holds what
 * the team lead has decided. The sound itself never comes here. Knows the media server only as
 * `MediaServer` (see `livekit.ts`), so it is tested without one. Nothing is recorded.
 */
import { randomBytes } from "node:crypto";
import { voiceMember } from "@couch-crawl/protocol";

export const VOICE_SWEEP_MS = 5000;

export interface MediaServer {
  /** Where the players' tabs connect to. */
  url: string;
  /** Makes the room; one that is there stays as it is. Nobody else can make one. */
  createRoom(room: string): Promise<void>;
  token(room: string, identity: string, canSpeak: boolean): Promise<string>;
  setCanSpeak(room: string, identity: string, canSpeak: boolean): Promise<void>;
  remove(room: string, identity: string): Promise<void>;
  /** Who is in the room, and whether they may speak. */
  participants(room: string): Promise<{ identity: string; canSpeak: boolean }[]>;
  deleteRoom(room: string): Promise<void>;
}

/** Fails quietly: somebody who is not there cannot be told anything, and the game goes on. */
const quietly = (call: Promise<unknown>): Promise<void> =>
  call.then(
    () => {},
    () => {},
  );

export class VoiceRoom {
  /** By the key of a member: who may only listen, and who may not be in the room. */
  private readonly muted = new Set<string>();
  /** Everybody who has ever been muted: they may need to be given the right back. */
  private readonly ruled = new Set<string>();
  private readonly out = new Set<string>();
  /** The identity last given to each key. */
  private readonly identities = new Map<string, string>();

  constructor(
    private readonly media: MediaServer,
    readonly name: string,
  ) {}

  get url(): string {
    return this.media.url;
  }

  newKey(): string {
    return randomBytes(8).toString("hex");
  }

  /**
   * Makes the room first, every time: the media server drops one that has been empty for a while.
   * Without an answer from it there is a token all the same: the tab finds out by itself, says so
   * and asks again.
   */
  async token(identity: string, muted: boolean): Promise<string> {
    const key = voiceMember(identity)!.key;
    this.identities.set(key, identity);
    this.out.delete(key);
    this.note(key, muted);
    await quietly(this.media.createRoom(this.name));
    // The session may have ended meanwhile.
    if (this.identities.size === 0) await quietly(this.media.deleteRoom(this.name));
    // They may have been muted meanwhile.
    return this.media.token(this.name, identity, !this.muted.has(key));
  }

  private note(key: string, muted: boolean): void {
    if (muted) {
      this.muted.add(key);
      this.ruled.add(key);
    } else this.muted.delete(key);
  }

  setMuted(key: string, muted: boolean): void {
    this.note(key, muted);
    const identity = this.identities.get(key);
    if (identity) void quietly(this.media.setCanSpeak(this.name, identity, !muted));
  }

  /** Until they are given a token again. */
  kick(key: string): void {
    this.out.add(key);
    const identity = this.identities.get(key);
    if (identity) void quietly(this.media.remove(this.name, identity));
  }

  /**
   * A token stays good for a while, and the media server renews it: whoever comes back with one
   * from before they were muted or removed is put right here. So is whoever was unmuted while
   * the media server did not know them yet, or did not answer.
   */
  async sweep(): Promise<void> {
    if (this.ruled.size === 0 && this.out.size === 0) return;
    let present: { identity: string; canSpeak: boolean }[];
    try {
      present = await this.media.participants(this.name);
    } catch {
      return;
    }
    await Promise.all(
      present.map(({ identity, canSpeak }) => {
        const key = voiceMember(identity)?.key;
        if (key === undefined || this.out.has(key)) {
          return quietly(this.media.remove(this.name, identity));
        }
        const may = !this.muted.has(key);
        if (canSpeak === may) return undefined;
        return quietly(this.media.setCanSpeak(this.name, identity, may));
      }),
    );
  }

  /** Ends the voice of the session. */
  close(): Promise<void> {
    if (this.identities.size === 0) return Promise.resolve();
    this.identities.clear();
    return quietly(this.media.deleteRoom(this.name));
  }
}
