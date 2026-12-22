/**
 * Which rejoin token a tab presents. A tab holds a browser lock named after its token while
 * it lives, so a token whose lock is held belongs to another open tab. No DOM, so it is
 * tested in Node.
 */
export interface Identity {
  token: string | undefined;
  /** No open tab owns the token: the server may close a connection still using it. */
  takeover: boolean;
}

/**
 * `claim` tries to take the lock for a token: true if this tab now holds it, false if another
 * tab does, undefined if the browser has no locks (plain http on another host).
 */
export async function chooseIdentity(
  tabToken: string | undefined,
  browserToken: string | undefined,
  claim: (token: string) => Promise<boolean | undefined>,
): Promise<Identity> {
  // The tab's own token first: a reload, or a copy made by "duplicate tab".
  for (const token of [tabToken, browserToken]) {
    if (token === undefined) continue;
    const held = await claim(token);
    if (held === true) return { token, takeover: true };
    // Without locks only the tab's own storage tells a reload from a second tab.
    if (held === undefined) return { token, takeover: token === tabToken };
  }
  return { token: undefined, takeover: false };
}
