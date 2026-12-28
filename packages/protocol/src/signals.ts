/** The two calls a player can send to the others: "to me" to everyone, "help" to the healers. */
export const SIGNALS = ["here", "help"] as const;
export type Signal = (typeof SIGNALS)[number];

/**
 * A call stays on until its sender turns it off, or the server does: a "help" made in trouble ends
 * with the trouble. The same one goes on again at most this often.
 */
export const SIGNAL_AGAIN_MS = 2000;

export const isSignal = (value: unknown): value is Signal => SIGNALS.includes(value as Signal);
