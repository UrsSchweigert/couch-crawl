/**
 * The colours players choose from. The first ten are safe for the colour-blind (Okabe-Ito based) and
 * go to the slots in order when nobody chooses.
 */
export const PLAYER_COLORS: readonly number[] = [
  0xe69f00, 0x56b4e9, 0x009e73, 0xf0e442, 0x0072b2, 0xd55e00, 0xcc79a7, 0xffffff, 0x999999,
  0x8b5cf6, 0xe5383b, 0xa3e635, 0x2dd4bf, 0xff8fc7, 0xa0622d, 0xc4b5fd,
];

/** Players choose by number: nothing else is taken from them. */
export const isColor = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < PLAYER_COLORS.length;
