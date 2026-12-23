/** Makes a JPEG out of a frame of the game, beside the game: reading and packing it take a while. */
import { MAX_PICTURE_BYTES, PICTURE_HEIGHT, PICTURE_WIDTH } from "@couch-crawl/protocol";

const QUALITIES = [0.85, 0.7, 0.5, 0.3];

async function pack(frame: ImageBitmap): Promise<Blob | undefined> {
  const canvas = new OffscreenCanvas(PICTURE_WIDTH, PICTURE_HEIGHT);
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(frame, 0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
  frame.close();
  for (const quality of QUALITIES) {
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
    if (blob.size <= MAX_PICTURE_BYTES) return blob;
  }
  return undefined;
}

self.onmessage = ({ data }: MessageEvent<ImageBitmap>) => {
  pack(data).then(
    (blob) => self.postMessage(blob),
    // This browser cannot: then there is no picture.
    () => self.postMessage(undefined),
  );
};
