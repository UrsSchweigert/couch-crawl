/**
 * Pictures of a session (docs/specs/pictures.md): when the server asks for one, the next frame is
 * drawn without anything that names a player, and a copy of it is sent in.
 */
import { gameServer } from "@couch-crawl/admin/config";
import { PICTURE_DAYS, type Pictures } from "@couch-crawl/protocol";
import type Phaser from "phaser";

/** `Phaser.Core.Events.POST_RENDER`: the frame is drawn, and not yet on the screen. */
const DRAWN = "postrender";
/** A tab that was hidden draws again when the scene is long over. */
const STALE_MS = 2000;
const SHOWN_MS = 20_000;

/** Hides what is written on the scene, and all that lies over it. Returns how to undo it. */
export function withoutWords(
  things: readonly Phaser.GameObjects.GameObject[],
  over: number,
): () => void {
  type Drawn = Phaser.GameObjects.GameObject & { visible: boolean; depth: number };
  const hidden = (things as readonly Drawn[]).filter(
    (thing) => thing.visible && (thing.type === "Text" || thing.depth >= over),
  );
  for (const thing of hidden) thing.visible = false;
  return () => {
    for (const thing of hidden) thing.visible = true;
  };
}

export class PictureTaker {
  private wanted: { ticket: string; at: number } | undefined;
  private worker: Worker | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    /** From this depth on nothing belongs to the scene. */
    private readonly over: number,
    private readonly send: (ticket: string, picture: Blob) => void,
  ) {}

  /** The server wants one of what is on the screen now. */
  ask(ticket: string): void {
    this.wanted = { ticket, at: performance.now() };
  }

  /** At the end of every update: takes the frame that is about to be drawn, if one is wanted. */
  frame(): void {
    const { wanted, scene } = this;
    if (!wanted) return;
    this.wanted = undefined;
    if (performance.now() - wanted.at > STALE_MS) return;
    if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return;
    const show = withoutWords(scene.children.list, this.over);
    scene.game.events.once(DRAWN, () => {
      show();
      // Now, before the browser puts the frame on the screen and forgets it. The copy stays with
      // the graphics chip; the worker reads it.
      createImageBitmap(scene.game.canvas).then(
        (frame) => this.pack(wanted.ticket, frame),
        () => {},
      );
    });
  }

  private pack(ticket: string, frame: ImageBitmap): void {
    this.worker ??= new Worker(new URL("./pictureWorker.ts", import.meta.url), { type: "module" });
    // The server asks for one at a time.
    this.worker.onmessage = ({ data }: MessageEvent<Blob | undefined>) => {
      if (data) this.send(ticket, data);
    };
    this.worker.postMessage(frame, [frame]);
  }
}

export function sendPicture(code: string, ticket: string, picture: Blob): void {
  fetch(`${gameServer().http}/sessions/${encodeURIComponent(code)}/pictures`, {
    method: "POST",
    headers: { "X-Ticket": ticket },
    body: picture,
    // The game goes on without.
  }).catch(() => {});
}

export const PICTURES_TEXT =
  "The game takes pictures of the best fights, as a player sees them. They show no names, chat or " +
  "voice. Only your team lead and the organiser see them, and our copies are deleted after " +
  `${PICTURE_DAYS} days. Your team lead can switch this off.`;

/** What the players are told: when they come in, whenever it changes, and in the help. */
export class PicturesNote {
  private readonly line = document.querySelector<HTMLElement>("#pictures")!;
  private readonly help = document.querySelector<HTMLElement>("#help .pictures")!;
  private told: Pictures = "none";
  private timer: ReturnType<typeof setTimeout> | undefined;

  show(pictures: Pictures): void {
    if (pictures === this.told) return;
    // Off from the beginning is no news.
    const news = pictures === "on" || this.told === "on";
    this.told = pictures;
    const on = pictures === "on";
    this.help.textContent = on ? PICTURES_TEXT : "";
    this.help.hidden = !on;
    if (!news) return;
    clearTimeout(this.timer);
    this.line.textContent = on
      ? PICTURES_TEXT
      : "Pictures are switched off. Those of this session are deleted.";
    this.line.hidden = false;
    this.timer = setTimeout(() => (this.line.hidden = true), SHOWN_MS);
  }
}
