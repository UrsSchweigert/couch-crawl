/** What is shown about downed heroes. No Phaser, so it is tested in Node. */

/** Revive progress 0 to 1, carried in the aim angle of a downed hero. */
export function reviveProgress(aimRadians: number): number {
  const turn = Math.PI * 2;
  return (((aimRadians % turn) + turn) % turn) / turn;
}

export function announcement(state: {
  down: boolean;
  over: boolean;
  cleared: boolean;
  online: boolean;
}): string {
  if (state.over) {
    const next = state.online ? "your team lead can start a new run" : "a new run starts shortly";
    return `THE PARTY IS DOWN\n${next}`;
  }
  if (state.down) return "YOU ARE DOWN\na teammate revives you by standing next to you";
  return state.cleared ? "FLOOR CLEARED" : "";
}

/** The last ten minutes of a session, for the line at the top. */
export function timeWarning(secondsLeft: number | undefined): string {
  if (secondsLeft === undefined || secondsLeft > 600) return "";
  return secondsLeft > 60
    ? `  THE SESSION ENDS IN ${Math.ceil(secondsLeft / 60)} MINUTES`
    : `  THE SESSION ENDS IN ${secondsLeft} SECONDS`;
}
