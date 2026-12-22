import { startGameServer } from "./server";

const server = await startGameServer({
  port: Number(process.env.PORT ?? 8787),
  host: process.env.HOST ?? "127.0.0.1",
});
console.log(`game server listening on port ${server.port}`);
