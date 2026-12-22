/** What a session may do (D15). Enforced here, never by a client. */
export const PLANS = {
  trial: { players: 2, seconds: 60 * 60 },
  team: { players: 10, seconds: 4 * 60 * 60 },
} as const;
export type Plan = keyof typeof PLANS;
/** How long before the end everybody is warned. */
export const WARNING_SECONDS = 10 * 60;
