import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  voiceMember,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { ARENA } from "@couch-crawl/sim";
import { TOKEN_SECONDS, liveKit, mediaFromEnv } from "../src/livekit";
import { startGameServer, type GameServer } from "../src/server";
import { AUTOPILOT_TICKS, Session, VOICE_TOKEN_MS } from "../src/session";
import { VoiceRoom, type MediaServer } from "../src/voice";

/** A media server that only notes what it is told. */
function fakeMedia() {
  const calls: string[] = [];
  const present: { identity: string; canSpeak: boolean }[] = [];
  const media: MediaServer = {
    url: "ws://media.test",
    createRoom: async (room) => void calls.push(`create ${room}`),
    token: async (_room, identity, canSpeak) => {
      calls.push(`token ${identity} ${canSpeak}`);
      return `for ${identity}`;
    },
    setCanSpeak: async (_room, identity, canSpeak) =>
      void calls.push(`speak ${identity} ${canSpeak}`),
    remove: async (_room, identity) => void calls.push(`remove ${identity}`),
    participants: async () => present,
    deleteRoom: async (room) => void calls.push(`delete ${room}`),
  };
  return { media, calls, present };
}

/** Tokens are made in a promise. */
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

function setup(configured = true) {
  const network = new MemoryNetwork();
  const fake = fakeMedia();
  let tokens = 0;
  const session = new Session("TEST", network.server, 1, () => `t${++tokens}`, "key", ARENA);
  if (configured) session.voice = new VoiceRoom(fake.media, "room");
  let now = 0;
  session.now = () => now;
  const connect = async (role: "client" | "admin", first: string) => {
    const transport = network.connect(role);
    const messages: ServerMessage[] = [];
    transport.onReliable((text) => messages.push(decodeServerMessage(text)!));
    const send = async (text: string): Promise<void> => {
      transport.sendReliable(text);
      network.advance(1);
      await settle();
      network.advance(1);
    };
    await send(first);
    const voices = () => messages.flatMap((m) => (m.type === "voice" ? [m] : []));
    /** Who the last token was for. */
    const identity = (): string => voices().at(-1)!.token.replace("for ", "");
    return { transport, messages, send, voices, identity };
  };
  const join = (name: string, token?: string) =>
    connect("client", encodeMessage(joinMessage(name, token, token !== undefined)));
  const lead = () => connect("admin", encodeMessage({ type: "auth", key: "key" }));
  const wait = (ms: number): void => void (now += ms);
  return { ...fake, session, network, join, lead, wait };
}

const command = (command: "mute" | "unmute" | "remove" | "end", slot?: number): string =>
  encodeMessage({ type: "admin", command, ...(slot === undefined ? {} : { slot }) });
const ask = encodeMessage({ type: "voice" });

