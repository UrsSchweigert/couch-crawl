/** The pictures of one session, for its team lead and for the operator (docs/specs/pictures.md). */
import type { AccountApi, Booking } from "./api";
import { confirmer, element } from "./ui";
import { timeOfDay } from "./words";

export interface GalleryPage {
  api: AccountApi;
  list: HTMLElement;
  /** Runs one thing that was asked for, with its button off and its refusal on the page. */
  act(button: HTMLButtonElement | null, work: () => Promise<void>): Promise<void>;
  /** One was deleted. */
  changed(): Promise<void>;
  /** With a tick at each, which says that it goes into the mail. */
  ticked?: () => void;
}

const jpegUrl = (base64: string): string => {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
};

export function gallery({ api, list, act, changed, ticked }: GalleryPage) {
  let booking: Booking | undefined;
  /** By picture: where the browser has it. */
  const urls = new Map<string, string>();
  const left = new Set<string>();
  const confirm = confirmer(() => render());
  /** Goes up with every other session: an answer for the one before is not wanted. */
  let turn = 0;

  const pictures = () => booking?.pictures?.list ?? [];

  function item(id: string, at: string, index: number): HTMLLIElement {
    const row = element("li");
    const name = `Picture ${index + 1}, ${timeOfDay(at)}`;
    const url = urls.get(id);
    if (url) {
      const image = element("img");
      image.src = url;
      image.alt = name;
      row.append(image);
    } else row.append(element("p", `${name} is loading…`));
    const acts = element("div", "", "acts");
    if (ticked) {
      const label = element("label", "", "check");
      const tick = element("input");
      tick.type = "checkbox";
      tick.checked = !left.has(id);
      tick.onchange = () => {
        if (tick.checked) left.delete(id);
        else left.add(id);
        ticked();
      };
      label.append(tick, ` Attach picture ${index + 1}`);
      acts.append(label);
    }
    if (url) {
      const save = element("a", "Save");
      save.href = url;
      save.download = `couch-crawl-${index + 1}.jpg`;
      save.setAttribute("aria-label", `Save picture ${index + 1}`);
      acts.append(save);
    }
    const remove = element("button");
    remove.type = "button";
    confirm.twice(remove, id, "Delete", () => {
      const from = booking!.id;
      void act(remove, async () => {
        await api.deletePicture(from, id);
        await changed();
      });
    });
    remove.setAttribute("aria-label", `${remove.textContent} picture ${index + 1}`);
    acts.append(remove);
    row.append(acts);
    return row;
  }

  function render(): void {
    list.replaceChildren(...pictures().map(({ id, at }, index) => item(id, at, index)));
  }

  /** One after the other: together they are a few megabytes. */
  async function load(): Promise<void> {
    const mine = turn;
    for (const { id } of pictures()) {
      if (urls.has(id)) continue;
      const { jpeg } = await api.picture(booking!.id, id);
      if (mine !== turn) return;
      urls.set(id, jpegUrl(jpeg));
      render();
    }
  }

  function close(): void {
    turn++;
    booking = undefined;
    left.clear();
    confirm.reset();
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
    list.replaceChildren();
  }

  return {
    get booking(): Booking | undefined {
      return booking;
    },
    open(of: Booking): void {
      close();
      booking = of;
      render();
      void act(null, load);
    },
    /** The bookings were loaded again: there may be more or fewer pictures. */
    follow(all: readonly Booking[]): void {
      if (!booking) return;
      const now = all.find((b) => b.id === booking!.id);
      const ids = (of: Booking | undefined) => of?.pictures?.list.map((p) => p.id).join();
      const same = ids(now) === ids(booking);
      booking = now;
      if (same) return;
      turn++;
      render();
      void act(null, load);
    },
    /** Those with a tick. */
    chosen: (): string[] =>
      pictures()
        .map(({ id }) => id)
        .filter((id) => !left.has(id)),
    close,
  };
}
