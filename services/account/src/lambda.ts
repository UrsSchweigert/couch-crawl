/**
 * The account service on AWS (`crawl-account`): one function with a public URL, and a timer that
 * wakes the game server before a booked session. See `infra/aws/README.md`.
 */
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi, type Api, type ApiOptions } from "./api";
import { dynamoTable, DynamoDatabase } from "./dynamo";
import { loadFonts } from "./invoice/fonts";
import { MAX_BODY_BYTES } from "./limits";
import { sesSender } from "./sesSender";
import type { PublishInvitation } from "./texts";
import { endOf } from "./times";

/** The timer comes every 5 minutes: the server has at least 10 to start. */
const WAKE_MS = 15 * 60_000;

export interface FunctionEvent {
  /** Set by the timer (EventBridge); a call of the URL has no such field. */
  source?: string;
  requestContext?: { http?: { method?: string; sourceIp?: string } };
  rawPath?: string;
  rawQueryString?: string;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
}

export interface FunctionOptions extends ApiOptions {
  /** Wakes the game server. */
  wake: () => Promise<void>;
}

/** CORS is set on the function URL, not here. */
export function createFunction({ wake, ...options }: FunctionOptions) {
  const api: Api = createApi(options);
  const now = options.now ?? Date.now;

  async function tick(): Promise<void> {
    const at = now();
    const bookings = await api.bookings.sweep();
    const soon = bookings.some(
      (b) => b.state === "booked" && at >= b.start - WAKE_MS && at < endOf(b),
    );
    if (soon) await wake();
  }

  return async (event: FunctionEvent) => {
    if (event.source === "aws.events" && !event.requestContext) return tick();
    const { method = "", sourceIp = "" } = event.requestContext?.http ?? {};
    const query = event.rawQueryString ? `?${event.rawQueryString}` : "";
    const sent = Buffer.from(event.body ?? "", event.isBase64Encoded ? "base64" : "utf8");
    const [status, value] = await api.answer({
      method,
      url: `${event.rawPath ?? "/"}${query}`,
      authorization: event.headers?.authorization,
      serverKey: event.headers?.["x-server-key"],
      source: sourceIp,
      body: () => Promise.resolve(sent.length > MAX_BODY_BYTES ? undefined : sent.toString("utf8")),
    });
    return {
      statusCode: status,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
      ...(value === undefined ? {} : { body: JSON.stringify(value) }),
    };
  };
}

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

/** The one object the function may write: the operator's words, read by the game server at boot. */
async function invitationObject(bucket: string): Promise<PublishInvitation> {
  const sdk = "@aws-sdk/client-s3";
  const { S3Client, PutObjectCommand, DeleteObjectCommand } = await import(/* @vite-ignore */ sdk);
  const client = new S3Client({});
  const at = { Bucket: bucket, Key: "templates/invitation.json" };
  return async (template) => {
    await client.send(
      template
        ? new PutObjectCommand({
            ...at,
            Body: JSON.stringify(template),
            ContentType: "application/json",
          })
        : new DeleteObjectCommand(at),
    );
  };
}

async function fromEnvironment() {
  const startUrl = need("START_URL");
  const createKey = need("CREATE_KEY");
  return createFunction({
    database: new DynamoDatabase(await dynamoTable(need("TABLE_NAME"))),
    mail: sesSender({
      region: need("AWS_REGION"),
      from: need("MAIL_FROM"),
      configurationSet: need("MAIL_CONFIGURATION_SET"),
      // Read at each mail: the runtime renews them.
      credentials: () => ({
        accessKeyId: need("AWS_ACCESS_KEY_ID"),
        secretAccessKey: need("AWS_SECRET_ACCESS_KEY"),
        sessionToken: need("AWS_SESSION_TOKEN"),
      }),
    }),
    // No store: nothing is paid on the public service (D7).
    key: need("ACCOUNT_SECRET"),
    serverKey: need("SERVER_KEY"),
    operators: need("OPERATOR_EMAILS").split(","),
    site: need("SITE_URL"),
    accountPage: need("ACCOUNT_PAGE"),
    fonts: loadFonts(dirname(fileURLToPath(import.meta.url))),
    publishInvitation: await invitationObject(need("DEPLOY_BUCKET")),
    async wake() {
      const response = await fetch(startUrl, {
        method: "POST",
        headers: { "x-create-key": createKey },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) console.error(`account: the start function answered ${response.status}`);
    },
  });
}

let real: ReturnType<typeof fromEnvironment> | undefined;
export async function handler(event: FunctionEvent) {
  // A start that failed is tried again at the next call.
  real ??= fromEnvironment().catch((error: unknown) => {
    real = undefined;
    throw error;
  });
  return (await real)(event);
}
