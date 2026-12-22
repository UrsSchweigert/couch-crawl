import { startGameServer } from "./server";

const server = await startGameServer({
  // Not `PORT`: tools that start `npm run dev` set that for the web app.
  port: Number(process.env.GAME_PORT ?? 8787),
  host: process.env.HOST ?? "127.0.0.1",
});
console.log(`game server listening on port ${server.port}`);
