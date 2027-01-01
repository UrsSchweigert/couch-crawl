/**
 * Plays the sound effects and the music with the Web Audio API. The game calls `frame` once per drawn
 * frame; everything else it does itself: audio starts with the first click or key (browsers
 * allow nothing earlier), M mutes and is remembered, and buttons on the page click. Recorded
 * clips load then too; until one is there, or if it fails, the synthesised sound plays.
 */
import { isTyping } from "./input";
import { EnemyState, EnemyType, isBoss, isHall, placeOf } from "@couch-crawl/sim";
import { keyMap } from "./keymap";
import { type Fight, Music, keptVolume, nextVolume } from "./music";
import { type Echo, placeLook } from "./places";
import {
  CALLS,
  CLIP_FAMILIES,
  bossFamilies,
  type ClipFamily,
  clipFamily,
  clipPath,
  type CueName,
  isBossFamily,
  isCall,
  isClipOnly,
  type PlaceSound,
  screamsOn,
} from "./soundClips";
import { SoundWatcher, type SoundFrame } from "./soundEvents";
import { renderSound, type SoundName } from "./soundSynth";
import { MUSIC_STORE, MUTED_STORE } from "./stores";
import { CONTROLS, TOUCH } from "./touch";

/** How loud the game stays while somebody speaks, and how fast it changes. */
const DUCKED = 0.5;
const DUCK_SECONDS = 0.15;
const VOLUME = 0.7;
/** The same sound does not start again sooner than this: ten heroes hit a lot. */
const REPEAT_SECONDS = 0.06;
/** Roars are long: a pack of Boulderbacks roars once. */
const ROAR_REPEAT_SECONDS = 1.2;
/** Ten heroes on one boss: its hit sounds are longer, and must not run together. */
export const BOSS_HIT_REPEAT_SECONDS = 0.12;
/** A hundred fiends notice, wind up and strike: each kind is heard this often at most. */
export const CALL_REPEAT_SECONDS = {
  notice: 1.5,
  windup: 0.5,
  attack: 0.15,
  shield: 1,
  scream: 1,
} as const;
/** Sounds at once; a further one is left out, so that a big fight does not become noise. */
export const MAX_VOICES = 10;
/** Of those, at most this many from fiends: the players' own sounds stay audible. */
export const MAX_FIEND_VOICES = 6;
const FIEND_SOUNDS: readonly CueName[] = ["hit", "kill", "roar", ...CALLS];
/** These are heard however full it is. */
const VITAL_SOUNDS: readonly CueName[] = [
  "hurt",
  "downed",
  "revived",
  "cleared",
  "over",
  "roar",
  "burrs",
  "snuffed",
  "poisoned",
  "confused",
  "bellWarn",
  "bellFall",
  "burst",
];
/** Unpacked sound takes half the memory of the usual rate; a phone's speaker hardly shows it. */
const PHONE_RATE = 24_000;
const GESTURES = ["pointerdown", "keydown", "touchend"];
/** What a place is heard to do now and then: the Crypt, the Mossworks, the Icehouse, the Foundry. */
const AMBIENCE: readonly PlaceSound[] = ["drip", "bubble", "wind", "slag"];
const ambienceOf = (level: number): PlaceSound | undefined =>
  level < 1 || isHall(level) ? undefined : AMBIENCE[placeOf(level)];
/** Seconds between two of those, at least and at most. */
export const AMBIENCE_GAP = [6, 16] as const;

export interface SoundSetup {
  /** `window` in the game. */
  target?: EventTarget;
  createContext?: () => AudioContext;
  /** The bytes of a clip file. */
  load?: (path: string) => Promise<ArrayBuffer>;
  storage?: () => Pick<Storage, "getItem" | "setItem">;
  /** 0 to 1, for when the next sound of the place is due. */
  random?: () => number;
}

