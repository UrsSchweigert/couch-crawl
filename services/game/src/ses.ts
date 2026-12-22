/**
 * Sends one mail through Amazon SES with the machine's own role. Signed here instead of with the
 * AWS SDK: it is one request, and the SDK's errors repeat the address.
 */
import { createHash, createHmac } from "node:crypto";
import type { InviteOutcome } from "@couch-crawl/protocol";
import type { Mail } from "./mailText";

export interface Credentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
}

export interface SesOptions {
  region: string;
  /** Such as `Couch Crawl <invite@example.test>`. */
  from: string;
  configurationSet: string;
  fetch?: typeof fetch;
  now?: () => number;
}

export type SendMail = (address: string, mail: Mail) => Promise<InviteOutcome>;

const METADATA = "http://169.254.169.254/latest";
const REQUEST_MS = 6000;
/** Credentials are fetched again this long before they expire. */
const RENEW_MS = 5 * 60_000;

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");
const hmac = (key: string | Buffer, text: string): Buffer =>
  createHmac("sha256", key).update(text).digest();

/** The headers of a signed JSON POST (AWS Signature Version 4). `date`: `20261222T101500Z`. */
export function signedHeaders(
  url: URL,
  body: string,
  date: string,
  region: string,
  credentials: Credentials,
): Record<string, string> {
  const own = {
    "content-type": "application/json",
    "x-amz-date": date,
    "x-amz-security-token": credentials.sessionToken,
  };
  // `fetch` adds the host itself. In the order of the alphabet, as the signature wants it.
  const signed = Object.entries({ ...own, host: url.host }).sort(([a], [b]) => (a < b ? -1 : 1));
  const names = signed.map(([name]) => name).join(";");
  const lines = signed.map(([name, value]) => `${name}:${value}\n`);
  const canonical = ["POST", url.pathname, "", lines.join(""), names, sha256(body)].join("\n");
  const day = date.slice(0, 8);
  const scope = `${day}/${region}/ses/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", date, scope, sha256(canonical)].join("\n");
  const key = [day, region, "ses", "aws4_request"].reduce<string | Buffer>(
    hmac,
    `AWS4${credentials.secretAccessKey}`,
  );
  const signature = createHmac("sha256", key).update(toSign).digest("hex");
  return {
    ...own,
    authorization: `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${names}, Signature=${signature}`,
  };
}

export function sesMail(options: SesOptions): SendMail {
  const { region, from, configurationSet, now = Date.now } = options;
  const ask = options.fetch ?? ((input, init) => fetch(input, init));
  const url = new URL(`https://email.${region}.amazonaws.com/v2/email/outbound-emails`);
  let kept: { credentials: Credentials; until: number } | undefined;

  const metadata = async (path: string, init: RequestInit): Promise<string> => {
    const signal = AbortSignal.timeout(REQUEST_MS);
    const response = await ask(`${METADATA}${path}`, { ...init, signal });
    if (!response.ok) throw new Error("no credentials");
    return response.text();
  };
  const role = async (): Promise<Credentials> => {
    if (kept && now() < kept.until) return kept.credentials;
    const token = await metadata("/api/token", {
      method: "PUT",
      headers: { "X-aws-ec2-metadata-token-ttl-seconds": "60" },
    });
    const headers = { "X-aws-ec2-metadata-token": token };
    const path = "/meta-data/iam/security-credentials/";
    const name = (await metadata(path, { headers })).trim();
    const found = JSON.parse(await metadata(path + name, { headers })) as Record<string, string>;
    const credentials = {
      accessKeyId: found.AccessKeyId!,
      secretAccessKey: found.SecretAccessKey!,
      sessionToken: found.Token!,
    };
    kept = { credentials, until: Date.parse(found.Expiration!) - RENEW_MS };
    return credentials;
  };

  return async (address, mail) => {
    const data = (text: string): object => ({ Data: text, Charset: "UTF-8" });
    const body = JSON.stringify({
      FromEmailAddress: from,
      // The address alone: with a name it would be a header to break out of.
      Destination: { ToAddresses: [address] },
      Content: {
        Simple: {
          Subject: data(mail.subject),
          Body: { Text: data(mail.text), Html: data(mail.html) },
        },
      },
      ConfigurationSetName: configurationSet,
    });
    let credentials: Credentials;
    try {
      credentials = await role();
    } catch {
      console.error("mail: no credentials from the machine's role");
      return "failed";
    }
    let response: Response;
    try {
      const date = new Date(now()).toISOString().replace(/[-:]|\.\d+/g, "");
      const headers = signedHeaders(url, body, date, region, credentials);
      const signal = AbortSignal.timeout(REQUEST_MS);
      response = await ask(url, { method: "POST", headers, body, signal });
    } catch {
      console.error("mail: no answer from SES");
      return "unsure";
    }
    if (response.ok) return "sent";
    // Only the kind of error: its message repeats the address.
    const kind = /^[A-Za-z]{1,60}/.exec(response.headers.get("x-amzn-errortype") ?? "")?.[0];
    console.error(`mail: SES answered ${response.status} ${kind ?? ""}`.trim());
    // In SES's test mode also every address that is not confirmed there.
    return kind === "MessageRejected" || kind === "BadRequestException" ? "refused" : "failed";
  };
}
