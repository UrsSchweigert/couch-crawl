import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  // For good: the store never lets an app change it once it is published.
  appId: "com.wickwardens.game",
  appName: "Wickwardens",
  webDir: "dist",
  backgroundColor: "#0c0a0d",
  // No status bar and no line at the lower edge over the game.
  plugins: { SystemBars: { hidden: true } },
};

export default config;
