/**
 * The account service on AWS (`crawl-account`): one function with a public URL, and a timer that
 * wakes the game server before a booked session, looks whether it answers, and tells the operators
 * of trouble (`watch.ts`). A new test session wakes it at once. See `infra/aws/README.md`.
 */
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { isLastLook } from "./faults";
import { historyOf } from "./history";
import { createApi, type Api, type ApiOptions } from "./api";
import type { Database } from "./database";
import { dynamoTable, DynamoDatabase, DynamoWatch } from "./dynamo";
import { loadGuides } from "./guides";
import { loadFonts } from "./invoice/fonts";
import { ANSWER_MS, MAX_BODY_BYTES, WAKE_MS } from "./limits";
import type { MailFiles } from "./mails";
import type { Mode } from "./mode";
import { sesSender } from "./sesSender";
import type { PictureFiles } from "./pictures";
import { wakesFor } from "./testSessions";
import type { StripeKeys } from "./stripe/client";
import type { StripeOptions } from "./stripe/payments";
import type { PublishInvitation } from "./texts";
import { endOf } from "./times";
import { BEAT, PATIENCE_MS, type ServerHealth } from "./watch";
import { Refusal } from "./refusal";

/** For the connection test and the overview: somebody waits, and the function answers few at once. */
const GLANCE_MS = 2500;
/** A failed look of the timer counts twice: a second one in a row is "repeatedly". */
const TICK_FAILED = 2;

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

export interface FunctionOptions extends Omit<ApiOptions, "wake" | "answers" | "glance"> {
  /** Wakes the game server, and gives the state its machine is in if that is known. */
  wake: () => Promise<string | void>;
  /** Asks the game server how it is; null if it does not answer. Without it nobody asks. */
  askServer?: () => Promise<ServerHealth | null>;
  /**
   * One short question to it, for the connection test (`checks.ts`) and the overview (`now.ts`).
   * `told`: the ticket that says that it is up for nothing else, that it has to stay, or that it is to
   * name its sessions.
   */
  glance?: (told?: string) => Promise<ServerHealth | null>;
}

