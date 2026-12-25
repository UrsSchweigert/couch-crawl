/// <reference types="node" />
import { execFileSync } from "node:child_process";
import { generateKeyPairSync, verify } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { uploadDraft } from "../tools/play-upload.mjs";
import { android, apple, fingerprint, google, type Io } from "../tools/setup-stores.mjs";

const repo = (path: string): string =>
  readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "crawl-app-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("the upload to Google Play", () => {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const account = { client_email: "ci@example.test", private_key: privateKey };
  function play(holds: boolean) {
    const calls: string[] = [];
    let track: unknown;
    const fetch = (async (url: string, init: { method: string; body?: string }) => {
      const { host, pathname, search } = new URL(url);
      if (host === "oauth2.googleapis.com") return json({ access_token: "token" });
      calls.push(`${init.method} ${pathname.split("/edits")[1]}${search}`);
      if (pathname.endsWith("/bundles")) return json({ versionCode: 701 });
      if (pathname.includes("/tracks/")) track = JSON.parse(init.body!);
      if (search.includes("changesNotSentForReview") && !holds) {
        const message = "The query parameter changesNotSentForReview must not be set.";
        return json({ error: { message } }, 400);
      }
      return json({ id: "e1" });
    }) as typeof globalThis.fetch;
    return { calls, fetch, track: () => track };
  }

  it("makes a draft in internal testing and sends nothing for review", async () => {
    const { calls, fetch, track } = play(true);
    expect(await uploadDraft({ account, bundle: new Uint8Array(3), fetch })).toBe(701);
    expect(calls).toEqual([
      "POST ",
      "POST /e1/bundles?uploadType=media",
      "PUT /e1/tracks/internal",
      "POST /e1:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW&changesNotSentForReview=true",
    ]);
    expect(track()).toEqual({
      track: "internal",
      releases: [{ versionCodes: ["701"], status: "draft" }],
    });
  });

  it("stops where Google would send waiting changes along", async () => {
    const { calls, fetch } = play(false);
    const given = { account, bundle: new Uint8Array(3), fetch };
    await expect(uploadDraft(given)).rejects.toThrow("by hand");
    expect(calls.filter((call) => call.includes(":commit"))).toHaveLength(1);
  });
});

