/**
 * The background music: one track per place, looped by cross-fading its end into its start,
 * and faded over when the place changes or a boss fight starts and ends. Under it, looped in the
 * same way, the quiet sound of the place itself. No Phaser, so it is tested in Node.
 */
import { CASTING_HALL, FINAL_FLOOR } from "@couch-crawl/sim";
import { placeLook } from "./places";

/** Seconds over which a track meets its own start, or gives way to the next one. */
export const CROSSFADE = 4;
/** Quiet, under the sound effects. */
export const MUSIC_LEVEL = 0.3;
/** Above ground, among the villagers, half of that (owner, 2026-12-31). */
export const SURFACE_LEVEL = MUSIC_LEVEL / 2;
const SURFACE = "surface-3";

/** What a player may set the music to, in the order a tap goes through; 0 is off. */
const VOLUMES = [1, 0.75, 0.5, 0.25, 0] as const;

/** The setting as it was kept; full where nothing, or something else, is there. */
export const keptVolume = (kept: string | null | undefined): number =>
  VOLUMES.find((volume) => String(volume) === kept) ?? VOLUMES[0];

export const nextVolume = (volume: number): number =>
  VOLUMES[(VOLUMES.findIndex((v) => v === volume) + 1) % VOLUMES.length]!;

export const volumeWords = (volume: number): string => (volume === 0 ? "off" : `${volume * 100}%`);
/** The next round is laid this long before it is due: a hidden tab draws rarely. */
const AHEAD = 2;

const DUNGEON = ["dungeon-3", "dungeon-1", "dungeon-2"] as const;
/** The Old Foundry's, and the Casting Hall's until the fight. */
const FOUNDRY = "foundry-1";

/** A boss that is awake and alive: the King has music of his own. */
export type Fight = "boss" | "final";
/** Each place's boss has a track of its own. */
const BOSSES = ["boss-1", "boss-2", "boss-3"] as const;

/** The track of a floor, three floors to a place; 0 is the surface. */
export function trackFor(level: number, fight?: Fight): string {
  // All four at once have the King's, also once he has fallen.
  if (fight === "final" || (fight && level === CASTING_HALL)) return "finale-1";
  if (level > FINAL_FLOOR) return FOUNDRY;
  const place = Math.floor(Math.max(level - 1, 0) / 3);
  if (fight) return BOSSES[place % BOSSES.length]!;
  return level <= 0 ? SURFACE : DUNGEON[place % DUNGEON.length]!;
}

/** The quiet sound of the place a floor is in (places.ts); none above ground. */
export const bedFor = (level: number): string | undefined =>
  level >= 1 ? placeLook(level).bed : undefined;

export const musicPath = (track: string): string => `assets/music/${track}.m4a`;

const bedPath = (bed: string): string => `assets/sfx/${bed}.mp3`;
/** Under the music: it is felt when it stops rather than heard. */
const BED = { level: () => 0.22, crossfade: 3, path: bedPath };
const MUSIC = {
  level: (track: string) => (track === SURFACE ? SURFACE_LEVEL : MUSIC_LEVEL),
  crossfade: CROSSFADE,
  path: musicPath,
};

interface Round {
  source: AudioBufferSourceNode;
  volume: GainNode;
  /** When the next round of the same track starts. */
  next: number;
}

/** One track at a time, over and over. */
class Loop {
  private playing: { track: string; rounds: Round[] } | undefined;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly asked = new Set<string>();

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
    /** The bytes of a file. */
    private readonly load: (path: string) => Promise<ArrayBuffer>,
    private readonly kind: {
      level: (track: string) => number;
      crossfade: number;
      path: (track: string) => string;
    },
    /** Keeps one track only: unpacked a track takes tens of MB. */
    private readonly frugal: boolean,
  ) {}

  /** All tracks but this one; what still fades out holds its own. */
  private forget(track: string): void {
    for (const old of [...this.buffers.keys()]) {
      if (old === track) continue;
      this.buffers.delete(old);
      this.asked.delete(old);
    }
  }

  /** Call once per drawn frame with the track to be heard, or undefined for none. */
  play(track: string | undefined): void {
    const now = this.context.currentTime;
    if (track === undefined) return this.fadeOut(now);
    const buffer = this.buffer(track);
    // The old track plays on until the new one has loaded.
    if (!buffer) return this.keepGoing(now);
    if (this.playing?.track !== track) {
      this.fadeOut(now);
      this.playing = { track, rounds: [this.round(buffer, track, now)] };
      if (this.frugal) this.forget(track);
    }
    this.keepGoing(now);
  }

  private keepGoing(now: number): void {
    const playing = this.playing;
    if (!playing) return;
    const buffer = this.buffers.get(playing.track)!;
    const last = playing.rounds.at(-1)!;
    if (now >= last.next - AHEAD) {
      const at = Math.max(last.next, now);
      playing.rounds = [last, this.round(buffer, playing.track, at)];
    }
  }

  /** One play of a track, faded in and out so that the next one overlaps it. */
  private round(buffer: AudioBuffer, track: string, at: number): Round {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const volume = this.context.createGain();
    const end = at + buffer.duration;
    // Silent from now and not only from its start: a round can be laid AHEAD, and one that is
    // taken away before it starts must not read as full.
    volume.gain.setValueAtTime(0, this.context.currentTime);
    volume.gain.setValueAtTime(0, at);
    const { crossfade } = this.kind;
    const level = this.kind.level(track);
    volume.gain.linearRampToValueAtTime(level, at + crossfade);
    volume.gain.setValueAtTime(level, end - crossfade);
    volume.gain.linearRampToValueAtTime(0, end);
    source.connect(volume).connect(this.output);
    source.start(at);
    source.stop(end);
    return { source, volume, next: end - crossfade };
  }

  private fadeOut(now: number): void {
    for (const { source, volume } of this.playing?.rounds ?? []) {
      volume.gain.cancelScheduledValues(now);
      volume.gain.setValueAtTime(volume.gain.value, now);
      volume.gain.linearRampToValueAtTime(0, now + this.kind.crossfade);
      source.stop(now + this.kind.crossfade);
    }
    this.playing = undefined;
  }

  private buffer(track: string): AudioBuffer | undefined {
    if (!this.asked.has(track)) {
      this.asked.add(track);
      this.load(this.kind.path(track))
        .then((bytes) => this.context.decodeAudioData(bytes))
        .then((buffer) => this.buffers.set(track, buffer))
        // No music then; the game plays on.
        .catch(() => {});
    }
    return this.buffers.get(track);
  }
}

export class Music {
  private readonly tracks: Loop;
  private readonly beds: Loop;
  /** The player's own setting; the sound of the place does not go through it. */
  private readonly volume: GainNode;

  constructor(
    context: AudioContext,
    output: AudioNode,
    /** The bytes of a music file. */
    load: (path: string) => Promise<ArrayBuffer>,
    frugal = false,
  ) {
    this.volume = context.createGain();
    this.volume.connect(output);
    this.tracks = new Loop(context, this.volume, load, MUSIC, frugal);
    this.beds = new Loop(context, output, load, BED, frugal);
  }

  /** How loud the tracks are, 1 for full. */
  setVolume(volume: number): void {
    this.volume.gain.value = volume;
  }

  /** Call once per drawn frame with the floor the party is on and the fight there, if any. */
  update(level: number, fight?: Fight): void {
    this.tracks.play(trackFor(level, fight));
    this.beds.play(bedFor(level));
  }
}
