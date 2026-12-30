/** The floors by number: 0 is the surface. Generated and named in packages/sim, which holds this to it. */
export const LAST_HALL = 10;
/** All four bosses at once; the two floors above it are still to come. */
export const CASTING_HALL = 13;

export const isLevel = (level: unknown): level is number =>
  Number.isInteger(level) &&
  (((level as number) >= 0 && (level as number) <= LAST_HALL) || level === CASTING_HALL);
