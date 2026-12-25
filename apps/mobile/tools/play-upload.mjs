/**
 * Uploads a signed bundle to Google Play's internal testing as a draft
 * (.github/workflows/app-stores.yml). A draft reaches nobody: the owner releases it in the Play
 * Console. PLAY_SERVICE_ACCOUNT holds the key file's text and is never printed.
 *
 *   PLAY_SERVICE_ACCOUNT=... node apps/mobile/tools/play-upload.mjs <signed.aab>
 */
import { Buffer } from "node:buffer";
import console from "node:console";
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import process from "node:process";
import { URLSearchParams, pathToFileURL } from "node:url";
import { APP_ID } from "./association.mjs";

const API = "https://androidpublisher.googleapis.com";
const APP = `/androidpublisher/v3/applications/${APP_ID}/edits`;
const TOKEN = "https://oauth2.googleapis.com/token";
const TRACK = "internal";

const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * @param {{ account: { client_email: string, private_key: string }, bundle: Uint8Array,
 *   pendingToo?: boolean, fetch?: typeof globalThis.fetch, now?: number }} given
 * @returns {Promise<number>} the build's number
 */
export async function uploadDraft(given) {
  const { account, bundle, pendingToo = false, fetch = globalThis.fetch, now = Date.now() } = given;
  const seconds = Math.floor(now / 1000);
  const claim = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/androidpublisher",
    aud: TOKEN,
    iat: seconds,
    exp: seconds + 1800,
  })}`;
  const signature = createSign("RSA-SHA256").update(claim).sign(account.private_key, "base64url");
  const signedIn = await fetch(TOKEN, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${claim}.${signature}`,
    }),
  });
  if (!signedIn.ok)
    throw new Error(`Google does not accept the service account (${signedIn.status})`);
  const { access_token: token } = await signedIn.json();

  const call = async (method, path, body, type = "application/json") => {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": type } : {}) },
      ...(body ? { body: type === "application/json" ? JSON.stringify(body) : body } : {}),
    });
    if (response.ok) return response.status === 204 ? {} : response.json();
    const said = await response.json().catch(() => ({}));
    throw new Error(said.error?.message ?? `Google Play answers ${response.status}`);
  };

  const { id } = await call("POST", APP);
  const { versionCode } = await call(
    "POST",
    `/upload${APP}/${id}/bundles?uploadType=media`,
    bundle,
    "application/octet-stream",
  );
  await call("PUT", `${APP}/${id}/tracks/${TRACK}`, {
    track: TRACK,
    releases: [{ versionCodes: [String(versionCode)], status: "draft" }],
  });
  // Google's default withdraws what is in review and sends everything anew: better no upload.
  const commit = `${APP}/${id}:commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW`;
  try {
    await call("POST", `${commit}&changesNotSentForReview=true`);
  } catch (error) {
    // Google refuses the wish for apps whose changes always go straight to review. Without it, what
    // the owner has saved in the console but not sent, such as the store texts, may go along.
    if (!/changesNotSentForReview/.test(error.message)) throw error;
    if (!pendingToo) {
      throw new Error(
        "Google does not hold changes back for this app. Nothing was changed. Upload the signed " +
          'bundle of this run by hand, or start the run again with "pending_too" if nothing unsent ' +
          "is waiting under Publishing overview in the Play Console",
        { cause: error },
      );
    }
    await call("POST", commit);
  }
  return versionCode;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [, , file] = process.argv;
  if (!file || !process.env.PLAY_SERVICE_ACCOUNT)
    throw new Error("the file or the account is missing");
  let account;
  try {
    account = JSON.parse(process.env.PLAY_SERVICE_ACCOUNT);
  } catch {
    // Node's own message would show a piece of the text.
    throw new Error("PLAY_SERVICE_ACCOUNT is not the content of a JSON key file");
  }
  const number = await uploadDraft({
    account,
    bundle: readFileSync(file),
    pendingToo: process.env.PENDING_TOO === "true",
  });
  console.log(`build ${number} is a draft in internal testing: release it in the Play Console`);
}
