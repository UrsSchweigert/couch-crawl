import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CROSSFADE, Music, musicPath, trackFor } from "../src/music";

/** As much of Web Audio as the player uses; it notes when sources start and stop. */
function fake(): {
  context: AudioContext;
  starts: number[];
  stops: number[];
  time(t: number): void;
} {
  const starts: number[] = [];
  const stops: number[] = [];
  const state = { currentTime: 0 };
  const param = {
    value: 0.3,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    cancelScheduledValues() {},
  };
  const node = { connect: (to: unknown) => to };
  const context = {
    get currentTime() {
      return state.currentTime;
    },
    createBufferSource: () => ({
      ...node,
      start: (at: number) => starts.push(at),
      stop: (at: number) => stops.push(at),
    }),
    createGain: () => ({ ...node, gain: param }),
    decodeAudioData: () => Promise.resolve({ duration: 60 }),
  } as unknown as AudioContext;
  return { context, starts, stops, time: (t) => (state.currentTime = t) };
}

const settled = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

describe("music", () => {
  it("has a track for every floor, and the file is there", () => {
    expect(trackFor(0)).toBe("surface-3");
    expect([1, 2, 3, 4].map(trackFor)).toEqual([
      "dungeon-3",
      "dungeon-1",
      "dungeon-2",
      "dungeon-3",
    ]);
    for (let level = 0; level < 4; level++) {
      expect(existsSync(`apps/game/public/${musicPath(trackFor(level))}`)).toBe(true);
    }
  });

  it("lays the next round over the end of the last, and changes with the floor", async () => {
    const { context, starts, stops, time } = fake();
    const music = new Music(context, {} as AudioNode, () => Promise.resolve(new ArrayBuffer(0)));
    music.update(0);
    await settled();
    music.update(0);
    expect(starts).toEqual([0]);
    time(30);
    music.update(0);
    expect(starts).toEqual([0]);
    time(55);
    music.update(0);
    music.update(0);
    expect(starts).toEqual([0, 60 - CROSSFADE]);

    music.update(1);
    await settled();
    music.update(1);
    expect(starts).toEqual([0, 56, 55]);
    expect(stops).toContain(55 + CROSSFADE);
  });
});