/** CORS is set on the function URL, not here. */
export function createFunction({ wake, askServer, glance, ...options }: FunctionOptions) {
  const api: Api = createApi({
    ...{ ...options, wake: async () => void (await wake()) },
    ...(glance ? { glance, answers: async () => (await glance()) !== null } : {}),
  });
  const now = options.now ?? Date.now;

  async function tick(): Promise<void> {
    const at = now();
    let swept: Awaited<ReturnType<typeof api.bookings.sweep>> | undefined;
    let failed: { error: unknown } | undefined;
    try {
      swept = await api.bookings.sweep();
    } catch (error) {
      failed = { error };
      const full = error instanceof Refusal && error.reason === "store-full";
      await api.watch.note(full ? "store-full" : "service-failing", TICK_FAILED);
    }
    const { bookings = [], tests = [] } = swept ?? {};
    const within = (ms: number) =>
      bookings.filter((b) => b.state === "booked" && at >= b.start - ms && at < endOf(b));
    const answering = within(ANSWER_MS);
    const due = answering.length > 0;
    // The last step of a booked one is what made it so, or gave it this time.
    const sudden = answering.every((b) => at - (historyOf(b).at(-1)?.at ?? 0) < PATIENCE_MS);
    const near = within(WAKE_MS).length > 0;
    const [machine, server] = await Promise.all([
      near || tests.some((test) => wakesFor(test, at))
        ? wake().catch((error: unknown) => void (failed ??= { error }))
        : undefined,
      due || tests.length > 0 || bookings.some((b) => isLastLook(b, at))
        ? askServer?.()
        : undefined,
      // Waking does nothing to a machine that runs. If this fails, the next look tries again; a game
      // server from before #124 does not listen, and no connection test has started that one.
      near ? glance?.(api.checks.stay()).catch(() => null) : undefined,
    ]);
    const bytes = swept && options.database.bytes;
    const found = { due, sudden, server, machine: machine ?? undefined, bytes };
    const told = await api.watch.look(found).catch(() => {
      console.error("account: the watch for trouble does not work");
      return false;
    });
    // The alarm outside of this service waits for this line (infra/aws/setup_watch.py). It must not
    // hang on anything below, which may take until the function's time is up.
    if (swept && told) console.log(BEAT);
    // Also when the start function has failed: that is when sessions do.
    if (askServer && swept) {
      try {
        await api.bookings.watchServer(server === undefined ? undefined : server !== null);
      } catch {
        console.error("account: whether a session failed could not be written down");
        await api.watch.note("service-failing", TICK_FAILED);
      }
    }
    // AWS calls again in a minute, and twice at most.
    if (failed) throw failed.error;
    try {
      const rest = await api.checks.rest();
      if (rest) await glance?.(rest);
    } catch {
      // It stops all the same, after its usual half hour.
      console.error("account: the game server could not be told that it is up for a test only");
    }
    // After what is ours: that does not wait for what somebody has sent.
    try {
      await api.mails.take();
    } catch {
      console.error("account: the received mails could not be looked at");
      await api.watch.note("service-failing", TICK_FAILED);
    }
    try {
      await api.reports.mailDue();
    } catch {
      console.error("account: the monthly report could not be made");
      await api.watch.note("service-failing", TICK_FAILED);
    }
    // Last: nothing waits for Stripe, which may not answer until the function's time is up.
    try {
      await api.payments?.tick();
    } catch {
      console.error("account: the bills at Stripe could not be looked after");
      await api.watch.note("service-failing", TICK_FAILED);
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
      stripeSignature: event.headers?.["stripe-signature"],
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

/** How long the keys are kept in memory: a new one is in use after that. */
const KEYS_MS = 5 * 60_000;
/** A signature that fits none of the kept secrets has them read again, but not more often. */
const FRESH_MS = 60_000;

/** `infra/aws/setup_stripe.py` writes them. */
const PARAMETERS = {
  test: { key: "/crawl-stripe/test-key", webhook: "/crawl-stripe/test-webhook" },
  live: { key: "/crawl-stripe/live-key", webhook: "/crawl-stripe/live-webhook" },
};

/**
 * The keys of Stripe from two SecureStrings of the Parameter Store, read when they are needed: a
 * parameter that is missing stops payments and nothing else. Each mode has two of its own.
 */
export function stripeKeys(
  read: (names: string[]) => Promise<Record<string, string>>,
  mode: Mode,
  now: () => number = Date.now,
): StripeOptions["keys"] {
  let kept: { at: number; keys: Promise<StripeKeys> } | undefined;
  return async (fresh = false) => {
    if (kept && now() - kept.at < (fresh ? FRESH_MS : KEYS_MS)) return kept.keys;
    const names = PARAMETERS[mode];
    const keys = read(Object.values(names)).then((found) => {
      const [key, webhook] = [found[names.key], found[names.webhook]];
      if (!key || !webhook) throw new Error("a key of Stripe is missing");
      return { key, webhooks: webhook.split(",") };
    });
    const mine = { at: now(), keys };
    kept = mine;
    keys.catch(() => {
      if (kept === mine) kept = undefined;
    });
    return keys;
  };
}

/**
 * `STRIPE_MODE` decides alone whether money is real. Undefined, and payments stay off, for any other
 * word than these two, and for the test mode once there is real money: made-up cards would buy what
 * others have paid for (`mode.ts`).
 */
export async function modeFrom(
  word: string,
  database: Pick<Database, "atomically">,
): Promise<Mode | undefined> {
  if (word !== "test" && word !== "live") {
    console.error("account: STRIPE_MODE is not known; payments through Stripe stay off");
    return undefined;
  }
  if (word === "test" && (await database.atomically((tx) => tx.hasReal()))) {
    console.error("account: there is real money; payments in Stripe's test mode stay off");
    return undefined;
  }
  return word;
}

async function stripeFrom(word: string, database: Database): Promise<StripeOptions | undefined> {
  const mode = await modeFrom(word, database);
  if (!mode) return undefined;
  const sdk = "@aws-sdk/client-ssm";
  const { SSMClient, GetParametersCommand } = await import(/* @vite-ignore */ sdk);
  const client = new SSMClient({});
  return {
    mode,
    keys: stripeKeys(async (Names) => {
      const { Parameters = [] } = (await client.send(
        new GetParametersCommand({ Names, WithDecryption: true }),
      )) as { Parameters?: { Name: string; Value: string }[] };
      return Object.fromEntries(Parameters.map(({ Name, Value }) => [Name, Value]));
    }, mode),
  };
}

/**
 * The game server's `/health`, by its public name: so it is the way the players take that is tried,
 * name, certificate and all. Two tries, 10 seconds together: a restart takes two.
 */
export async function askGame(
  site: string,
  ask: typeof fetch = fetch,
  pause = 2000,
  { tries = 2, ms = 4000, told = "" } = {},
): Promise<ServerHealth | null> {
  const url = `https://game.${new URL(site).host}/health`;
  for (let attempt = 0; attempt < tries; attempt++) {
    if (attempt > 0) await new Promise((done) => setTimeout(done, pause));
    try {
      const response = await ask(url, {
        ...(told ? { headers: { "x-check": told } } : {}),
        signal: AbortSignal.timeout(ms),
      });
      const health = (await response.json()) as ServerHealth;
      if (response.ok && typeof health.idleSeconds === "number") return health;
    } catch {
      // The next try, or none.
    }
  }
  return null;
}

async function fromEnvironment() {
  const startUrl = need("START_URL");
  const createKey = need("CREATE_KEY");
  /** The files beside the program (`infra/aws/build_account.sh`). */
  const here = dirname(fileURLToPath(import.meta.url));
  const table = await dynamoTable(need("TABLE_NAME"));
  const database = new DynamoDatabase(table);
  const stripeMode = process.env.STRIPE_MODE;
  return createFunction({
    database,
    watch: new DynamoWatch(table),
    askServer: () => askGame(need("SITE_URL")),
    glance: (told) => askGame(need("SITE_URL"), fetch, 0, { tries: 1, ms: GLANCE_MS, told }),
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
    // No store: that one is a stand-in. Not set until the owner has run infra/aws/setup_stripe.py:
    // until then the operator sends invoices and marks bookings as paid.
    ...(stripeMode ? { stripe: await stripeFrom(stripeMode, database) } : {}),
    key: need("ACCOUNT_SECRET"),
    serverKey: need("SERVER_KEY"),
    operators: need("OPERATOR_EMAILS").split(","),
    // The owner's word of 2026-12-27, until they untick it in the panel.
    autoConfirm: true,
    site: need("SITE_URL"),
    accountPage: need("ACCOUNT_PAGE"),
    fonts: loadFonts(here),
    guides: loadGuides(here),
    // Not set until the bucket is there (infra/aws/README.md): then no pictures are taken.
    ...(process.env.PHOTO_BUCKET
      ? { pictures: await pictureBucket(process.env.PHOTO_BUCKET) }
      : {}),
    // Neither is set until the owner has run infra/aws/setup_replies.py: until then answers go to
    // the operator's own inbox, and the panel says that it receives none.
    ...(process.env.MAIL_BUCKET ? { received: await mailBucket(process.env.MAIL_BUCKET) } : {}),
    ...(process.env.REPLY_DOMAIN ? { replyDomain: process.env.REPLY_DOMAIN } : {}),
    // Not set until the owner has run it with --answer, which gives the right to write as it.
    ...(process.env.ANSWER_FROM ? { answerFrom: process.env.ANSWER_FROM } : {}),
    publishInvitation: await invitationObject(need("DEPLOY_BUCKET")),
    async wake() {
      const response = await fetch(startUrl, {
        method: "POST",
        headers: { "x-create-key": createKey },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        console.error(`account: the start function answered ${response.status}`);
        return undefined;
      }
      return ((await response.json()) as { state?: string }).state;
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
