/**
 * The colours players choose from, muted to suit the dungeon. The first ten follow the hues of the
 * colour-blind safe Okabe-Ito set and go to the slots in order when nobody chooses.
 */
export const PLAYER_COLORS: readonly number[] = [
  0xb8741a, 0x5b8fae, 0x2f7a5c, 0xbfa93a, 0x2b5684, 0x9c4318, 0x8f5576, 0xcfc6b0, 0x6b6e70,
  0x63479c, 0x99262b, 0x718f2c, 0x2a8c85, 0xbb7286, 0x6b4526, 0x948ab3,
];

/** Players choose by number: nothing else is taken from them. */
export const isColor = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < PLAYER_COLORS.length;
