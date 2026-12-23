/** A request that is not done. The reason is a fixed word: it never repeats what was sent. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(reason);
  }
}
