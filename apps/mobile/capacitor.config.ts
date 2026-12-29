import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  // For good: the stores never let an app change it once it is published.
  appId: "com.wickwardens.lead",
  appName: "Wickwardens Lead",
  webDir: "dist",
  backgroundColor: "#0c0a0d",
  // The page's origin is https://localhost on Android and capacitor://localhost on iPhones; the
  // account service lets those two in (infra/aws/create.py).
  server: { androidScheme: "https", hostname: "localhost" },
  plugins: { SystemBars: { style: "DARK", initialViewportFitValueHint: "cover" } },
};

export default config;