describe("the owner's setup", () => {
  const SECRET_ENV = ["--env", "app-stores", "--repo", "ursschweigert/couch-crawl"];
  let secrets: Record<string, string>;
  let said: string[];
  let ran: string[];
  let branches: string[];
  let io: Io;
  beforeEach(() => {
    [secrets, said, ran, branches] = [{}, [], [], []];
    writeFileSync(join(dir, "links.json"), '{ "appleTeamId": "", "androidFingerprints": [] }');
    io = {
      run: (program, args, input) => {
        ran.push([program, ...args].join(" "));
        if (program === "openssl") {
          return execFileSync(program, args, {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
          });
        }
        if (args[0] === "secret") {
          expect(args.slice(3)).toEqual(SECRET_ENV);
          secrets[args[2]!] = input!;
          return "";
        }
        if (args[1] === "user") return '{ "id": 7 }';
        if (args.includes("name=main")) branches.push("main");
        if (args[1]!.endsWith("policies")) {
          return JSON.stringify({ branch_policies: branches.map((name) => ({ name })) });
        }
        if (args.includes("PUT"))
          expect(JSON.parse(input!).reviewers).toEqual([{ type: "User", id: 7 }]);
        return "{}";
      },
      fetch: () => Promise.reject(new Error("no network")),
      say: (line) => void said.push(line),
      keys: join(dir, "keys"),
      links: join(dir, "links.json"),
      now: () => Date.now(),
    };
  });
  /** Neither on the screen nor among the arguments of a program. */
  const kept = () => {
    for (const value of Object.values(secrets).filter((value) => value.length > 60)) {
      const line = value.split("\n").find((one) => one.length > 40)!;
      expect(said.join("\n") + ran.join("\n")).not.toContain(line);
    }
  };

  it("makes one upload key for Android, for its owner's eyes only, and signs with it", () => {
    android(io);
    const first = secrets.ANDROID_UPLOAD_KEY;
    android(io);
    expect(secrets.ANDROID_UPLOAD_KEY).toBe(first);
    expect(branches).toEqual(["main"]);
    expect(statSync(io.keys).mode & 0o777).toBe(0o700);
    expect(statSync(join(io.keys, "android-upload-key.pem")).mode & 0o777).toBe(0o600);
    kept();
  });

  it("puts no key into a repository, also not by way of a link", () => {
    mkdirSync(join(dir, "clone", ".git"), { recursive: true });
    symlinkSync(join(dir, "clone"), join(dir, "elsewhere"));
    for (const keys of ["clone/a/b", "elsewhere/keys"]) {
      expect(() => android({ ...io, keys: join(dir, keys) }), keys).toThrow("lie in a repository");
    }
    expect(ran).toEqual([]);
  });

  it("refuses an environment that other branches may use", () => {
    branches = ["main", "*"];
    expect(() => android(io)).toThrow("lets in *");
    expect(secrets).toEqual({});
  });

  it("takes the key file of a service account and no other file", () => {
    const file = join(dir, "a.json");
    writeFileSync(file, "{}");
    expect(() => google(io, file)).toThrow("service account");
    const key = { type: "service_account", private_key: "x".repeat(80), client_email: "a@b.test" };
    writeFileSync(file, JSON.stringify(key));
    google(io, file);
    expect(JSON.parse(secrets.PLAY_SERVICE_ACCOUNT!)).toEqual(key);
    kept();
  });

  it("notes the fingerprint once, and only one that is whole", () => {
    const value = Array.from({ length: 32 }, () => "0a").join(":");
    fingerprint(io, value);
    fingerprint(io, value);
    const links = () => JSON.parse(readFileSync(io.links, "utf8"));
    expect(links().androidFingerprints).toEqual([value.toUpperCase()]);
    expect(() => fingerprint(io, "0A:1B")).toThrow();
    expect(links().androidFingerprints).toHaveLength(1);
  });

  it("registers the app with Apple and hands GitHub what signs it", async () => {
    const ec = () =>
      generateKeyPairSync("ec", {
        namedCurve: "P-256",
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });
    const admin = ec();
    const files = { admin: join(dir, "AuthKey_ADMIN1.p8"), upload: join(dir, "AuthKey_UP2.p8") };
    writeFileSync(files.admin, admin.privateKey);
    writeFileSync(files.upload, ec().privateKey);
    const calls: string[] = [];
    let registered: object[] = [{ id: "x", attributes: { identifier: "com.wickwardens.leader" } }];
    io.fetch = async (url, init) => {
      const { pathname } = new URL(url);
      calls.push(`${init.method} ${pathname}`);
      const token = (init as unknown as { headers: Record<string, string> }).headers.Authorization!;
      const [head, body, signature] = token.replace("Bearer ", "").split(".") as [
        string,
        string,
        string,
      ];
      const key = { key: admin.publicKey, dsaEncoding: "ieee-p1363" as const };
      const signed = Buffer.from(`${head}.${body}`);
      expect(verify("sha256", signed, key, Buffer.from(signature, "base64url"))).toBe(true);
      expect(JSON.parse(Buffer.from(head, "base64url").toString()).kid).toBe("ADMIN1");
      if (init.method === "GET") return json({ data: pathname.endsWith("ies") ? [] : registered });
      const { data } = JSON.parse(init.body!) as { data: { attributes: Record<string, string> } };
      if (pathname === "/v1/bundleIds") {
        registered = [{ id: "app", attributes: data.attributes }];
        return json({ data: registered[0] }, 201);
      }
      if (pathname === "/v1/certificates") {
        // Apple's part: a certificate for the request, with the team in it.
        const at = (name: string) => join(dir, name);
        writeFileSync(at("csr"), data.attributes.csrContent!);
        const quiet = { stdio: "ignore" as const };
        const made = ["-keyout", at("ca.key"), "-out", at("ca.pem"), "-subj", "/CN=CA"];
        execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", ...made], quiet);
        const by = ["-CA", at("ca.pem"), "-CAkey", at("ca.key"), "-CAcreateserial", "-days", "365"];
        const subject = ["-subj", "/CN=Apple Distribution: Muster/OU=ABCDE12345/O=Muster"];
        const out = ["-outform", "DER", "-out", at("der")];
        execFileSync(
          "openssl",
          ["x509", "-req", "-in", at("csr"), ...by, ...subject, ...out],
          quiet,
        );
        const content = readFileSync(at("der")).toString("base64");
        return json({ data: { id: "cert", attributes: { certificateContent: content } } }, 201);
      }
      return json({ data: { id: "p", attributes: { profileContent: "cHJvZmlsZQ==" } } }, 201);
    };
    await apple(io, { issuer: "issuer-id", ...files });
    expect(calls).toEqual([
      "GET /v1/bundleIds",
      "POST /v1/bundleIds",
      "GET /v1/bundleIds/app/bundleIdCapabilities",
      "POST /v1/bundleIdCapabilities",
      "POST /v1/certificates",
      "POST /v1/profiles",
    ]);
    expect(Object.keys(secrets).sort()).toEqual([
      "APPLE_DISTRIBUTION_CERT",
      "APPLE_DISTRIBUTION_KEY",
      "APPLE_PROFILE",
      "APPSTORE_ISSUER_ID",
      "APPSTORE_KEY",
      "APPSTORE_KEY_ID",
    ]);
    expect(secrets.APPSTORE_KEY_ID).toBe("UP2");
    // The Admin key stays with the owner.
    expect(Object.values(secrets)).not.toContain(admin.privateKey);
    expect(JSON.parse(readFileSync(io.links, "utf8")).appleTeamId).toBe("ABCDE12345");
    kept();
    // Again: the certificate is used once more, only the profile is new.
    calls.length = 0;
    await apple(io, { issuer: "issuer-id", ...files });
    expect(calls).not.toContain("POST /v1/certificates");
    await expect(
      apple(io, { issuer: "issuer-id", admin: files.admin, upload: files.admin }),
    ).rejects.toThrow("key of its own");
  });
});

