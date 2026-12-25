import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { policy, privacyFrom, serversFrom } from "./build";

const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const building = command === "build";
  const servers = building ? serversFrom(env, mode === "test") : undefined;
  return {
    root: at("."),
    base: "./",
    publicDir: at("../admin/public"),
    server: { port: 5175, strictPort: true },
    build: { outDir: "dist", emptyOutDir: true },
    plugins: [
      {
        name: "app-page",
        transformIndexHtml: (html: string) =>
          html
            .replace(/<!-- privacy:[\s\S]*?-->/, () =>
              privacyFrom(readFileSync(at("../admin/account.html"), "utf8")),
            )
            .replace(/<!-- policy:[\s\S]*?-->/, () =>
              servers
                ? `<meta http-equiv="Content-Security-Policy" content="${policy(servers)}" />`
                : "",
            ),
      },
    ],
  };
});
