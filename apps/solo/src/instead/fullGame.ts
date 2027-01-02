/**
 * What of the app is free, and the one purchase that opens the rest for good (docs/specs/solo-app.md,
 * "The purchase"). Whether it has been bought is known by Apple's store on the device and asked there
 * at every start; the app keeps no note of its own, so a refund shuts the gate again.
 */
import { registerPlugin } from "@capacitor/core";
import { FINAL_FLOOR, RunResult, type World } from "@couch-crawl/sim";
import type * as Game from "../../../game/src/fullGame";
import { hide, write } from "../../../game/src/onPage";

/** The floors down to this one are free. Nothing else says so: texts and tests follow it. */
export const FREE_FLOORS = 2;

/** The app's own plug-in, ios/App/App/FullGamePlugin.swift. What it refuses, the store has not done. */
export interface Store {
  status(): Promise<{ owned: boolean }>;
  /** As the store writes it, in the buyer's money; none if the store does not have it for sale. */
  price(): Promise<{ price?: string }>;
  buy(): Promise<{ outcome: "bought" | "cancelled" | "pending" }>;
  /** `cancelled`: the buyer closed Apple's question for the password. */
  restore(): Promise<{ owned: boolean; cancelled?: boolean }>;
  /** Approved by a parent, bought on another device, refunded. */
  addListener(event: "changed", then: (now: { owned: boolean }) => void): Promise<unknown>;
}

export const SAYS = {
  unreachable: "The App Store does not answer. Try again later.",
  missing: "The App Store does not have this for sale right now. Try again later.",
  pending: "Waiting for approval. The rest opens by itself once that is given.",
  failed: "The purchase did not go through. You can try again.",
  nothing: "Apple found no purchase to restore.",
  unsaved: "The device did not take the save",
} as const;

export class FullGame {
  owned = false;
  price: string | undefined;
  /** What there is to say, or empty. */
  words = "";
  /** The store has been asked and has not answered yet. */
  busy = false;
  /** Of that: money may be changing hands, so the screen is not to be left. */
  buying = false;
  /** Draws what is being shown of it. */
  private draw: () => void = () => {};

  constructor(private readonly store: Store) {
    const know = ({ owned }: { owned: boolean }): void => {
      this.owned = owned;
      if (owned) this.words = "";
      this.draw();
    };
    store.addListener("changed", know).catch(() => {});
    this.know = know;
    this.check();
  }

  private readonly know: (now: { owned: boolean }) => void;

  /**
   * Asks what is owned: at the start, and when the app comes back, as it may have been bought
   * meanwhile. Without an answer it stays as it is, and "Restore purchase" asks again.
   */
  check(): void {
    this.store.status().then(this.know, () => {});
  }

  /** From now on `draw` is told of every change, and nobody else. */
  show(draw: () => void): void {
    this.draw = draw;
    if (this.words !== SAYS.pending) this.words = "";
    draw();
  }

  say(words: string): void {
    this.words = words;
    this.draw();
  }

  /** Asks for the price if it is not known. */
  look(): Promise<void> {
    if (this.price !== undefined) return Promise.resolve();
    return this.ask(SAYS.unreachable, async () => {
      this.price = (await this.store.price()).price;
      return this.price === undefined ? SAYS.missing : "";
    });
  }

  buy(): Promise<void> {
    return this.ask(SAYS.failed, async () => {
      this.buying = true;
      try {
        const { outcome } = await this.store.buy();
        if (outcome === "bought") this.owned = true;
        return outcome === "pending" ? SAYS.pending : "";
      } finally {
        this.buying = false;
      }
    });
  }

  restore(): Promise<void> {
    return this.ask(SAYS.unreachable, async () => {
      const { owned, cancelled } = await this.store.restore();
      this.owned = owned;
      return owned || cancelled ? "" : SAYS.nothing;
    });
  }

