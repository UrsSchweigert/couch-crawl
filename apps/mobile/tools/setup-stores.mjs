/**
 * For the owner, on their own computer: makes what signs the app and puts it into the secrets of the
 * GitHub environment `app-stores`. Prints no secret. Steps and where the files come from:
 * apps/mobile/README.md. Needs Node 22, `openssl` and `gh`, signed in as the repository's owner.
 *
 *   node apps/mobile/tools/setup-stores.mjs android
 *   node apps/mobile/tools/setup-stores.mjs google <service account's key file.json>
 *   node apps/mobile/tools/setup-stores.mjs fingerprint <SHA-256 from the Play Console>
 *   node apps/mobile/tools/setup-stores.mjs apple --issuer <id> --admin <AuthKey_X.p8> --upload <AuthKey_Y.p8>
 *
 * Every command may be repeated: a key that is there is used again. The keys stay in
 * ~/wickwardens-app-keys (KEYS=<folder> for another), outside the repository.
 */
import { execFileSync } from "node:child_process";
import { Buffer } from "node:buffer";
import console from "node:console";
import { X509Certificate, createPrivateKey, sign } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import process from "node:process";
import { URL, fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { APP_ID, associationFiles } from "./association.mjs";

const REPO = "ursschweigert/couch-crawl";
const ENVIRONMENT = "app-stores";
const APPLE = "https://api.appstoreconnect.apple.com";
const LINKS = fileURLToPath(new URL("../links.json", import.meta.url));

/** The programs, the network and the places; tests give others. */
const real = {
  run: (program, args, input) =>
    execFileSync(program, args, {
      encoding: "utf8",
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "inherit"],
      ...(input === undefined ? {} : { input }),
    }),
  fetch: globalThis.fetch,
  say: (line) => console.log(line),
  keys: process.env.KEYS ?? join(homedir(), "wickwardens-app-keys"),
  links: LINKS,
  now: () => Date.now(),
};

/** The environment lets in only `main`, and asks the owner before a run gets the secrets. */
export function prepareEnvironment(io) {
  const path = `repos/${REPO}/environments/${ENVIRONMENT}`;
  const me = JSON.parse(io.run("gh", ["api", "user"])).id;
  const rules = {
    reviewers: [{ type: "User", id: me }],
    prevent_self_review: false,
    deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
  };
  io.run("gh", ["api", "-X", "PUT", path, "--input", "-"], JSON.stringify(rules));
  const policies = `${path}/deployment-branch-policies`;
  const { branch_policies: now } = JSON.parse(io.run("gh", ["api", policies]));
  if (!now.some((policy) => policy.name === "main")) {
    io.run("gh", ["api", "-X", "POST", policies, "-f", "name=main"]);
  }
  const others = now.filter((policy) => policy.name !== "main").map((policy) => policy.name);
  if (others.length > 0) {
    throw new Error(
      `the environment also lets in ${others.join(", ")}: remove that on GitHub first`,
    );
  }
}

/** Through standard input: arguments can be seen by other programs. */
function putSecret(io, name, value) {
  io.run("gh", ["secret", "set", name, "--env", ENVIRONMENT, "--repo", REPO], value);
  io.say(`secret ${name}: set`);
}

/** Keys in a repository are one `git add -f` away from being public: this one or any other. */
function folder(io) {
  let real = resolve(io.keys);
  while (!existsSync(real)) real = dirname(real);
  for (let up = realpathSync(real); ; up = dirname(up)) {
    if (existsSync(join(up, ".git"))) {
      throw new Error(
        `the keys may not lie in a repository (${up}): give another folder with KEYS=`,
      );
    }
    if (up === dirname(up)) break;
  }
  mkdirSync(io.keys, { recursive: true, mode: 0o700 });
  chmodSync(io.keys, 0o700);
  return (name) => join(io.keys, name);
}

function writeKey(path, text) {
  writeFileSync(path, text, { mode: 0o600 });
  chmodSync(path, 0o600);
}

