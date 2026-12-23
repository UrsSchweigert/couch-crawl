import { describe, expect, it } from "vitest";
import { RETRY_MS, Voice, type LinkEvents, type VoiceLink } from "../src/voice";
import { micLabel } from "../src/voiceView";

const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

function setup(wanted = false) {
  const microphone: boolean[] = [];
  const remembered: boolean[] = [];
  const waits: number[] = [];
  const links: LinkEvents[] = [];
  let retry: (() => void) | undefined;
  let requests = 0;
  let closed = 0;
  const behaviour = { reachable: true, refuses: false, stuck: false };
  const link: VoiceLink = {
    setMicrophone: async (on) => {
      if (on && behaviour.refuses) throw new Error("NotAllowedError");
      if (!on && behaviour.stuck) throw new Error("stuck");
      microphone.push(on);
    },
    startAudio: async () => {},
    close: () => void closed++,
  };
  const voice = new Voice({
    connect: async (_url, _token, events) => {
      if (!behaviour.reachable) throw new Error("no way there");
      links.push(events);
      return link;
    },
    request: () => requests++,
    wanted,
    remember: (on) => remembered.push(on),
    later: (run, ms) => {
      waits.push(ms);
      return (retry = run);
    },
    cancel: () => (retry = undefined),
  });
  const offer = async (): Promise<void> => {
    voice.offer("ws://media.test", "token");
    await settle();
  };
  const toggle = async (): Promise<void> => {
    voice.toggle();
    await settle();
  };
  return {
    voice,
    offer,
    toggle,
    microphone,
    remembered,
    waits,
    links,
    behaviour,
    retry: () => retry?.(),
    requests: () => requests,
    closed: () => closed,
  };
}

describe("the voice chat of a tab", () => {
  it("is not there until the server offers it", async () => {
    const { voice, toggle, remembered } = setup();
    await toggle();
    expect(voice.available).toBe(false);
    expect(remembered).toEqual([]);
  });

  it("listens with the microphone off until the player turns it on", async () => {
    const { voice, offer, toggle, microphone, remembered } = setup();
    await offer();
    expect([voice.connected, voice.microphone]).toEqual([true, "off"]);
    expect(microphone).toEqual([]);
    expect(micLabel(voice)).toBe("Microphone off (V)");
    await toggle();
    expect([voice.microphone, micLabel(voice)]).toEqual(["on", "Microphone on (V)"]);
    await toggle();
    expect(microphone).toEqual([true, false]);
    expect(remembered).toEqual([true, false]);
  });

  it("turns it on at once for whoever asked for that when joining", async () => {
    const { offer, microphone } = setup(true);
    await offer();
    expect(microphone).toEqual([true]);
  });

  it("closes it when the team lead mutes, and does not open it again by itself", async () => {
    const { voice, offer, toggle, microphone } = setup(true);
    await offer();
    voice.setMuted(true);
    await settle();
    expect(voice.microphone).toBe("muted");
    await toggle();
    expect(microphone).toEqual([true, false]);
    voice.setMuted(false);
    await settle();
    expect(voice.microphone).toBe("off");
    await toggle();
    expect(microphone).toEqual([true, false, true]);
  });

  it("turns off when the media server forbids it, also if no mute was heard of", async () => {
    const { voice, offer, toggle, links, microphone } = setup(true);
    await offer();
    links[0]!.forbidden();
    expect(voice.microphone).toBe("off");
    await toggle();
    expect(microphone).toEqual([true, true]);
  });

  it("ends the connection when the microphone will not close", async () => {
    const { voice, offer, toggle, behaviour, closed } = setup(true);
    await offer();
    behaviour.stuck = true;
    await toggle();
    expect([voice.connected, closed()]).toEqual([false, 1]);
  });

  it("takes no key while not connected, so that nothing opens unseen", async () => {
    const { voice, offer, toggle, behaviour, microphone, remembered } = setup();
    behaviour.reachable = false;
    await offer();
    await toggle();
    behaviour.reachable = true;
    await offer();
    expect([voice.microphone, microphone, remembered]).toEqual(["off", [], []]);
  });

  it("says so when the microphone cannot be opened, and tries again on request", async () => {
    const { voice, offer, toggle, behaviour, microphone } = setup();
    behaviour.refuses = true;
    await offer();
    await toggle();
    expect([voice.microphone, voice.connected]).toEqual(["failed", true]);
    behaviour.refuses = false;
    await toggle();
    expect([voice.microphone, microphone]).toEqual(["on", [true]]);
  });

  it("asks for a new token after longer and longer, when the media server is away", async () => {
    const { voice, offer, behaviour, waits, retry, requests } = setup();
    behaviour.reachable = false;
    for (let i = 0; i < RETRY_MS.length + 1; i++) {
      await offer();
      retry();
    }
    expect(waits).toEqual([...RETRY_MS, RETRY_MS.at(-1)]);
    expect(requests()).toBe(waits.length);
    expect(micLabel(voice)).toBe("Voice unavailable");
    behaviour.reachable = true;
    await offer();
    expect([voice.connected, voice.unreachable]).toEqual([true, false]);
  });

  it("connects again after the connection is lost, the microphone as before", async () => {
    const { voice, offer, links, microphone, waits } = setup(true);
    await offer();
    links[0]!.speaking(new Set([2]));
    links[0]!.lost();
    expect([voice.connected, voice.speaking.size, waits.length]).toEqual([false, 0, 1]);
    await offer();
    expect(microphone).toEqual([true, true]);
    // What the old connection still says counts for nothing.
    links[0]!.speaking(new Set([3]));
    links[0]!.lost();
    expect([voice.connected, voice.speaking.size]).toEqual([true, 0]);
  });

  it("is over when the player is out of the session", async () => {
    const { voice, offer, closed, links, waits } = setup();
    await offer();
    voice.stop();
    links[0]!.lost();
    await offer();
    expect([voice.connected, closed(), waits.length]).toEqual([false, 1, 0]);
  });

  it("is silent while the game is cut off, and comes back with it", async () => {
    const { voice, offer, closed, microphone, waits } = setup(true);
    await offer();
    voice.pause();
    expect([voice.connected, closed(), waits.length]).toEqual([false, 1, 0]);
    await offer();
    expect([voice.connected, microphone]).toEqual([true, [true, true]]);
  });

  it("closes a connection that comes after the end", async () => {
    const { voice, closed } = setup();
    voice.offer("ws://media.test", "token");
    voice.stop();
    await settle();
    expect([voice.connected, closed()]).toEqual([false, 1]);
  });
});
