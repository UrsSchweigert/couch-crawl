/**
 * How much of the art of the start is here. The build says how large its files are (vite.config.ts):
 * a server that packs them does not. No DOM, so it is tested in Node.
 */

/** `atlas/a.webp:123 bc7/a.bc7:456`, as in the page. */
export function readSizes(text: string): Map<string, number> {
  const pairs = text
    .split(" ")
    .filter(Boolean)
    .map((entry) => entry.split(":"));
  return new Map(pairs.map(([file, size]) => [`assets/${file!}`, Number(size)]));
}

export class ArtProgress {
  private readonly files = new Map<string, { size: number; got: number }>();

  constructor(private readonly sizes: ReadonlyMap<string, number>) {}

  /** It is wanted. One of unknown size counts little. */
  add(url: string): void {
    this.files.set(url, { size: this.sizes.get(url) || 1, got: 0 });
  }

  got(url: string, bytes: number): void {
    const file = this.files.get(url);
    if (file) file.got = Math.min(Math.max(bytes, file.got), file.size);
  }

  done(url: string): void {
    this.got(url, Infinity);
  }

  private sum(of: "size" | "got"): number {
    let sum = 0;
    for (const file of this.files.values()) sum += file[of];
    return sum;
  }

  get share(): number {
    return this.files.size === 0 ? 0 : this.sum("got") / this.sum("size");
  }
}
