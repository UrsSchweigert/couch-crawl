/**
 * Takes the pictures of the app for the store pages, in all sizes of apps/mobile/store/README.md:
 *
 *   npx tsx tools/media/store.ts
 *
 * They come from the app as built, in the browser test of the app (e2e/app.spec.ts), which also sees to
 * it that no screen names a price, and that the list of bookings (`2-sessions`, taken while a session
 * runs) says nothing about paying either. The people and addresses are made up there. Nothing else has to
 * run. If the test fails, the pictures stay as they were. CHROMIUM names a browser of your own.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "../..");
/** By folder: the size of the screen, and how many pixels each point has. */
const SIZES = { ios: "440x956@3", android: "360x640@3" };
const PICTURES = ["1-sign-in", "2-sessions", "3-controls", "4-another-time", "5-players"];

const work = mkdtempSync(join(tmpdir(), "couch-crawl-store-"));
try {
  for (const [folder, SIZE] of Object.entries(SIZES)) {
    const SHOTS = join(work, folder);
    const test = spawnSync("npm", ["run", "e2e:app"], {
      cwd: ROOT,
      env: { ...process.env, SIZE, SHOTS },
      stdio: "inherit",
    });
    if (test.status !== 0) throw new Error(`the test of the app failed at ${SIZE}`);
  }
  for (const folder of Object.keys(SIZES)) {
    for (const name of PICTURES) {
      const file = join(folder, `${name}.png`);
      copyFileSync(join(work, file), join(ROOT, "apps/mobile/store", file));
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
