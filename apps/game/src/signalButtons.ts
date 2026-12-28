/**
 * The buttons "To me" and "Rescue needed", also the keys G and R: on until pressed again, or until
 * the server ends a call for rescue because the trouble is over.
 */
import { SIGNALS, type Signal } from "@couch-crawl/protocol";

export class SignalButtons {
  private readonly buttons: Record<Signal, HTMLButtonElement>;

  constructor(private readonly send: (signal: Signal, on: boolean) => void) {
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
  show(signals: readonly Signal[] = SIGNALS): void {
    for (const signal of signals) this.buttons[signal].hidden = false;
  }

  /** The server answers, and only then the button shows the new state. */
  press(signal: Signal): void {
    const button = this.buttons[signal];
    if (!button.hidden) this.send(signal, button.ariaPressed !== "true");
  }

  /** Once per drawn frame. */
  reflect(on: (signal: Signal) => boolean): void {
    for (const signal of SIGNALS) {
      const pressed = String(on(signal));
      if (this.buttons[signal].ariaPressed !== pressed) this.buttons[signal].ariaPressed = pressed;
    }
  }
}
