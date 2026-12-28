/**
 * Atlas pages at half their size, for phones: a quarter of the graphics memory. A figure is drawn at
 * its size in the room whatever its canvas (`fit` in art.ts), so only the frames have to follow.
 */
type Numbers = Readonly<Record<string, number>>;

const half = (box: Numbers): Numbers =>
  Object.fromEntries(Object.entries(box).map(([name, value]) => [name, value / 2]));

/** The frames of a page (tools/blender/pack.py), as they lie on the smaller copy. */
export function halfFrames(page: object): object {
  const { frames, ...rest } = page as { frames: Record<string, Record<string, unknown>> };
  const smaller = Object.entries(frames).map(([name, frame]) => [
    name,
    Object.fromEntries(
      Object.entries(frame).map(([key, value]) => [
        key,
        // A frame also says which armour a weapon goes under, as a list.
        typeof value === "object" && !Array.isArray(value) ? half(value as Numbers) : value,
      ]),
    ),
  ]);
  return { ...rest, frames: Object.fromEntries(smaller) as object };
}

/** For a phone that does not know the compressed copies: the original page, made smaller here. */
export function halfPicture(picture: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(picture.naturalWidth / 2);
  canvas.height = Math.ceil(picture.naturalHeight / 2);
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, picture.naturalWidth / 2, picture.naturalHeight / 2);
  return canvas;
}
