/** Reliable messages between the game server and its peers, sent as JSON text. */

export type ServerMessage =
  /** Sent once to a player who got a hero. */
  | { type: "welcome"; code: string; slot: number }
  /** All 10 hero slots are taken. */
  | { type: "full" };

export function encodeMessage(message: ServerMessage): string {
  return JSON.stringify(message);
}

/** Returns undefined for anything that is not a well-formed server message. */
export function decodeServerMessage(text: string): ServerMessage | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const m = value as Record<string, unknown>;
  if (m.type === "full") return { type: "full" };
  if (m.type === "welcome" && typeof m.code === "string" && Number.isInteger(m.slot)) {
    return { type: "welcome", code: m.code, slot: m.slot as number };
  }
  return undefined;
}