describe("the workflows of a public repository", () => {
  const stores = repo(".github/workflows/app-stores.yml");

  it("give the stores' secrets to nothing but a run started by hand, from main", () => {
    expect(stores.match(/^on:\n([\s\S]*?)\n\n/m)![1]).toMatch(/^ {2}workflow_dispatch:/);
    expect(stores).not.toMatch(
      /^ {2}(push|pull_request|pull_request_target|workflow_run|schedule|issue_comment):/m,
    );
    const jobs = stores
      .split(/^ {2}(?=\w+:\n {4})/m)
      .slice(1)
      .filter((job) => /runs-on/.test(job));
    expect(jobs).toHaveLength(4);
    expect(jobs[0]).toContain("github.ref == 'refs/heads/main'");
    for (const job of jobs) {
      const secret = job.includes("secrets.");
      expect(job.includes("environment: app-stores")).toBe(secret);
      // What npm brings never runs next to a secret.
      if (secret) expect(job).not.toMatch(/npm |npx /);
      if (secret) expect(job).not.toMatch(/xcodebuild|gradlew/);
    }
    // Into a step's environment only, never into the text of a script.
    for (const line of stores.split("\n").filter((one) => one.includes("secrets."))) {
      expect(line).toMatch(/^ {10}[A-Z_]+: \$\{\{ secrets\.[A-Z_]+ \}\}$|steps\.secrets\.outputs/);
    }
  });

  it("use the stores' secrets nowhere else", () => {
    const folder = fileURLToPath(new URL("../../../.github/workflows", import.meta.url));
    const names = [...new Set(stores.match(/secrets\.[A-Z][A-Z_]+/g))];
    expect(names).toHaveLength(9);
    for (const file of readdirSync(folder).filter((name) => name !== "app-stores.yml")) {
      const text = readFileSync(join(folder, file), "utf8");
      for (const name of names) expect(text, file).not.toContain(name);
      expect(text, file).not.toContain("environment: app-stores");
    }
    expect(repo(".github/workflows/app.yml")).not.toContain("secrets");
  });

  it("unpack what the other jobs made beside the checkout, and only hand it to the scripts", () => {
    const secret = stores.slice(stores.lastIndexOf("\n  ios:"));
    expect(secret).toContain('tar -xzf unsigned/App.xcarchive.tar.gz -C "$RUNNER_TEMP/unsigned"');
    expect(secret.match(/tar -/g)).toHaveLength(1);
    // The step that unpacks has no secret.
    expect(secret.split("- name: Unpack the app")[1]!.split("- name:")[0]).not.toContain(
      "secrets.A",
    );
  });

  it("take the keys out of the environment before anything reads the built app", () => {
    const script = repo("apps/mobile/tools/testflight.sh");
    const gone = script.indexOf("\nunset KEY CERT PROFILE API API_ID ISSUER\n");
    expect(gone).toBeGreaterThan(0);
    for (const word of ["\nxcodebuild", "codesign --force", 'find "$archive"', "\nsecurity "]) {
      expect(script.indexOf(word), word).toBeGreaterThan(gone);
    }
    expect(script).not.toMatch(/xcodebuild.*-project|\barchive$/m);
  });

  it("print nothing of a key: no script traces its commands", () => {
    for (const name of ["sign-android.sh", "testflight.sh"]) {
      expect(repo(`apps/mobile/tools/${name}`)).not.toMatch(/set -[a-z]*x|xtrace|bash -x/);
    }
  });
});