export class GameAudio {
  muted = false;
  /** How loud the music is for this player, 1 for full; the other sounds keep theirs. */
  musicVolume = 1;
  private ducked = false;
  /** Underground: every sound but the clicks of buttons rings in the stone. */
  echo = false;
  /** The sounds of the present place go through this one; made when a place is first entered. */
  private reverb: AudioNode | undefined;
  private readonly rooms = new Map<Echo, AudioNode | undefined>();
  private context: AudioContext | undefined;
  private output: AudioNode | undefined;
  private music: Music | undefined;
  /** Mutes the music, of which some is always scheduled ahead. */
  private musicSwitch: GainNode | undefined;
  private readonly buffers = new Map<SoundName, AudioBuffer>();
  /** Decoded clips by path. */
  private readonly clips = new Map<string, AudioBuffer>();
  private readonly started = new Map<string, number>();
  /** How often each family played, to take its variants in turn, whoever made the sound. */
  private readonly turns = new Map<ClipFamily, number>();
  private voices: { end: number; fiend: boolean }[] = [];
  private readonly watcher = new SoundWatcher();
  private fight: Fight | undefined;
  /** When the place is heard next, and which floor that was set for. */
  private ambient: { level: number; at: number } | undefined;
  private readonly random: () => number;
  /** Paths of clips asked for already. */
  private readonly asked = new Set<string>();
  private readonly target: EventTarget;
  private readonly createContext: () => AudioContext;
  private readonly storage: NonNullable<SoundSetup["storage"]>;
  private readonly load: NonNullable<SoundSetup["load"]>;

  constructor(setup: SoundSetup = {}) {
    this.target = setup.target ?? window;
    this.createContext =
      setup.createContext ??
      (() => new AudioContext(TOUCH ? { sampleRate: PHONE_RATE } : undefined));
    this.storage = setup.storage ?? (() => window.localStorage);
    this.load = setup.load ?? fetchBytes;
    this.random = setup.random ?? Math.random;
    try {
      this.muted = this.storage().getItem(MUTED_STORE) === "1";
      this.musicVolume = keptVolume(this.storage().getItem(MUSIC_STORE));
    } catch {
      // Storage can be blocked by the browser; the game then only forgets.
    }
    // Capture, so that no handler of the page can keep a gesture from us.
    for (const type of GESTURES) this.target.addEventListener(type, this.unlock, true);
    this.target.addEventListener("keydown", this.key);
    this.target.addEventListener("click", this.click, true);
  }

  dispose(): void {
    for (const type of GESTURES) this.target.removeEventListener(type, this.unlock, true);
    this.target.removeEventListener("keydown", this.key);
    this.target.removeEventListener("click", this.click, true);
    void this.context?.close();
    this.context = undefined;
    this.reverb = undefined;
    this.rooms.clear();
    this.music = undefined;
    this.musicSwitch = undefined;
    this.buffers.clear();
    this.clips.clear();
    this.asked.clear();
    this.started.clear();
    this.turns.clear();
    this.voices = [];
  }

  /**
   * Call once per drawn frame with the floor the party is on; undefined before there is one.
   * Someone who has muted the game does not load the music either.
   */
  floor(level: number | undefined): void {
    this.echo = (level ?? 1) > 0;
    if (this.echo && this.context && this.output) {
      const { echo } = placeLook(level);
      if (!this.rooms.has(echo)) this.rooms.set(echo, stoneRoom(this.context, this.output, echo));
      this.reverb = this.rooms.get(echo);
    }
    if (level === undefined || this.muted || this.context?.state !== "running") return;
    // Before anybody finds the secret: the scream must not come late.
    this.loadClips(this.context, screamsOn(level));
    this.music?.update(level, this.fight);
    this.place(level, this.context.currentTime);
  }

  /** Drips, bubbles and gusts, on every floor but in the two halls. */
  private place(level: number, now: number): void {
    const sound = ambienceOf(level);
    if (!sound) return;
    const [least, most] = AMBIENCE_GAP;
    const due = this.ambient?.level === level && now >= this.ambient.at;
    if (due) this.play(sound, 0.4 + 0.4 * this.random());
    if (due || this.ambient?.level !== level)
      this.ambient = { level, at: now + least + (most - least) * this.random() };
  }

