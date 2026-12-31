import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CROSSFADE,
  MUSIC_LEVEL,
  Music,
  SURFACE_LEVEL,
  bedFor,
  keptVolume,
  musicPath,
  nextVolume,
  trackFor,
  volumeWords,
} from "../src/music";

/** As much of Web Audio as the player uses; it notes when sources start and stop. */
function fake(): {
  context: AudioContext;
  starts: number[];
  stops: number[];
  /** Every level a track or the sound of the place was faded up or down to. */
  ramps: number[];
  time(t: number): void;
} {
  const ramps: number[] = [];
  const starts: number[] = [];
  const stops: number[] = [];
  const state = { currentTime: 0 };
  const param = {
    value: 0.3,
    setValueAtTime() {},
    linearRampToValueAtTime(to: number) {
      ramps.push(to);
    },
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
  return { context, starts, stops, ramps, time: (t) => (state.currentTime = t) };
}

const settled = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

describe("music", () => {
  it("has a track for every place, and the file is there", () => {
    expect(trackFor(0)).toBe("surface-3");
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) => trackFor(level))).toEqual([
      ...Array(3).fill("dungeon-3"),
      ...Array(3).fill("dungeon-1"),
      ...Array(3).fill("dungeon-2"),
      "dungeon-3",
    ]);
    expect(trackFor(3, "boss")).toBe("boss-1");
    expect([6, 9].map((level) => trackFor(level, "boss"))).toEqual(["boss-2", "boss-3"]);
    expect(trackFor(10, "final")).toBe("finale-1");
    // The Casting Hall: the last hall's, and the King's from the first blow to the last.
    expect([undefined, "boss", "final"].map((fight) => trackFor(13, fight as never))).toEqual([
      "dungeon-3",
      "finale-1",
      "finale-1",
    ]);
    for (const track of [0, 1, 4, 7].map((l) => trackFor(l)).concat("boss-1", "finale-1")) {
      expect(existsSync(`apps/game/public/${musicPath(track)}`)).toBe(true);
    }
  });

  it("is half as loud above ground as below", async () => {
    const { context, ramps, time } = fake();
    const music = new Music(context, {} as AudioNode, (path) =>
      path.includes("music")
        ? Promise.resolve(new ArrayBuffer(0))
        : Promise.reject(new Error("not there")),
    );
    const enter = async (level: number): Promise<number> => {
      ramps.length = 0;
      music.update(level);
      await settled();
      music.update(level);
      return Math.max(...ramps);
    };
    expect(await enter(0)).toBe(SURFACE_LEVEL);
    time(10);
    expect(await enter(1)).toBe(MUSIC_LEVEL);
    time(20);
    expect(await enter(0)).toBe(SURFACE_LEVEL);
    expect(SURFACE_LEVEL).toBe(MUSIC_LEVEL / 2);
  });

  it("goes through its steps of volume and back to full", () => {
    const steps = [keptVolume(null)];
    for (let i = 0; i < 5; i++) steps.push(nextVolume(steps.at(-1)!));
    expect(steps).toEqual([1, 0.75, 0.5, 0.25, 0, 1]);
    expect(steps.map(volumeWords)).toEqual(["100%", "75%", "50%", "25%", "off", "100%"]);
    expect(steps.map((v) => keptVolume(String(v)))).toEqual(steps);
    expect(keptVolume("loud")).toBe(1);
  });

  it("lays the next round over the end of the last, and changes with the floor", async () => {
    const { context, starts, stops, time } = fake();
    // The music alone: the sound of the place never arrives.
    const music = new Music(context, {} as AudioNode, (path) =>
      path.includes("music")
        ? Promise.resolve(new ArrayBuffer(0))
        : Promise.reject(new Error("not there")),
    );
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

  it("on a phone keeps one track only and fetches the last one again", async () => {
    const { context } = fake();
    const asked: string[] = [];
    const music = new Music(
      context,
      {} as AudioNode,
      (path) => {
        if (path.includes("music")) asked.push(path);
        return Promise.resolve(new ArrayBuffer(0));
      },
      true,
    );
    for (const level of [1, 4, 1]) {
      music.update(level);
      await settled();
      music.update(level);
    }
    expect(asked).toEqual([1, 4, 1].map((level) => musicPath(trackFor(level))));
  });

  it("has a quiet sound under it in each place, which stops above ground", async () => {
    expect(new Set([1, 4, 7, 10].map(bedFor)).size).toBe(4);
    expect(bedFor(0)).toBeUndefined();
    const { context, starts, stops, time } = fake();
    const asked: string[] = [];
    const music = new Music(context, {} as AudioNode, (path) => {
      asked.push(path);
      return path.includes("sfx")
        ? Promise.resolve(new ArrayBuffer(0))
        : Promise.reject(new Error("not there"));
    });
    music.update(1);
    await settled();
    music.update(1);
    expect(asked).toContain(`assets/sfx/${bedFor(1)}.mp3`);
    expect(starts).toEqual([0]);
    time(10);
    music.update(2);
    expect(starts).toEqual([0]);
    music.update(0);
    expect(Math.max(...stops.slice(1))).toBeLessThan(20);
  });
});
