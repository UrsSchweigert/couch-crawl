/** Keeps the names over heroes who stand together from covering one another. No Phaser. */

/** A name: `x` is its middle, `y` its lower edge. */
export interface NameTag {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The height for each name, in the order given. The lowest on the screen stays where it is, the
 * others move up as far as they must.
 */
export function spreadNames(tags: readonly NameTag[]): number[] {
  const heights = tags.map((tag) => tag.y);
  const placed: NameTag[] = [];
  const order = tags.map((_, i) => i).sort((a, b) => tags[b]!.y - tags[a]!.y || a - b);
  for (const i of order) {
    const tag = { ...tags[i]! };
    let hit: NameTag | undefined;
    while (
      (hit = placed.find(
        (other) =>
          Math.abs(other.x - tag.x) < (other.width + tag.width) / 2 &&
          tag.y > other.y - other.height &&
          other.y > tag.y - tag.height,
      ))
    ) {
      tag.y = hit.y - hit.height;
    }
    placed.push(tag);
    heights[i] = tag.y;
  }
  return heights;
}