  /** One thing at a time; `what` gives the words for afterwards, `failed` is said if it cannot. */
  private async ask(failed: string, what: () => Promise<string>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.say("");
    const words = await what().catch(() => failed);
    this.busy = false;
    // Approval may have come meanwhile.
    this.say(this.owned ? "" : words);
  }
}

/** The run is below the free floors, or on the stairs down from the last of them. */
export const beyondFree = ({ room, travel, clearedTicks, result }: World): boolean =>
  // A run that is over may be looked at, and played again from the top.
  result === RunResult.None &&
  (room.level ?? 0) + (clearedTicks > 0 && travel === 1 ? 1 : 0) > FREE_FLOORS;

const full = new FullGame(registerPlugin<Store>("FullGame"));
// Not where the tests of the logic run.
globalThis.document?.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") full.check();
});

/** The screen of the purchase. `words`: on the way out; `then`: once it is bought. */
function showUnlock(note: string, words: string, back: () => void, then: () => void): void {
  const panel = document.querySelector<HTMLElement>("#unlock")!;
  const button = (name: string): HTMLButtonElement =>
    panel.querySelector<HTMLButtonElement>(`.${name}`)!;
  const [main, restore, out] = [button("main"), button("restore"), button("leads-back")];
  const said = panel.querySelector<HTMLElement>(".said")!;
  write(
    panel.querySelector(".what")!,
    `Floors ${FREE_FLOORS + 1} to ${FINAL_FLOOR}, their bosses and the end of the story, then the Old Foundry and all four bosses at once. ` +
      `You pay once, and it is yours for good.${note}`,
  );
  write(out, words);
  out.onclick = back;
  main.onclick = () => void (full.price === undefined ? full.look() : full.buy());
  restore.onclick = () => void full.restore();
  panel.hidden = false;
  full.show(() => {
    if (full.owned) return then();
    const { busy, buying, price } = full;
    write(main, busy ? "One moment" : price === undefined ? "Try again" : `Buy for ${price}`);
    main.disabled = restore.disabled = busy;
    out.disabled = buying;
    write(said, full.words);
    hide(said, full.words === "");
  });
  void full.look();
}
const hideUnlock = (): void => {
  document.querySelector<HTMLElement>("#unlock")!.hidden = true;
  full.show(() => {});
};

export const gate: Game.Gate = {
  shut: false,
  ways: undefined,
  holds: (world) => !full.owned && beyondFree(world),
  locks: (level) => !full.owned && level > FREE_FLOORS,
  follow(world) {
    const { ways } = this;
    const shut = this.holds(world);
    if (!ways || shut === this.shut) return;
    this.shut = shut;
    if (!shut) return hideUnlock();
    ways.shuts();
    showUnlock(
      " Your run goes on right here.",
      "Back to the start",
      () => {
        if (!ways.leave()) full.say(SAYS.unsaved);
      },
      // The next frame opens it.
      () => {},
    );
  },
};

export const fullGameRows: typeof Game.fullGameRows = (again) => {
  const [part, title, box, said] = [
    document.createElement("section"),
    document.createElement("h2"),
    document.createElement("div"),
    document.createElement("p"),
  ];
  title.textContent = "Full game";
  box.className = "rows";
  said.setAttribute("role", "status");
  const back = (): void => {
    hideUnlock();
    again();
  };
  const unlock = (): void => {
    document.querySelector<HTMLElement>("#leaf")!.hidden = true;
    showUnlock("", "Back", back, back);
  };
  for (const [name, act] of [
    ["Unlock the full game", unlock],
    ["Restore purchase", () => void full.restore()],
  ] as const) {
    const [row, words] = [document.createElement("button"), document.createElement("span")];
    row.type = "button";
    words.textContent = name;
    row.append(words);
    row.onclick = act;
    box.append(row);
  }
  part.append(title, box, said);
  full.show(() => {
    hide(box, full.owned);
    write(said, full.owned ? "Unlocked for good." : full.busy ? "One moment." : full.words);
    hide(said, said.textContent === "");
  });
  return [part];
};
