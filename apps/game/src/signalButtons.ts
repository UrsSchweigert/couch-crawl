/** The buttons "To me" and "Help", which also the keys G and R press. */
import { SIGNALS, SIGNAL_COOLDOWN_MS, type Signal } from "@couch-crawl/protocol";

export class SignalButtons {
  private readonly buttons: Record<Signal, HTMLButtonElement>;

  constructor(private readonly send: (signal: Signal) => void) {
    this.buttons = Object.fromEntries(
      SIGNALS.map((signal) => {
        const button = document.querySelector<HTMLButtonElement>(`#signal-${signal}`)!;
        button.onclick = () => {
          this.press(signal);
          // Or Space would press it again instead of attacking.
          button.blur();
        };
        return [signal, button];
      }),
    ) as Record<Signal, HTMLButtonElement>;
  }

  /** Online only: alone there is nobody to call. */
  show(): void {
    for (const signal of SIGNALS) this.buttons[signal].hidden = false;
  }

  press(signal: Signal): void {
    const button = this.buttons[signal];
    if (button.hidden || button.disabled) return;
    this.send(signal);
    button.disabled = true;
    setTimeout(() => (button.disabled = false), SIGNAL_COOLDOWN_MS);
  }
}