const readLinks = (io) => JSON.parse(readFileSync(io.links, "utf8"));
function writeLinks(io, change) {
  const links = { ...readLinks(io), ...change };
  associationFiles(links);
  writeFileSync(io.links, `${JSON.stringify(links, null, 2)}\n`);
}

export function android(io) {
  const at = folder(io);
  prepareEnvironment(io);
  const [key, cert] = [at("android-upload-key.pem"), at("android-upload-cert.pem")];
  if (!existsSync(key) || !existsSync(cert)) {
    if (existsSync(key)) throw new Error(`${key} is there without its certificate`);
    // Google asks for a key that is valid for 25 years or more.
    const subject = ["-days", "10950", "-subj", "/CN=Wickwardens upload"];
    io.run("openssl", [
      ...["req", "-x509", "-newkey", "rsa:4096", "-sha256", "-nodes"],
      ...["-keyout", key, "-out", cert, ...subject],
    ]);
    chmodSync(key, 0o600);
  }
  putSecret(io, "ANDROID_UPLOAD_KEY", readFileSync(key, "utf8"));
  putSecret(io, "ANDROID_UPLOAD_CERT", readFileSync(cert, "utf8"));
  io.say(`Keep a copy of ${io.keys} in your password manager. A lost upload key can be`);
  io.say("replaced in the Play Console, which takes a few days.");
}

export function google(io, file) {
  const text = readFileSync(file, "utf8");
  let account;
  try {
    account = JSON.parse(text);
  } catch {
    account = {};
  }
  if (account.type !== "service_account" || !account.private_key || !account.client_email) {
    throw new Error("this is not the JSON key file of a service account");
  }
  prepareEnvironment(io);
  putSecret(io, "PLAY_SERVICE_ACCOUNT", text);
  io.say("Now delete the downloaded file; a new key can be made at any time.");
}

export function fingerprint(io, value) {
  const wanted = value.trim().toUpperCase();
  const known = readLinks(io).androidFingerprints;
  writeLinks(io, { androidFingerprints: [...new Set([...known, wanted])] });
  io.say("apps/mobile/links.json has the fingerprint. It is public: commit it and make a release.");
}

/** Signs in to App Store Connect with a key file as Apple hands it out, AuthKey_<id>.p8. */
export function appleCalls(io, { file, issuer }) {
  const id = /^AuthKey_([A-Z0-9]+)\.p8$/.exec(basename(file))?.[1];
  if (!id) throw new Error("Apple names the key file AuthKey_<key id>.p8; keep that name");
  const key = createPrivateKey(readFileSync(file, "utf8"));
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return async (method, path, data) => {
    const now = Math.floor(io.now() / 1000);
    const claim = `${part({ alg: "ES256", kid: id, typ: "JWT" })}.${part({
      iss: issuer,
      iat: now,
      exp: now + 600,
      aud: "appstoreconnect-v1",
    })}`;
    const signature = sign("sha256", Buffer.from(claim), { key, dsaEncoding: "ieee-p1363" });
    const response = await io.fetch(`${APPLE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${claim}.${signature.toString("base64url")}`,
        "Content-Type": "application/json",
      },
      ...(data ? { body: JSON.stringify({ data }) } : {}),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) {
      const why = answer.errors?.map((error) => error.detail ?? error.title).join("; ");
      throw new Error(
        `Apple refuses ${method} ${path.split("?")[0]} (${response.status}): ${why ?? ""}`,
      );
    }
    return answer.data;
  };
}

