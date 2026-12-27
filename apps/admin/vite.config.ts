import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { homeScreen } from "./home/plugin";

const page = (name: string): string => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  // A public site gets the account pages only once there is an account service for them.
  const publicSite = Boolean(env.VITE_SERVER_URL || env.VITE_START_URL);
  const accounts = !publicSite || Boolean(env.VITE_ACCOUNT_URL);
  return {
    base: "./",
    plugins: [homeScreen(accounts)],
    // Next to the game's 5173; the invite link points there.
    server: { port: 5174, strictPort: true },
    build: {
      outDir: "dist",
      rollupOptions: {
        input: {
          controls: page("index.html"),
          ...(accounts
            ? {
                account: page("account.html"),
                operator: page("operator.html"),
                overview: page("overview.html"),
                check: page("check.html"),
              }
            : {}),
        },
      },
    },
  };
});