  /** Call once per drawn frame with what the screen shows. */
  frame(frame: SoundFrame): void {
    this.fight = undefined;
    for (const { type, state } of frame.enemies) {
      if (!isBoss(type)) continue;
      // It sleeps until the party comes: time enough to load its voice.
      if (this.context) this.loadClips(this.context, bossFamilies(type));
      if (frame.over || state === EnemyState.Asleep || state === EnemyState.Dying) continue;
      this.fight = type === EnemyType.King ? "final" : "boss";
    }
    for (const { name, gain, fiend } of this.watcher.watch(frame)) this.play(name, gain, fiend);
  }

  /** Lower while somebody speaks in the voice chat. */
  duck(on: boolean): void {
    if (on === this.ducked || !this.context || !this.output) return;
    this.ducked = on;
    const gain = (this.output as GainNode).gain;
    gain.setTargetAtTime(on ? VOLUME * DUCKED : VOLUME, this.context.currentTime, DUCK_SECONDS);
  }

  /** Plays one sound; nothing while muted or before the first gesture. */
  play(name: CueName, gain = 1, fiend?: number): void {
    const context = this.context;
    if (this.muted || !context || !this.output || context.state !== "running") return;
    const now = context.currentTime;
    const family = clipFamily(name, fiend);
    const key = family ?? name;
    const repeat = isCall(name)
      ? CALL_REPEAT_SECONDS[name]
      : name === "roar"
        ? ROAR_REPEAT_SECONDS
        : // Two Warriors may taunt at once: the clips go round, so they do not sound the same.
          name === "taunt"
          ? 0
          : name === "hit" && fiend !== undefined && isBoss(fiend)
            ? BOSS_HIT_REPEAT_SECONDS
            : REPEAT_SECONDS;
    if (now - (this.started.get(key) ?? -Infinity) < repeat) return;
    const isFiend = FIEND_SOUNDS.includes(name);
    this.voices = this.voices.filter((voice) => voice.end > now);
    // What a boss does is never left out, but for the blows it takes.
    const vital =
      VITAL_SOUNDS.includes(name) || (name !== "hit" && fiend !== undefined && isBoss(fiend));
    if (!vital) {
      if (this.voices.length >= MAX_VOICES) return;
      if (isFiend && this.voices.filter((v) => v.fiend).length >= MAX_FIEND_VOICES) return;
    }
    let clip: AudioBuffer | undefined;
    let level = gain;
    if (family) {
      const { variants, gain: familyGain } = CLIP_FAMILIES[family];
      const turn = this.turns.get(family) ?? 0;
      clip = this.clips.get(clipPath(family, turn % variants));
      this.turns.set(family, turn + 1);
      if (clip) level *= familyGain;
    }
    const sound = clip ?? (isClipOnly(name) ? undefined : this.buffer(context, name));
    if (!sound) return;
    this.started.set(key, now);
    const source = context.createBufferSource();
    source.buffer = sound;
    const volume = context.createGain();
    volume.gain.value = level;
    source.connect(volume).connect(this.output);
    if (this.echo && this.reverb && name !== "click" && name !== "press")
      volume.connect(this.reverb);
    source.start();
    this.voices.push({ end: now + sound.duration, fiend: isFiend });
  }

