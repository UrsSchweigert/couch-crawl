/** The floors by number: 0 is the surface. Generated and named in packages/sim, which holds this to it. */
export const LAST_HALL = 10;
/** All four bosses at once, under the two floors of the Old Foundry. */
export const CASTING_HALL = 13;

export const isLevel = (level: unknown): level is number =>
  Number.isInteger(level) && (level as number) >= 0 && (level as number) <= CASTING_HALL;
