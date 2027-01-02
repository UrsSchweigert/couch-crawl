import { accountBookings, accountPictures, accountPlayed } from "./bookings";
import { mailProgram } from "./invitations";
import { mediaFromEnv } from "./livekit";
import { startGameServer } from "./server";

const server = await startGameServer({
  // Not `PORT`: tools that start `npm run dev` set that for the web app.
  port: Number(process.env.GAME_PORT ?? 8787),
  host: process.env.HOST ?? "127.0.0.1",
  // There is no payment yet: whoever runs the server says what its sessions may do.
  plan: process.env.SESSION_PLAN === "team" ? "team" : "trial",
  // `?floor=N` for trying out a floor; only `npm run dev` sets this.
  devFloors: process.env.DEV_FLOORS === "1",
  // On a public server: the key decides instead of SESSION_PLAN.
  createKey: process.env.CREATE_KEY || undefined,
  // Voice chat, only where LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET are set.
  media: mediaFromEnv(process.env),
  // Booked links open only where the account service is named (`npm run dev:account`).
  ...(process.env.ACCOUNT_URL && process.env.ACCOUNT_KEY
    ? {
        bookings: accountBookings(process.env.ACCOUNT_URL, process.env.ACCOUNT_KEY),
        pictures: accountPictures(process.env.ACCOUNT_URL, process.env.ACCOUNT_KEY),
        played: accountPlayed(process.env.ACCOUNT_URL, process.env.ACCOUNT_KEY),
      }
    : {}),
  // The connection test of a team lead: the same key signs its tickets.
  checkKey: process.env.ACCOUNT_KEY || undefined,
  // Set on AWS: what the team lead has decided about players outlives a restart.
  decisionFile: process.env.DECISION_FILE || undefined,
  // So does the run, from the start of the floor.
  runFolder: process.env.RUN_FOLDER || undefined,
  // Set on AWS only: anywhere else invitations are not sent.
  ...(process.env.MAIL_SOCKET ? { invitations: mailProgram(process.env.MAIL_SOCKET) } : {}),
});
// A stop or a restart ends the voice rooms too. Twice the signal ends at once.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void server.close().finally(() => process.exit(0)));
}
console.log(`game server listening on port ${server.port}, Node.js ${process.versions.node}`);
