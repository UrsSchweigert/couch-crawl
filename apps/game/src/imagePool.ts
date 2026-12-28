/** Images used again in every frame, for lights and particles that come and go. */
import type Phaser from "phaser";

type Image = Phaser.GameObjects.Image;

/** `next` for each one that is shown in a frame, then `done`. */
export class Pool {
  private readonly images: Image[] = [];
  private used = 0;
  private shown = 0;

  constructor(private readonly make: () => Image) {}

  next(): Image {
    return (this.images[this.used++] ??= this.make()).setVisible(true);
  }

  /** Lets go of them all. */
  clear(): void {
    for (const image of this.images.splice(0)) image.destroy();
    this.used = 0;
    this.shown = 0;
  }

  done(): void {
    for (let i = this.used; i < this.shown; i++) this.images[i]!.setVisible(false);
    this.shown = this.used;
    this.used = 0;
  }
}
