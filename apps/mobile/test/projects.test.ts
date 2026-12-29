/// <reference types="node" />
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { policy, privacyFrom, serversFrom } from "../build";
import config from "../capacitor.config";
import { LINK_HOST, LINK_PATH } from "../src/links";
import { APP_ID, associationFiles } from "../tools/association.mjs";

const at = (path: string): string => fileURLToPath(new URL(`../${path}`, import.meta.url));
const read = (path: string): string => readFileSync(at(path), "utf8");
const FINGERPRINT = Array.from({ length: 32 }, () => "0A").join(":");

describe("the native projects", () => {
  it("have one id, which the stores never let change", () => {
    expect(APP_ID).toBe("com.wickwardens.lead");
    expect(config.appId).toBe(APP_ID);
    expect(read("android/app/build.gradle")).toContain(`applicationId "${APP_ID}"`);
    const project = read("ios/App/App.xcodeproj/project.pbxproj");
    expect(project.match(/PRODUCT_BUNDLE_IDENTIFIER = .*/g)).toEqual([
      `PRODUCT_BUNDLE_IDENTIFIER = ${APP_ID};`,
      `PRODUCT_BUNDLE_IDENTIFIER = ${APP_ID};`,
    ]);
  });

  it("are called otherwise than the game, which is an app of its own (D20)", () => {
    const name = "Wickwardens Lead";
    expect(config.appName).toBe(name);
    const strings = read("android/app/src/main/res/values/strings.xml");
    for (const key of ["app_name", "title_activity_main"])
      expect(strings).toContain(`<string name="${key}">${name}</string>`);
    expect(read("ios/App/App/Info.plist")).toMatch(
      new RegExp(`<key>CFBundleDisplayName</key>\\s*<string>${name}</string>`),
    );
    expect(read("store/README.md")).toContain(`| Name | ${name} |`);
  });

  it("take only the links of sessions", () => {
    expect(read("ios/App/App/App.entitlements")).toContain(`applinks:${LINK_HOST}<`);
    const manifest = read("android/app/src/main/AndroidManifest.xml");
    expect(manifest.match(/<data android:.*/g)).toEqual([
      '<data android:scheme="https" />',
      `<data android:host="${LINK_HOST}" />`,
      `<data android:path="${LINK_PATH}" />`,
      `<data android:path="${LINK_PATH}index.html" />`,
    ]);
  });

  it("builds on Xcode Cloud: pages first, and Apple signs", () => {
    const script = "ios/App/ci_scripts/ci_post_clone.sh";
    expect(statSync(at(script)).mode & 0o111).not.toBe(0);
    const text = read(script);
    for (const step of [
      "npm ci --ignore-scripts",
      "npm run build -w @couch-crawl/mobile",
      "cap sync ios",
    ]) {
      expect(text).toContain(step);
    }
    const project = read("ios/App/App.xcodeproj/project.pbxproj");
    expect(project).not.toContain("CODE_SIGN_STYLE = Manual");
    expect(project).not.toContain("PROVISIONING_PROFILE_SPECIFIER");
  });

  it("stays upright: portrait only, on both", () => {
    expect(read("android/app/src/main/AndroidManifest.xml")).toContain(
      'android:screenOrientation="portrait"',
    );
    const plist = read("ios/App/App/Info.plist");
    expect(plist).toContain("UIInterfaceOrientationPortrait</string>");
    expect(plist).not.toMatch(/LandscapeLeft|LandscapeRight|UpsideDown/);
  });

  it("ask for the network and nothing else", () => {
    const manifest = read("android/app/src/main/AndroidManifest.xml");
    expect(manifest.match(/uses-permission.*/g)).toEqual([
      'uses-permission android:name="android.permission.INTERNET" />',
    ]);
    expect(read("ios/App/App/Info.plist")).not.toContain("UsageDescription");
  });

  it("open no other site inside the app", () => {
    expect(config.server?.allowNavigation).toBeUndefined();
    expect(config.server?.url).toBeUndefined();
  });

  it("come from the origins that the account service lets in, and only that one", () => {
    const { hostname, androidScheme } = config.server!;
    const script =
      "import json,runpy; m=runpy.run_path('create.py'); " +
      "print(json.dumps([m['ACCOUNT_CORS'], m['ORIGINS']]))";
    const [cors, pages] = JSON.parse(
      execFileSync("python3", ["-c", script], {
        cwd: at("../../infra/aws"),
        encoding: "utf8",
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" },
      }),
    ) as [{ AllowOrigins: string[] }, string[]];
    const app = [`${androidScheme}://${hostname}`, `capacitor://${hostname}`];
    expect(cors.AllowOrigins).toEqual([...pages, ...app]);
    // The start function takes the owner's key, which the app never has.
    expect(pages).toEqual(["https://couchcrawl.derschweigert.de", "https://wickwardens.com"]);
  });
});

