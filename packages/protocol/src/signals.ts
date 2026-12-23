/** The two calls a player can send to the others: "to me" to everyone, "help" to the healers. */
export const SIGNALS = ["here", "help"] as const;
export type Signal = (typeof SIGNALS)[number];

/** One of each kind per player in this long. */
export const SIGNAL_COOLDOWN_MS = 5000;
/** The server takes the next one this much sooner: the network delays one call more than another. */
export const SIGNAL_SLACK_MS = 500;
/** How long those who get one see its marker. */
export const SIGNAL_SHOWN_MS = 8000;

export const isSignal = (value: unknown): value is Signal => SIGNALS.includes(value as Signal);