export async function apple(io, { issuer, admin, upload }) {
  const call = appleCalls(io, { file: admin, issuer });
  const uploadId = /^AuthKey_([A-Z0-9]+)\.p8$/.exec(basename(upload))?.[1];
  if (!uploadId) throw new Error("Apple names the key file AuthKey_<key id>.p8; keep that name");
  if (readFileSync(admin, "utf8") === readFileSync(upload, "utf8")) {
    throw new Error("GitHub gets a key of its own, with the role Developer: make a second one");
  }
  const at = folder(io);
  prepareEnvironment(io);

  // The app's id, with the links of the website.
  const ids = await call("GET", `/v1/bundleIds?filter[identifier]=${APP_ID}&limit=200`);
  // Apple's filter also finds ids that only begin like this one.
  let app = ids.find((one) => one.attributes.identifier === APP_ID);
  app ??= await call("POST", "/v1/bundleIds", {
    type: "bundleIds",
    attributes: { identifier: APP_ID, name: "Wickwardens Lead", platform: "IOS" },
  });
  const can = await call("GET", `/v1/bundleIds/${app.id}/bundleIdCapabilities`);
  if (!can.some((one) => one.attributes.capabilityType === "ASSOCIATED_DOMAINS")) {
    await call("POST", "/v1/bundleIdCapabilities", {
      type: "bundleIdCapabilities",
      attributes: { capabilityType: "ASSOCIATED_DOMAINS" },
      relationships: { bundleId: { data: { type: "bundleIds", id: app.id } } },
    });
  }
  io.say(`app id ${APP_ID}: registered`);

  // The certificate, valid for a year. Its key is made here and Apple never sees it.
  const [key, cert, certId] = [at("apple-key.pem"), at("apple-cert.pem"), at("apple-cert.id")];
  const valid = () =>
    existsSync(cert) &&
    existsSync(certId) &&
    Date.parse(new X509Certificate(readFileSync(cert)).validTo) > io.now() + 30 * 86_400_000;
  if (!valid()) {
    if (!existsSync(key)) {
      io.run("openssl", ["genrsa", "-out", key, "2048"]);
      chmodSync(key, 0o600);
    }
    const request = io.run("openssl", ["req", "-new", "-key", key, "-subj", "/CN=Wickwardens"]);
    const made = await call("POST", "/v1/certificates", {
      type: "certificates",
      attributes: { certificateType: "DISTRIBUTION", csrContent: request },
    });
    const der = Buffer.from(made.attributes.certificateContent, "base64");
    writeKey(cert, new X509Certificate(der).toString());
    writeKey(certId, made.id);
  }
  const certificate = new X509Certificate(readFileSync(cert));
  const team = /^OU=([A-Z0-9]{10})$/m.exec(certificate.subject)?.[1];
  if (!team) throw new Error("Apple's certificate names no team");

  const profile = await call("POST", "/v1/profiles", {
    type: "profiles",
    attributes: {
      name: `Wickwardens ${new Date(io.now()).toISOString().slice(0, 19).replaceAll(":", "")}`,
      profileType: "IOS_APP_STORE",
    },
    relationships: {
      bundleId: { data: { type: "bundleIds", id: app.id } },
      certificates: { data: [{ type: "certificates", id: readFileSync(certId, "utf8") }] },
    },
  });

  putSecret(io, "APPLE_DISTRIBUTION_KEY", readFileSync(key, "utf8"));
  putSecret(io, "APPLE_DISTRIBUTION_CERT", certificate.toString());
  putSecret(io, "APPLE_PROFILE", profile.attributes.profileContent);
  putSecret(io, "APPSTORE_KEY", readFileSync(upload, "utf8"));
  putSecret(io, "APPSTORE_KEY_ID", uploadId);
  putSecret(io, "APPSTORE_ISSUER_ID", issuer);
  writeLinks(io, { appleTeamId: team });
  io.say(`Team ID ${team}: in apps/mobile/links.json. It is public: commit it and make a release.`);
  io.say(`Certificate and profile end on ${certificate.validTo}: run this again before that.`);
  io.say("Now revoke the Admin key in App Store Connect and delete both .p8 files.");
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      issuer: { type: "string" },
      admin: { type: "string" },
      upload: { type: "string" },
    },
  });
  const [command, value] = positionals;
  if (command === "android") return android(real);
  if (command === "google" && value) return google(real, value);
  if (command === "fingerprint" && value) return fingerprint(real, value);
  const { issuer, admin, upload } = values;
  if (command === "apple" && issuer && admin && upload) {
    return apple(real, { issuer, admin, upload });
  }
  throw new Error(
    "say android, google <file>, fingerprint <value> or apple --issuer --admin --upload",
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(`stopped: ${error.message}`);
    process.exitCode = 1;
  });
}