  /** The next step of the music's volume, kept for the next game. */
  nextMusicVolume(): void {
    this.musicVolume = nextVolume(this.musicVolume);
    this.music?.setVolume(this.musicVolume);
    try {
      this.storage().setItem(MUSIC_STORE, String(this.musicVolume));
    } catch {
      // As above.
    }
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.musicSwitch) this.musicSwitch.gain.value = this.muted ? 0 : 1;
    try {
      this.storage().setItem(MUTED_STORE, this.muted ? "1" : "0");
    } catch {
      // As above.
    }
  }

  private loadClips(context: AudioContext, families: readonly ClipFamily[]): void {
    for (const family of families) {
      for (let variant = 0; variant < CLIP_FAMILIES[family].variants; variant++) {
        const path = clipPath(family, variant);
        if (this.asked.has(path)) continue;
        this.asked.add(path);
        this.load(path)
          .then((bytes) => context.decodeAudioData(bytes))
          .then((buffer) => {
            if (this.context === context) this.clips.set(path, buffer);
          })
          // The synthesised sound stays in its place.
          .catch(() => {});
      }
    }
  }

  private buffer(context: AudioContext, name: SoundName): AudioBuffer {
    let buffer = this.buffers.get(name);
    if (!buffer) {
      const samples = renderSound(name, context.sampleRate);
      buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.buffers.set(name, buffer);
    }
    return buffer;
  }

  private readonly unlock = (): void => {
    try {
      if (!this.context) {
        this.context = this.createContext();
        const master = this.context.createGain();
        master.gain.value = VOLUME;
        // Many sounds at once are pressed together instead of clipping.
        const limiter = this.context.createDynamicsCompressor();
        master.connect(limiter).connect(this.context.destination);
        this.output = master;
        const families = Object.keys(CLIP_FAMILIES) as ClipFamily[];
        this.loadClips(
          this.context,
          families.filter((family) => !isBossFamily(family)),
        );
        this.musicSwitch = this.context.createGain();
        this.musicSwitch.gain.value = this.muted ? 0 : 1;
        this.musicSwitch.connect(master);
        this.music = new Music(this.context, this.musicSwitch, this.load, TOUCH);
        this.music.setVolume(this.musicVolume);
      }
      // Also after the system interrupted it: every gesture tries again.
      if (this.context.state !== "running") void this.context.resume().catch(() => {});
    } catch {
      // No audio on this computer: the game plays on without it.
    }
  };

  private readonly key = (event: Event): void => {
    const e = event as KeyboardEvent;
    if (keyMap.actionOf(e.code) !== "sound" || e.repeat || e.ctrlKey || e.metaKey || e.altKey)
      return;
    // Typing a name must not mute.
    if (isTyping(e.target)) return;
    this.toggleMute();
  };

  private readonly click = (event: Event): void => {
    const at = event.target as { closest?: (selector: string) => unknown } | null;
    // Under the thumbs a button is heard as it goes down (thumbView.ts).
    if (at?.closest?.("button, summary") && !(TOUCH && at.closest(CONTROLS))) this.play("click");
  };
}

/** A convolver with a made-up stone room, feeding `output`; undefined where there is none. */
function stoneRoom(context: AudioContext, output: AudioNode, echo: Echo): AudioNode | undefined {
  if (typeof context.createConvolver !== "function") return undefined;
  const rate = context.sampleRate;
  const length = Math.round(echo.seconds * rate);
  const impulse = context.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = impulse.getChannelData(channel);
    // Fixed noise, different left and right, dying away and growing duller as it goes.
    let seed = 1 + channel;
    let held = 0;
    for (let i = Math.round(0.02 * rate); i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const t = i / length;
      held += (seed / 0x80000000 - 1 - held) * (1 - 0.5 * echo.dull) * (1 - 0.8 * t);
      samples[i] = held * (1 - t) ** 3;
    }
  }
  const reverb = context.createConvolver();
  reverb.buffer = impulse;
  const level = context.createGain();
  level.gain.value = echo.level;
  reverb.connect(level).connect(output);
  return reverb;
}

/**
 * In the iOS app a sound file of its own is answered without a status, so that `ok` is false,
 * unless a part of it is asked for (Capacitor's handler for media files): there all of it is asked
 * for as a part.
 */
export async function fetchBytes(path: string): Promise<ArrayBuffer> {
  const app = globalThis.location?.protocol === "capacitor:";
  const response = await fetch(path, app ? { headers: { Range: "bytes=0-" } } : undefined);
  if (!response.ok) throw new Error(`${response.status} for ${path}`);
  return response.arrayBuffer();
}
