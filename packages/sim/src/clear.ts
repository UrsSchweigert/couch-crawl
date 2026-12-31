/** What is taken from a hero at once: a leap under way, and what abilities are doing for them. */
import type { Hero } from "./world";

/** As for a hero in no dodge and no hop: wherever one is moved, stops or falls. */
export const noDodge = (): Pick<Hero, "dodgeTicks" | "hopTicks"> => ({
  ...{ dodgeTicks: 0, hopTicks: 0 },
});

/** As for a hero for whom no ability is doing anything. */
export const noAid = (): Pick<
  Hero,
  "braceTicks" | "inspireTicks" | "guardianTicks" | "guarded"
> => ({
  ...{ braceTicks: 0, inspireTicks: 0, guardianTicks: 0, guarded: false },
});
