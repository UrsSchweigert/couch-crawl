/**
 * The account service on AWS (`crawl-account`): one function with a public URL, and a timer that
 * wakes the game server before a booked session. A new test session wakes it at once. See `infra/aws/README.md`.
 */
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi, type Api, type ApiOptions } from "./api";
import { dynamoTable, DynamoDatabase } from "./dynamo";
import { loadFonts } from "./invoice/fonts";
import { MAX_BODY_BYTES } from "./limits";
import type { MailFiles } from "./mails";
import { sesSender } from "./sesSender";
import type { PictureFiles } from "./pictures";
import { wakesFor } from "./testSessions";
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
  const api: Api = createApi({ ...options, wake });
  const now = options.now ?? Date.now;

  async function tick(): Promise<void> {
    const at = now();
    const { bookings, tests } = await api.bookings.sweep();
    const soon = bookings.some(
      (b) => b.state === "booked" && at >= b.start - WAKE_MS && at < endOf(b),
    );
    if (soon || tests.some((test) => wakesFor(test, at))) await wake();
    // Last: nothing above waits for what somebody has sent.
    try {
      await api.mails.take();
    } catch {
      console.error("account: the received mails could not be looked at");
    }
    try {
      await api.reports.mailDue();
    } catch {
      console.error("account: the monthly report could not be made");
    }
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
      body: (max = MAX_BODY_BYTES) =>
        Promise.resolve(sent.length > max ? undefined : sent.toString("utf8")),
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

/** A bucket of its own, which nobody else reads and which deletes after 30 days. */
async function pictureBucket(bucket: string): Promise<PictureFiles> {
  const sdk = "@aws-sdk/client-s3";
  const {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectsCommand,
    ListObjectsV2Command,
  } = await import(/* @vite-ignore */ sdk);
  const client = new S3Client({});
  return {
    async put(Key, Body) {
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key, Body, ContentType: "image/jpeg" }),
      );
    },
    async get(Key) {
      try {
        const { Body } = await client.send(new GetObjectCommand({ Bucket: bucket, Key }));
        return Buffer.from(await Body.transformToByteArray());
      } catch (error) {
        if ((error as Error).name === "NoSuchKey") return undefined;
        throw error;
      }
    },
    async remove(keys) {
      // At most a thousand in one call: more than an account can have.
      const Objects = keys.map((Key) => ({ Key }));
      const { Errors = [] } = await client.send(
        new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects, Quiet: true } }),
      );
      if (Errors.length > 0) throw new Error("not all pictures were deleted");
    },
    async list(Prefix) {
      const keys: string[] = [];
      let ContinuationToken: string | undefined;
      do {
        const page = (await client.send(
          new ListObjectsV2Command({ Bucket: bucket, Prefix, ContinuationToken }),
        )) as { Contents?: { Key: string }[]; NextContinuationToken?: string };
        keys.push(...(page.Contents ?? []).map(({ Key }) => Key));
        ContinuationToken = page.NextContinuationToken;
      } while (ContinuationToken);
      return keys;
    },
  };
}

/** Mails from team leads: SES writes them there, and nobody but this function reads them. */
async function mailBucket(Bucket: string): Promise<MailFiles> {
  const sdk = "@aws-sdk/client-s3";
  const {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectsCommand,
    ListObjectsV2Command,
  } = await import(/* @vite-ignore */ sdk);
  const client = new S3Client({});
  return {
    async list(Prefix) {
      const { Contents = [] } = (await client.send(
        new ListObjectsV2Command({ Bucket, Prefix }),
      )) as { Contents?: { Key: string; Size: number; LastModified: Date }[] };
      return Contents.map((o) => ({ key: o.Key, size: o.Size, at: o.LastModified.getTime() }));
    },
    async get(Key, most) {
      try {
        const Range = `bytes=0-${most - 1}`;
        const { Body } = await client.send(new GetObjectCommand({ Bucket, Key, Range }));
        return Buffer.from(await Body.transformToByteArray());
      } catch (error) {
        // An empty object has no first byte.
        if (["NoSuchKey", "InvalidRange"].includes((error as Error).name)) return undefined;
        throw error;
      }
    },
    async put(Key, Body) {
      const ContentType = "text/plain; charset=utf-8";
      await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType }));
    },
    async remove(keys) {
      const Objects = keys.map((Key) => ({ Key }));
      const { Errors = [] } = await client.send(
        new DeleteObjectsCommand({ Bucket, Delete: { Objects, Quiet: true } }),
      );
      if (Errors.length > 0) throw new Error("not all mails were deleted");
    },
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
    // Not set until the bucket is there (infra/aws/README.md): then no pictures are taken.
    ...(process.env.PHOTO_BUCKET
      ? { pictures: await pictureBucket(process.env.PHOTO_BUCKET) }
      : {}),
    // Neither is set until the owner has run infra/aws/setup_replies.py: until then answers go to
    // the operator's own inbox, and the panel says that it receives none.
    ...(process.env.MAIL_BUCKET ? { received: await mailBucket(process.env.MAIL_BUCKET) } : {}),
    ...(process.env.REPLY_DOMAIN ? { replyDomain: process.env.REPLY_DOMAIN } : {}),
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
