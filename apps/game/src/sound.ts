/**
 * Plays the sound effects with the Web Audio API. The game calls `frame` once per drawn
 * frame; everything else it does itself: audio starts with the first click or key (browsers
 * allow nothing earlier), M mutes and is remembered, and buttons on the page click.
 */
import { SoundWatcher, type SoundFrame } from "./soundEvents";
import { renderSound, type SoundName } from "./soundSynth";

export const MUTE_KEY = "KeyM";
const MUTED_STORE = "cc.muted";
const VOLUME = 0.7;
/** The same sound does not start again sooner than this: ten heroes hit a lot. */
const REPEAT_SECONDS = 0.06;
const GESTURES = ["pointerdown", "keydown", "touchend"];

export interface SoundSetup {
  /** `window` in the game. */
  target?: EventTarget;
  createContext?: () => AudioContext;
  storage?: () => Pick<Storage, "getItem" | "setItem">;
}

export class GameAudio {
  muted = false;
  private context: AudioContext | undefined;
  private output: AudioNode | undefined;
  private readonly buffers = new Map<SoundName, AudioBuffer>();
  private readonly started = new Map<SoundName, number>();
  private readonly watcher = new SoundWatcher();
  private readonly target: EventTarget;
  private readonly createContext: () => AudioContext;
  private readonly storage: NonNullable<SoundSetup["storage"]>;

  constructor(setup: SoundSetup = {}) {
    this.target = setup.target ?? window;
    this.createContext = setup.createContext ?? (() => new AudioContext());
    this.storage = setup.storage ?? (() => window.localStorage);
    try {
      this.muted = this.storage().getItem(MUTED_STORE) === "1";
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
    this.buffers.clear();
    this.started.clear();
  }

  /** Call once per drawn frame with what the screen shows. */
  frame(frame: SoundFrame): void {
    for (const { name, gain } of this.watcher.watch(frame)) this.play(name, gain);
  }

  /** Plays one sound; nothing while muted or before the first gesture. */
  play(name: SoundName, gain = 1): void {
    const context = this.context;
    if (this.muted || !context || !this.output || context.state !== "running") return;
    const now = context.currentTime;
    if (now - (this.started.get(name) ?? -Infinity) < REPEAT_SECONDS) return;
    this.started.set(name, now);
    const source = context.createBufferSource();
    source.buffer = this.buffer(context, name);
    const volume = context.createGain();
    volume.gain.value = gain;
    source.connect(volume).connect(this.output);
    source.start();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    try {
      this.storage().setItem(MUTED_STORE, this.muted ? "1" : "0");
    } catch {
      // As above.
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
      }
      // Also after the system interrupted it: every gesture tries again.
      if (this.context.state !== "running") void this.context.resume().catch(() => {});
    } catch {
      // No audio on this computer: the game plays on without it.
    }
  };

  private readonly key = (event: Event): void => {
    const e = event as KeyboardEvent;
    if (e.code !== MUTE_KEY || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    // Typing a name must not mute.
    if (isTyping(e.target)) return;
    this.toggleMute();
  };

  private readonly click = (event: Event): void => {
    const at = event.target as { closest?: (selector: string) => unknown } | null;
    if (at?.closest?.("button, summary")) this.play("click");
  };
}

function isTyping(target: EventTarget | null): boolean {
  const tag = (target as { tagName?: string } | null)?.tagName;
  return tag === "INPUT" || tag === "TEXTAREA";
}