describe("the files on the website for the app's links", () => {
  it("are not there before the developer is known", () => {
    expect(associationFiles({ appleTeamId: "", androidFingerprints: [] })).toEqual({});
  });

  it("name the app and leave the account page to the browser", () => {
    const files = associationFiles({
      appleTeamId: "ABCDE12345",
      androidFingerprints: [FINGERPRINT],
    });
    const apple = JSON.parse(files["apple-app-site-association"]!) as {
      applinks: { details: { appIDs: string[]; components: Record<string, unknown>[] }[] };
    };
    const [detail] = apple.applinks.details;
    expect(detail!.appIDs).toEqual([`ABCDE12345.${APP_ID}`]);
    expect(detail!.components.map((c) => c["/"])).toEqual([LINK_PATH, `${LINK_PATH}index.html`]);
    expect(detail!.components.every((c) => c["?"])).toBe(true);
    const [android] = JSON.parse(files["assetlinks.json"]!) as { target: object }[];
    expect(android!.target).toMatchObject({
      package_name: APP_ID,
      sha256_cert_fingerprints: [FINGERPRINT],
    });
  });

  it("are refused with a mistyped value, before a release goes out", () => {
    expect(() => associationFiles({ appleTeamId: "abc", androidFingerprints: [] })).toThrow();
    expect(() => associationFiles({ appleTeamId: "", androidFingerprints: ["0a:1b"] })).toThrow();
  });

  it("can be made from what links.json says now", () => {
    const known = JSON.parse(read("links.json")) as Parameters<typeof associationFiles>[0];
    expect(() => associationFiles(known)).not.toThrow();
  });
});

describe("the app's page", () => {
  it("has the privacy text of the account page, without a link", () => {
    const text = privacyFrom(read("../admin/account.html"));
    expect(text).toContain("Controller: DerSchweigert");
    expect(text).toContain("imprint (derschweigert.de/impressum)");
    expect(text).not.toMatch(/<a\b|href/);
    expect(() => privacyFrom("<p>moved</p>")).toThrow("privacy");
  });

  it("names Stripe without a way to pay there", () => {
    const text = privacyFrom(read("../admin/account.html"));
    expect(text).toContain("Stripe Payments Europe, Limited, Dublin");
    expect(text).toContain("privacy policy (stripe.com/privacy)");
    expect(text).not.toMatch(/\bprices?\b|\bpay\b|\bcard\b|sends you to Stripe/i);
  });

  it("has no link of its own and says no price", () => {
    const page = read("index.html");
    expect(page).not.toMatch(/<a\b|EUR|€|\bprices?\b|\bbuy\b|\bpay\b|https?:/i);
  });

  it("can reach its two servers only", () => {
    const servers = serversFrom(
      { VITE_ACCOUNT_URL: "https://a.example.test/", VITE_SERVER_URL: "https://g.example.test" },
      false,
    );
    expect(policy(servers)).toContain(
      "connect-src 'self' https://a.example.test https://g.example.test wss://g.example.test;",
    );
  });

  it("is not built without servers, or for one without encryption", () => {
    expect(() => serversFrom({}, false)).toThrow("VITE_ACCOUNT_URL");
    const plain = { VITE_ACCOUNT_URL: "http://a.example.test", VITE_SERVER_URL: "https://g.test" };
    expect(() => serversFrom(plain, false)).toThrow("https");
    expect(serversFrom({}, true).game).toBe("http://localhost:8787");
  });

  it("makes no call for asking for a session or paying", () => {
    for (const file of ["main", "words", "links"]) {
      expect(read(`src/${file}.ts`), file).not.toMatch(
        /api\.(pay|book)\b|window\.open|euros|priceOf/,
      );
    }
  });
});
