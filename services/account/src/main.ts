/**
 * Local mode only: everything is kept in memory, mails are printed to the console and nothing costs
 * anything. With `STRIPE=fake` payments go through a stand-in for Stripe on this computer.
 */
import { randomBytes } from "node:crypto";
import { MemoryDatabase } from "./database";
import { consoleMail } from "./mail";
import { MemoryPictures } from "./pictures";
import { startAccountServer } from "./server";
import { fakeStore } from "./store";
import { FAKE_KEYS, FakeStripe } from "./stripe/fake";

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

const port = Number(process.env.ACCOUNT_PORT ?? 8788);
const stripe =
  process.env.STRIPE === "fake"
    ? await new FakeStripe({ webhook: `http://127.0.0.1:${port}/stripe` }).start()
    : undefined;
if (stripe) console.log(`a stand-in for Stripe listens on ${stripe.url}`);

const server = await startAccountServer({
  port,
  database,
  mail: consoleMail,
  ...(stripe
    ? { stripe: { mode: stripe.mode, url: stripe.url, keys: async () => FAKE_KEYS } }
    : { store: fakeStore }),
  pictures: new MemoryPictures(),
  key: randomBytes(32).toString("hex"),
  operators: (process.env.OPERATOR_EMAILS ?? "operator@example.test").split(","),
  site: process.env.SITE_URL ?? "http://localhost:5173/",
  accountPage: process.env.ACCOUNT_PAGE ?? "http://localhost:5174/account.html",
  // The same as the game server's; without it no booked link opens (`npm run dev:account`).
  serverKey: process.env.ACCOUNT_KEY,
});
console.log(`account service (local mode) listening on port ${server.port}`);
