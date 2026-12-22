/**
 * The background music: one track per place, looped by cross-fading its end into its start,
 * and faded over when the place changes or a boss fight starts and ends. No Phaser, so it is tested in Node.
 */

/** Seconds over which a track meets its own start, or gives way to the next one. */
export const CROSSFADE = 4;
/** Quiet, under the sound effects. */
export const MUSIC_LEVEL = 0.3;
/** The next round is laid this long before it is due: a hidden tab draws rarely. */
const AHEAD = 2;

const DUNGEON = ["dungeon-3", "dungeon-1", "dungeon-2"] as const;

/** A boss that is awake and alive: the King has music of his own. */
export type Fight = "boss" | "final";
/** Each place's boss has a track of its own. */
const BOSSES = ["boss-1", "boss-2", "boss-3"] as const;

/** The track of a floor, three floors to a place; 0 is the surface. */
export function trackFor(level: number, fight?: Fight): string {
  if (fight === "final") return "finale-1";
  const place = Math.floor(Math.max(level - 1, 0) / 3);
  if (fight) return BOSSES[place % BOSSES.length]!;
  return level <= 0 ? "surface-3" : DUNGEON[place % DUNGEON.length]!;
}

export const musicPath = (track: string): string => `assets/music/${track}.m4a`;

interface Round {
  source: AudioBufferSourceNode;
  volume: GainNode;
  /** When the next round of the same track starts. */
  next: number;
}

export class Music {
  private wanted: string | undefined;
  private playing: { track: string; rounds: Round[] } | undefined;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly asked = new Set<string>();

  constructor(
    private readonly context: AudioContext,
    private readonly output: AudioNode,
    /** The bytes of a music file. */
    private readonly load: (path: string) => Promise<ArrayBuffer>,
  ) {}

  /** Call once per drawn frame with the floor the party is on and the fight there, if any. */
  update(level: number, fight?: Fight): void {
    this.wanted = trackFor(level, fight);
    const now = this.context.currentTime;
    const buffer = this.buffer(this.wanted);
    // The old track plays on until the new one has loaded.
    if (!buffer) return this.keepGoing(now);
    if (this.playing?.track !== this.wanted) {
      this.fadeOut(now);
      this.playing = { track: this.wanted, rounds: [this.round(buffer, now)] };
    }
    this.keepGoing(now);
  }

  private keepGoing(now: number): void {
    const playing = this.playing;
    if (!playing) return;
    const buffer = this.buffers.get(playing.track)!;
    const last = playing.rounds.at(-1)!;
    if (now >= last.next - AHEAD) {
      playing.rounds = [last, this.round(buffer, Math.max(last.next, now))];
    }
  }

  /** One play of a track, faded in and out so that the next one overlaps it. */
  private round(buffer: AudioBuffer, at: number): Round {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const volume = this.context.createGain();
    const end = at + buffer.duration;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(MUSIC_LEVEL, at + CROSSFADE);
    volume.gain.setValueAtTime(MUSIC_LEVEL, end - CROSSFADE);
    volume.gain.linearRampToValueAtTime(0, end);
    source.connect(volume).connect(this.output);
    source.start(at);
    source.stop(end);
    return { source, volume, next: end - CROSSFADE };
  }

  private fadeOut(now: number): void {
    for (const { source, volume } of this.playing?.rounds ?? []) {
      volume.gain.cancelScheduledValues(now);
      volume.gain.setValueAtTime(volume.gain.value, now);
      volume.gain.linearRampToValueAtTime(0, now + CROSSFADE);
      source.stop(now + CROSSFADE);
    }
    this.playing = undefined;
  }

  private buffer(track: string): AudioBuffer | undefined {
    if (!this.asked.has(track)) {
      this.asked.add(track);
      this.load(musicPath(track))
        .then((bytes) => this.context.decodeAudioData(bytes))
        .then((buffer) => this.buffers.set(track, buffer))
        // No music then; the game plays on.
        .catch(() => {});
    }
    return this.buffers.get(track);
  }
}
