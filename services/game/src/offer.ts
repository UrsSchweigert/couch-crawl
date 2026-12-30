/**
 * The players' vote on going on to all four bosses at once (docs/specs/foundry.md, "The vote"): the
 * same rule as at the stairs and at the merchant's. Who has a vote is for the session to say.
 */

/** What each player at the controls has said so far; undefined: nothing yet. */
export type Votes = readonly (boolean | undefined)[];

export const neededOf = (voters: number): number => Math.floor(voters / 2) + 1;

/**
 * Whether the party goes down, as soon as that is certain. `over`: the time is up, and whoever has
 * said nothing does not want to. With nobody at the controls nothing is decided before that.
 */
export function decided(votes: Votes, over: boolean): boolean | undefined {
  const [yes, no] = [true, false].map((said) => votes.filter((v) => v === said).length);
  const needed = neededOf(votes.length);
  if (votes.length > 0 && yes! >= needed) return true;
  const lost = votes.length > 0 && votes.length - no! < needed;
  return lost || over ? false : undefined;
}
