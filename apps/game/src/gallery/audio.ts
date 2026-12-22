/** Play buttons for the recorded and synthesised sounds, and players for the music. */
import { clipFamily } from "../soundClips";
import { renderSound, SOUND_NAMES, type SoundName } from "../soundSynth";
import { el } from "./dom";
import { soundFamilies } from "./listing";

/** One sound effect at a time. */
const effect = new Audio();
let context: AudioContext | undefined;
let synth: AudioBufferSourceNode | undefined;

function stop(): void {
  effect.pause();
  synth?.stop();
  synth = undefined;
}

function button(label: string, play: () => void): HTMLButtonElement {
  return el("button", {
    type: "button",
    textContent: label,
    onclick: () => {
      stop();
      play();
    },
  });
}

function row(name: string, ...buttons: HTMLElement[]): HTMLElement {
  return el("li", {}, el("span", { textContent: name }), ...buttons);
}

export function recorded(files: readonly string[]): HTMLElement {
  return el(
    "ul",
    { className: "sounds" },
    ...soundFamilies(files).map(({ family, files }) =>
      row(
        family,
        ...files.map((file, i) =>
          button(`Play ${i + 1}`, () => {
            effect.src = `assets/sfx/${file}.mp3`;
            // Rejects if the next button is pressed before it starts.
            effect.play().catch(() => {});
          }),
        ),
      ),
    ),
  );
}

export function synthesised(): HTMLElement {
  const play = (name: SoundName) => {
    context ??= new AudioContext();
    void context.resume();
    const samples = renderSound(name, context.sampleRate);
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.getChannelData(0).set(samples);
    synth = context.createBufferSource();
    synth.buffer = buffer;
    synth.connect(context.destination);
    synth.start();
  };
  return el(
    "ul",
    { className: "sounds" },
    ...SOUND_NAMES.map((name) => {
      const clip = clipFamily(name);
      return row(
        clip ? `${name} (stands in for ${clip})` : name,
        button("Play", () => play(name)),
      );
    }),
  );
}

export function music(tracks: readonly string[]): HTMLElement {
  const players = tracks.map((track) =>
    el("audio", { controls: true, loop: true, preload: "none", src: `assets/music/${track}.m4a` }),
  );
  for (const player of players) {
    player.addEventListener("play", () => {
      for (const other of players) if (other !== player) other.pause();
    });
  }
  return el("ul", { className: "sounds" }, ...players.map((player, i) => row(tracks[i]!, player)));
}
