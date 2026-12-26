/** The words before a session is ended, and after. No DOM, so they are tested in Node. */

/** Whether an ended session can be opened again: while there is time. */
export const canReopen = (endsAt: number | undefined, now: number): boolean =>
  endsAt === undefined || endsAt > now;

/** Whether a session that no longer answers is over, by the last that was heard of it. */
export const isOver = (phase: string, endsAt: number | undefined, now: number): boolean =>
  phase === "ended" || (endsAt !== undefined && endsAt <= now);

const clock = (time: number): string =>
  new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** What the lead is told before the session ends for everybody. */
export function beforeEnding(booked: boolean, endsAt: number | undefined, now: number): string {
  const minutes = endsAt === undefined ? 0 : Math.max(0, Math.floor((endsAt - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  const left = hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
  const what = booked ? "This ends your booking" : "This ends the session";
  const early = minutes > 0 ? `, although ${left} are left` : "";
  return (
    `${what} for everybody${early}: all players are sent out and see the final screen with the awards. ` +
    "For another run with the same team, choose New run instead."
  );
}

/** What the lead is told afterwards. */
export const afterEnding = (endsAt: number | undefined, now: number): string =>
  canReopen(endsAt, now)
    ? `The players see the final screen. Ended by mistake? You can open the session again${endsAt === undefined ? "" : ` until ${clock(endsAt)}`}. It starts in the lobby, and everybody has to reload their page.`
    : "The time of this session is over.";
