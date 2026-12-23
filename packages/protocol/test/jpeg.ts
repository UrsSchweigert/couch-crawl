/** Made-up JPEG files for the tests: right in form, with no picture in them. */
import { PICTURE_HEIGHT, PICTURE_WIDTH } from "../src/pictures";

export const segment = (marker: number, data: number[]): number[] => {
  const length = data.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...data];
};

export const frame = (width: number, height: number, marker = 0xc0): number[] =>
  segment(marker, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, 1, 0x22, 0]);

export const SCAN = [...segment(0xda, [1, 1, 0]), 1, 2, 0xff, 0, 3];
export const END = [0xff, 0xd9];

/** `salt` makes one that differs from the others. */
export function jpeg(
  before: number[][] = [],
  sides = frame(PICTURE_WIDTH, PICTURE_HEIGHT),
  salt = 0,
): Uint8Array {
  const tables = segment(0xdb, [0, 1, 2, salt & 0xff]);
  return new Uint8Array([0xff, 0xd8, ...before.flat(), ...tables, ...sides, ...SCAN, ...END]);
}
