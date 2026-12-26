/**
 * The account service runs in at most two copies at once (`infra/aws/create.py`). AWS refuses a call
 * beyond them before the service sees it: such a call has done nothing, so it can always be made again.
 */

/** How many calls the service takes at once, so no page makes more. */
export const ACCOUNT_CALLS = 2;

/** Before each next try, at least half of it; about ten seconds in all. */
export const REFUSED_AGAIN_MS = [400, 800, 1600, 3000, 5000] as const;

interface Answer {
  status: number;
  clone(): { json(): Promise<unknown> };
}

/** Refused by AWS. The service's own "too many" says why in `error`, and stands. */
async function wasRefused(answer: Answer): Promise<boolean> {
  if (answer.status !== 429) return false;
  const said = (await answer
    .clone()
    .json()
    .catch(() => undefined)) as { error?: unknown } | null | undefined;
  return typeof said?.error !== "string";
}

/** Asks again while AWS refuses the call; the last answer if it never gets through. */
export async function throughLimit<A extends Answer>(
  ask: () => Promise<A>,
  sleep = (ms: number): Promise<unknown> => new Promise((done) => setTimeout(done, ms)),
): Promise<A> {
  for (const ms of REFUSED_AGAIN_MS) {
    const answer = await ask();
    if (!(await wasRefused(answer))) return answer;
    // Not all at the same moment again.
    await sleep(ms * (0.5 + Math.random() / 2));
  }
  return ask();
}

/** Lets through so many at once; the others wait their turn. */
export function queue(most: number): <T>(work: () => Promise<T>) => Promise<T> {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async (work) => {
    if (running < most) running++;
    // Whoever is done hands over its place.
    else await new Promise<void>((go) => waiting.push(go));
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}
