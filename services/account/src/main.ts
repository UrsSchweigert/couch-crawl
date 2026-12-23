/**
 * Local mode only: everything is kept in memory, mails are printed to the console and credits cost
 * nothing.
 */
import { randomBytes } from "node:crypto";
import { MemoryDatabase } from "./database";
import { consoleMail } from "./mail";
import { MemoryPictures } from "./pictures";
import { startAccountServer } from "./server";
import { fakeStore } from "./store";

const database = new MemoryDatabase();
// Open around the clock, with a host, so that there is something to book; the operator can change
// it.
const allWeek = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: 0, to: 1440 }));
await database.atomically((tx) =>
  tx.putOpening({
    windows: allWeek,
    hosting: allWeek,
    closed: [],
    capacity: 1,
  }),
);

const server = await startAccountServer({
  port: Number(process.env.ACCOUNT_PORT ?? 8788),
  database,
  mail: consoleMail,
  store: fakeStore,
  pictures: new MemoryPictures(),
  key: randomBytes(32).toString("hex"),
  operators: (process.env.OPERATOR_EMAILS ?? "operator@example.test").split(","),
  site: process.env.SITE_URL ?? "http://localhost:5173/",
  accountPage: process.env.ACCOUNT_PAGE ?? "http://localhost:5174/account.html",
  // The same as the game server's; without it no booked link opens (`npm run dev:account`).
  serverKey: process.env.ACCOUNT_KEY,
});
console.log(`account service (local mode) listening on port ${server.port}`);
