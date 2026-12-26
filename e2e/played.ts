/** Sessions that have been played, for the tests of the account page and of the app. */
import { nothingPlayed, type Played } from "@couch-crawl/protocol";

/** The first from before the counts of bosses, quests and secrets; nobody came to the last. */
export const PLAYED: readonly (Partial<Played> | undefined)[] = [
  { players: 4, minutes: 95, floor: 4, runs: 2 },
  { players: 5, minutes: 208, floor: 10, runs: 2, won: 1, bosses: 4, quests: 2, secrets: 5 },
  { players: 5, minutes: 172, floor: 7, runs: 1, bosses: 2, quests: 3, secrets: 6 },
  undefined,
];

/** Tells the account service at `port` how the session behind `link` was played. */
export async function tellPlayed(port: number, link: string, played: Partial<Played>) {
  const code = new URL(link).searchParams.get("code")!;
  return fetch(`http://127.0.0.1:${port}/session/${code}/played`, {
    method: "POST",
    headers: { "X-Server-Key": "test server key" },
    body: JSON.stringify({ id: "0123456789abcdef", ...nothingPlayed(), ...played }),
  });
}
