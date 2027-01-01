/// <reference types="node" />
/** The iOS project and what builds it. Whether it compiles, only a Mac can say (solo.yml). */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import lead from "../../mobile/capacitor.config";
import config from "../capacitor.config";
import { at } from "./built";

const read = (path: string): string => readFileSync(at(path), "utf8");
const plist = read("ios/App/App/Info.plist");
const project = read("ios/App/App.xcodeproj/project.pbxproj");
/** What stands in a property list under a key. */
const under = (key: string): string =>
  new RegExp(
    `<key>${key}</key>\\s*(<array>[\\s\\S]*?</array>|<[^>]*/>|<string>[^<]*</string>)`,
  ).exec(plist)?.[1] ?? "";

describe("the iOS project", () => {
  it("is an app of its own, beside the team lead's", () => {
    expect(config.appId).toBe("com.wickwardens.game");
    expect(config.appId).not.toBe(lead.appId);
    expect(project.match(/PRODUCT_BUNDLE_IDENTIFIER = .*/g)).toEqual([
      `PRODUCT_BUNDLE_IDENTIFIER = ${config.appId};`,
      `PRODUCT_BUNDLE_IDENTIFIER = ${config.appId};`,
    ]);
    expect(config.appName).toBe("Wickwardens");
    expect(under("CFBundleDisplayName")).toBe(`<string>${config.appName}</string>`);
    expect(config.appName).not.toBe(lead.appName);
  });

  it("is for iPhone and iPad, held sideways", () => {
    expect(project.match(/TARGETED_DEVICE_FAMILY = .*/g)).toEqual([
      'TARGETED_DEVICE_FAMILY = "1,2";',
      'TARGETED_DEVICE_FAMILY = "1,2";',
    ]);
    for (const key of [
      "UISupportedInterfaceOrientations",
      "UISupportedInterfaceOrientations~ipad",
    ]) {
      expect(under(key).match(/UIInterfaceOrientation\w+/g)).toEqual([
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
      ]);
    }
    expect(under("UIRequiresFullScreen")).toBe("<true/>");
  });

  it("keeps the screen on and the bars away", () => {
    expect(read("ios/App/App/AppDelegate.swift")).toContain("isIdleTimerDisabled = true");
    expect(under("UIStatusBarHidden")).toBe("<true/>");
    expect(config.plugins).toEqual({ SystemBars: { hidden: true } });
  });

  it("asks for nothing and reaches nothing", () => {
    // Pages from a server instead of its own would be one line here.
    expect(config.server).toBeUndefined();
    expect(plist).not.toMatch(
      /UsageDescription|NSAppTransportSecurity|CFBundleURLTypes|UIBackground/,
    );
    expect(project).not.toContain("entitlements");
    const privacy = read("ios/App/App/PrivacyInfo.xcprivacy");
    expect(privacy).toMatch(/<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
    expect(privacy).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  });

  it("uses no system function for which Apple wants a reason, so the privacy file names none", () => {
    // Apple's list, "Describing use of required reason API": file times, time since the start of the
    // device, free space, keyboards, UserDefaults. Here and in the parts that are built into the app.
    const asked =
      /\b(?:NS)?UserDefaults\b|\b@?AppStorage\b|\bSceneStorage\b|\bsystemUptime\b|\bmach_absolute_time\b|\b(?:f|l)?stat(?:fs|vfs|at)?\(|\bgetattrlist|(?:creation|(?:contentM|m)odification)Date(?:Key)?\b|fileModificationDate|attributesOf(?:Item|FileSystem)|volume(?:Available|Total)Capacity|systemFreeSize|systemSize\b|activeInputModes/i;
    const modules = at("../../node_modules/@capacitor/");
    const sources = [at("ios/App"), `${modules}ios/Sources`, `${modules}haptics/ios/Sources`]
      .flatMap((folder) =>
        readdirSync(folder, { recursive: true, withFileTypes: true }).map((file) =>
          join(file.parentPath, file.name),
        ),
      )
      .filter((file) => /\.(swift|m|mm|h|c)$/.test(file));
    expect(sources.length).toBeGreaterThan(30);
    expect(sources.filter((file) => asked.test(readFileSync(file, "utf8")))).toEqual([]);
    const privacy = read("ios/App/App/PrivacyInfo.xcprivacy");
    expect(privacy).toMatch(/<key>NSPrivacyAccessedAPITypes<\/key>\s*<array\/>/);
    expect(privacy).toMatch(/<key>NSPrivacyTrackingDomains<\/key>\s*<array\/>/);
    // In the app, not only in the folder.
    expect(project).toContain("PrivacyInfo.xcprivacy in Resources */,");
  });

  it("holds no page and no file of the lead's app", () => {
    const listed = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "ios"], {
      cwd: at("."),
      encoding: "utf8",
    });
    expect(listed).not.toMatch(/App\/public|capacitor\.config|symlinks|\.entitlements/);
    for (const file of listed.trim().split("\n"))
      if (/\.(swift|plist|pbxproj|sh|storyboard)$/.test(file))
        expect(read(file), file).not.toMatch(
          /wickwardens\.lead|Wickwardens Lead|@couch-crawl\/mobile/,
        );
  });

  it("has an icon of its own, whole and without holes", () => {
    const icon = (app: string): Buffer =>
      readFileSync(at(`${app}ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`));
    const own = icon("");
    expect([own.readUInt32BE(16), own.readUInt32BE(20)]).toEqual([1024, 1024]);
    // Colour without transparency, or Apple refuses it.
    expect(own.readUInt8(25)).toBe(2);
    expect(own.equals(icon("../mobile/"))).toBe(false);
  });
});

describe("Xcode Cloud", () => {
  const script = "ios/App/ci_scripts/ci_post_clone.sh";
  const text = read(script);

  it("makes the art and the pages before it builds, in this order", () => {
    for (const file of [script, "tools/art.sh"])
      expect(statSync(at(file)).mode & 0o111).not.toBe(0);
    const steps = [
      "apps/solo/tools/art.sh",
      "npm ci --ignore-scripts",
      "npm run build:app -w @couch-crawl/solo",
      "npx cap sync ios",
    ].map((step) => text.indexOf(step));
    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(read("tools/art.sh")).toContain("tools/art/compress.py etc2");
  });

  it("has Apple sign, and nothing else in its folder", () => {
    expect(project).not.toContain("CODE_SIGN_STYLE = Manual");
    expect(project).not.toContain("PROVISIONING_PROFILE_SPECIFIER");
    expect(readdirSync(at("ios/App/ci_scripts"))).toEqual(["ci_post_clone.sh"]);
  });
});
