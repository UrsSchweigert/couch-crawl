/** The function as it is deployed: `handler`, set up from its environment, with a stand-in for AWS. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const OPERATOR = "operator@example.test";
const stored = new Map<string, Record<string, unknown>>();
let words = "";

class Command {
  constructor(readonly input: { Key?: { pk: { S: string } }; Item?: Record<string, unknown> }) {}
}
class Client {
  async send({ input }: Command) {
    if (input.Key) return { Item: stored.get(input.Key.pk.S) };
    if (input.Item) stored.set((input.Item.pk as { S: string }).S, input.Item);
    return {};
  }
}
vi.mock("@aws-sdk/client-dynamodb", () => ({
  ...{ DynamoDBClient: Client, GetItemCommand: Command },
  ...{ PutItemCommand: Command, TransactWriteItemsCommand: Command },
}));
vi.mock("@aws-sdk/client-s3", () => ({
  ...{ S3Client: Client, PutObjectCommand: Command, DeleteObjectCommand: Command },
}));
vi.mock("@aws-sdk/client-ssm", () => ({ SSMClient: Client, GetParametersCommand: Command }));

// The build puts these beside the program; here they are where they come from.
vi.mock("../src/invoice/fonts", async (real) => {
  const fonts = await real<typeof import("../src/invoice/fonts")>();
  return { ...fonts, loadFonts: () => fonts.loadFonts() };
});
vi.mock("../src/guides", async (real) => {
  const guides = await real<typeof import("../src/guides")>();
  return { ...guides, loadGuides: () => guides.loadGuides() };
});

describe("the live service", () => {
  beforeEach(() => {
    stored.clear();
    const names = "START_URL CREATE_KEY TABLE_NAME MAIL_CONFIGURATION_SET AWS_ACCESS_KEY_ID";
    const more = "AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN ACCOUNT_SECRET SERVER_KEY DEPLOY_BUCKET";
    for (const name of `${names} ${more}`.split(" ")) vi.stubEnv(name, "x");
    vi.stubEnv("AWS_REGION", "eu-central-1");
    vi.stubEnv("MAIL_FROM", "Wickwardens <invite@example.test>");
    vi.stubEnv("OPERATOR_EMAILS", OPERATOR);
    vi.stubEnv("SITE_URL", "https://example.test/play/");
    vi.stubEnv("ACCOUNT_PAGE", "https://example.test/admin/account.html");
    vi.stubEnv("STRIPE_MODE", "test");
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      words = JSON.parse(init.body).Content.Simple.Body.Text.Data;
      return new Response("{}");
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  /** A start of the function, which finds what was stored before. */
  async function started() {
    vi.resetModules();
    const { handler } = await import("../src/lambda");
    return async (method: string, rawPath: string, body?: unknown, token?: string) => {
      const answer = (await handler({
        requestContext: { http: { method, sourceIp: "192.0.2.1" } },
        rawPath,
        headers: token ? { authorization: `Bearer ${token}` } : {},
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })) as { statusCode: number; body?: string };
      return { status: answer.statusCode, body: answer.body && JSON.parse(answer.body) };
    };
  }

  it("confirms requests without a host automatically until the operator unticks it", async () => {
    const call = await started();
    const { ticket } = (await call("POST", "/signin/code", { email: OPERATOR })).body;
    const code = /\d{6}/.exec(words)![0];
    const { token } = (await call("POST", "/signin", { email: OPERATOR, code, ticket })).body;
    const opening = { windows: [], hosting: [], closed: [], capacity: 2 };
    expect((await call("PUT", "/operator/opening", opening, token)).status).toBe(204);
    const seen = async (ask: typeof call) =>
      (await ask("GET", "/operator/opening", undefined, token)).body.automatic;
    expect(await seen(call)).toEqual({ on: true, stripe: "test", ready: false });
    expect(await seen(await started())).toMatchObject({ on: true });

    expect((await call("PUT", "/operator/automatic", { on: false }, token)).status).toBe(204);
    expect(await seen(call)).toMatchObject({ on: false });
    // Also after the next deploy.
    const next = await started();
    expect(await seen(next)).toMatchObject({ on: false });
    await next("PUT", "/operator/automatic", { on: true }, token);
    expect(await seen(await started())).toMatchObject({ on: true });
  });
});
