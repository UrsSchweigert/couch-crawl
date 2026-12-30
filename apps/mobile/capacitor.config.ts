import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  // For good: the stores never let an app change it once it is published.
  appId: "com.wickwardens.lead",
  appName: "Wickwardens Lead",
  webDir: "dist",
  backgroundColor: "#0c0a0d",
  // The page's origin is https://localhost on Android and capacitor://localhost on iPhones.
  server: { androidScheme: "https", hostname: "localhost" },
  plugins: {
    // The phone sends the requests, not the web view: AWS takes no capacitor:// address among the
    // ones a browser page may call the account service from (infra/aws/create.py).
    CapacitorHttp: { enabled: true },
    SystemBars: { style: "DARK", initialViewportFitValueHint: "cover" },
  },
};

export default config;
