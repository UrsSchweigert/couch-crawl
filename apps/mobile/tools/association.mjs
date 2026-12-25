/**
 * The two files on the website that let links open the app: iPhones and Android ask for them before
 * they hand a link of the site to an app. `apps/mobile/links.json` names the developer, both values
 * public: Apple's team id, and the SHA-256 fingerprints of the key Google signs the app with. A file
 * whose value is not known yet is not written, and links then open in the browser as before.
 *
 *   node apps/mobile/tools/association.mjs <folder>      (infra/aws/publish.sh)
 */
import console from "node:console";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { URL, pathToFileURL } from "node:url";

/** Also in capacitor.config.ts and the native projects; a test compares them. */
export const APP_ID = "com.wickwardens.lead";

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/**
 * @param {{ appleTeamId: string, androidFingerprints: string[] }} known
 * @returns {Record<string, string>} by name
 */
export function associationFiles({ appleTeamId, androidFingerprints }) {
  /** @type {Record<string, string>} */
  const files = {};
  if (appleTeamId) {
    if (!/^[A-Z0-9]{10}$/.test(appleTeamId))
      throw new Error("appleTeamId has 10 letters and digits");
    // Only a session's link: the account page, which shows prices, stays in the browser (D16).
    const code = { code: "?*" };
    files["apple-app-site-association"] = json({
      applinks: {
        details: [
          {
            appIDs: [`${appleTeamId}.${APP_ID}`],
            components: [
              { "/": "/play/", "?": code },
              { "/": "/play/index.html", "?": code },
            ],
          },
        ],
      },
    });
  }
  if (androidFingerprints.length > 0) {
    if (!androidFingerprints.every((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f))) {
      throw new Error("a fingerprint is 32 pairs like 0A:1B, with colons, in capitals");
    }
    files["assetlinks.json"] = json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: APP_ID,
          sha256_cert_fingerprints: androidFingerprints,
        },
      },
    ]);
  }
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const folder = process.argv[2];
  if (!folder) throw new Error("which folder?");
  const known = JSON.parse(readFileSync(new URL("../links.json", import.meta.url), "utf8"));
  const files = Object.entries(associationFiles(known));
  if (files.length > 0) mkdirSync(folder, { recursive: true });
  for (const [name, text] of files) writeFileSync(join(folder, name), text);
  console.log(
    `app links: ${files.map(([name]) => name).join(", ") || "none, links.json is empty"}`,
  );
}