describe("voice chat in a session", () => {
  it("gives whoever joins a token with their slot in it", async () => {
    const { join } = setup();
    const [a, b] = [await join("Ada"), await join("Bo")];
    for (const [slot, player] of [a, b].entries()) {
      expect(player.voices()).toHaveLength(1);
      expect(player.voices()[0]!.url).toBe("ws://media.test");
      expect(voiceMember(player.identity())?.slot).toBe(slot);
    }
    expect(voiceMember(a.identity())!.key).not.toBe(voiceMember(b.identity())!.key);
  });

  it("is not there without a media server", async () => {
    const { join, calls } = setup(false);
    const a = await join("Ada");
    await a.send(ask);
    expect(a.voices()).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("gives no token to a stranger or the admin controls", async () => {
    const { lead, network, calls } = setup();
    const admin = await lead();
    await admin.send(ask);
    const stranger = network.connect("client");
    stranger.sendReliable(ask);
    network.advance(1);
    await settle();
    expect(admin.voices()).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("gives a fresh token on request, but not many at once", async () => {
    const { join, wait } = setup();
    const a = await join("Ada");
    await a.send(ask);
    expect(a.voices()).toHaveLength(1);
    wait(VOICE_TOKEN_MS);
    await a.send(ask);
    expect(a.voices()).toHaveLength(2);
  });

  it("holds the team lead's mute in the voice room too, and across a reload", async () => {
    const { join, lead, calls, wait } = setup();
    await join("Ada");
    const bo = await join("Bo");
    const admin = await lead();
    const identity = bo.identity();
    calls.length = 0;
    await admin.send(command("mute", 1));
    expect(calls).toEqual([`speak ${identity} false`]);
    wait(VOICE_TOKEN_MS);
    const again = await join("Bo", "t2");
    expect(again.identity()).toBe(identity);
    expect(calls.at(-1)).toBe(`token ${identity} false`);
    await admin.send(command("unmute", 1));
    expect(calls.at(-1)).toBe(`speak ${identity} true`);
  });

  it("takes out of the voice room whoever is removed or drops", async () => {
    const { join, lead, calls, network, session } = setup();
    const a = await join("Ada");
    const bo = await join("Bo");
    const admin = await lead();
    calls.length = 0;
    await admin.send(command("remove", 1));
    expect(calls).toEqual([`remove ${bo.identity()}`]);
    calls.length = 0;
    a.transport.close();
    network.advance(1);
    for (let i = 0; i < AUTOPILOT_TICKS; i++) session.tick();
    expect(calls).toEqual([`remove ${a.identity()}`]);
  });

  it("has its room made before every token, because nobody else can make it", async () => {
    const { join, calls, wait } = setup();
    const a = await join("Ada");
    wait(VOICE_TOKEN_MS);
    await a.send(ask);
    const token = `token ${a.identity()} true`;
    expect(calls).toEqual(["create room", token, "create room", token]);
  });

  it("offers a token all the same while the room cannot be made, so that the tab asks again", async () => {
    const { join, media } = setup();
    media.createRoom = () => Promise.reject(new Error("still starting"));
    expect((await join("Ada")).voices()).toHaveLength(1);
  });

  it("knows of a mute, and of the end, that came while the room was being made", async () => {
    const { media, calls } = fakeMedia();
    let made = (): void => {};
    media.createRoom = () => new Promise((done) => (made = done));
    const room = new VoiceRoom(media, "room");
    const muted = room.token("0.ab", false);
    room.setMuted("ab", true);
    made();
    await muted;
    expect(calls.at(-1)).toBe("token 0.ab false");
    const late = room.token("0.ab", false);
    await room.close();
    calls.length = 0;
    made();
    await late;
    expect(calls[0]).toBe("delete room");
  });

  it("ends with the session", async () => {
    const { join, lead, calls } = setup();
    await join("Ada");
    const admin = await lead();
    await admin.send(command("end"));
    expect(calls.at(-1)).toBe("delete room");
  });

  it("puts right whoever comes back with an old token", async () => {
    const { join, lead, calls, present, session } = setup();
    const a = await join("Ada");
    const b = await join("Bo");
    const c = await join("Cy");
    const admin = await lead();
    await admin.send(command("mute", 1));
    await admin.send(command("remove", 2));
    calls.length = 0;
    for (const identity of [a.identity(), b.identity(), c.identity(), "nobody"]) {
      present.push({ identity, canSpeak: true });
    }
    await session.voice!.sweep();
    expect(calls).toEqual([
      `speak ${b.identity()} false`,
      `remove ${c.identity()}`,
      "remove nobody",
    ]);
  });

  it("gives the right to speak back to whoever missed the unmute", async () => {
    const { join, lead, calls, present, session } = setup();
    const a = await join("Ada");
    const admin = await lead();
    await admin.send(command("mute", 0));
    await admin.send(command("unmute", 0));
    calls.length = 0;
    present.push({ identity: a.identity(), canSpeak: false });
    await session.voice!.sweep();
    expect(calls).toEqual([`speak ${a.identity()} true`]);
  });

  it("goes on when the media server does not answer", async () => {
    const media: MediaServer = {
      url: "ws://media.test",
      createRoom: () => Promise.reject(new Error("no")),
      token: () => Promise.reject(new Error("no")),
      setCanSpeak: () => Promise.reject(new Error("no")),
      remove: () => Promise.reject(new Error("no")),
      participants: () => Promise.reject(new Error("no")),
      deleteRoom: () => Promise.reject(new Error("no")),
    };
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { join, lead, session } = setup();
    session.voice = new VoiceRoom(media, "room");
    const a = await join("Ada");
    const admin = await lead();
    await admin.send(command("mute", 0));
    await session.voice.sweep();
    await admin.send(command("end"));
    expect(a.messages.some((m) => m.type === "welcome")).toBe(true);
    expect(a.voices()).toEqual([]);
    quiet.mockRestore();
  });
});

const claims = (token: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString()) as Record<string, unknown>;
const settings = { url: "ws://127.0.0.1:7880", key: "devkey", secret: "secret" };

describe("the tokens", () => {
  it("are short-lived and allow one room, the microphone only and no recording", async () => {
    const media = liveKit(settings);
    const got = claims(await media.token("room", "0.ab", true));
    expect(got.sub).toBe("0.ab");
    expect((got.exp as number) - (got.nbf as number)).toBe(TOKEN_SECONDS);
    expect(got.video).toEqual({
      room: "room",
      roomJoin: true,
      canSubscribe: true,
      canPublish: true,
      canPublishSources: ["microphone"],
      canPublishData: false,
    });
    const muted = claims(await media.token("room", "0.ab", false));
    expect(muted.video).toMatchObject({ canPublish: false, canSubscribe: true });
  });

  it("need all three settings, and the development keys stay on this computer", () => {
    const warnings: string[] = [];
    const from = (url?: string, key?: string, secret?: string) =>
      mediaFromEnv({ LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret }, (text) =>
        warnings.push(text),
      );
    expect(from()).toBeUndefined();
    expect(warnings).toEqual([]);
    expect(from(settings.url, "devkey")).toBeUndefined();
    expect(from("wss://voice.example.test", "devkey", "secret")).toBeUndefined();
    expect(warnings).toHaveLength(2);
    expect(from(settings.url, "devkey", "secret")?.url).toBe(settings.url);
    expect(from("wss://voice.example.test", "k", "s".repeat(32))).toBeDefined();
  });
});

describe("the game server", () => {
  let server: GameServer | undefined;
  afterEach(async () => {
    await server?.close();
    server = undefined;
  });

  it("ends the voice rooms when it stops", async () => {
    const { media, calls } = fakeMedia();
    const running = await startGameServer({ port: 0, media });
    const response = await fetch(`http://127.0.0.1:${running.port}/sessions`, { method: "POST" });
    const { code } = (await response.json()) as { code: string };
    await running.sessions.get(code)!.voice!.token("0.ab", false);
    await running.close();
    expect(calls.at(-1)).toMatch(new RegExp(`^delete cc-${code}-`));
  });

  it("says whether it has voice chat", async () => {
    for (const media of [undefined, fakeMedia().media]) {
      server = await startGameServer({ port: 0, media });
      const response = await fetch(`http://127.0.0.1:${server.port}/voice`);
      expect(await response.json()).toEqual({ voice: media !== undefined });
      await server.close();
      server = undefined;
    }
  });
});
