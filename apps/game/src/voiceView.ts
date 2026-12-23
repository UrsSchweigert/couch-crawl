/**
 * What is seen of the voice chat outside the game canvas: the microphone button, and the check
 * on the join screen. Both stay hidden where the server has no voice chat.
 */
import type { Voice } from "./voice";

/** The key that turns the microphone on and off; M is the sound of the game. */
export const MIC_KEY = "KeyV";

export function micLabel(voice: Voice): string {
  if (!voice.connected) return voice.unreachable ? "Voice unavailable" : "Voice: connecting…";
  if (voice.blocked) {
    const own = voice.microphone === "on" ? "Microphone on. " : "";
    return `${own}Click to hear the others`;
  }
  return {
    on: "Microphone on (V)",
    off: "Microphone off (V)",
    muted: "Muted by the team lead",
    failed: "No microphone (V)",
  }[voice.microphone];
}

export class MicButton {
  private readonly button = document.querySelector<HTMLButtonElement>("#mic")!;

  constructor(private readonly voice: () => Voice | undefined) {
    this.button.onclick = () => {
      const voice = this.voice();
      if (voice?.blocked) voice.hear();
      else voice?.toggle();
      this.button.blur();
    };
  }

  /** Once per drawn frame. */
  draw(): void {
    const voice = this.voice();
    const shown = !!voice?.available;
    if (this.button.hidden === shown) this.button.hidden = !shown;
    if (!shown) return;
    const label = micLabel(voice);
    if (this.button.textContent !== label) this.button.textContent = label;
    const pressed = String(voice.connected && voice.microphone === "on");
    if (this.button.ariaPressed !== pressed) this.button.ariaPressed = pressed;
  }
}

/**
 * The optional microphone check before joining: off until ticked, then the browser asks, and a
 * bar shows that something is heard. The returned function says whether to join with the
 * microphone on, and lets go of it.
 */
export function mountMicCheck(section: HTMLElement): () => boolean {
  const tick = section.querySelector("input")!;
  const meter = section.querySelector("meter")!;
  const note = section.querySelector<HTMLElement>(".note")!;
  let stop = (): void => {};
  let heard = false;
  /** Which tick is the current one: the browser may answer after it was taken back. */
  let asked = 0;
  const end = (): void => {
    asked++;
    stop();
    stop = () => {};
    meter.hidden = true;
  };
  section.hidden = false;
  tick.checked = false;
  tick.onchange = async () => {
    end();
    heard = false;
    note.textContent = "";
    if (!tick.checked) return;
    const mine = asked;
    try {
      note.textContent = "Your browser asks for the microphone.";
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = (): void => stream.getTracks().forEach((track) => track.stop());
      if (mine !== asked) return release();
      heard = true;
      stop = release;
      note.textContent = "Say something: the bar moves. Headphones are best.";
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      meter.hidden = false;
      const timer = setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        meter.value = Math.min(Math.max(...samples.map((s) => Math.abs(s - 128))) / 64, 1);
      }, 100);
      stop = () => {
        clearInterval(timer);
        release();
        void context.close().catch(() => {});
      };
    } catch {
      // A missing meter does not take the microphone away.
      if (mine !== asked || heard) return;
      tick.checked = false;
      note.textContent = "No microphone. You can still hear the others and write in the chat.";
    }
  };
  return () => {
    end();
    return heard && tick.checked;
  };
}
