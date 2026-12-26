import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InviteOutcome } from "@couch-crawl/protocol";
import { mailProgram } from "../src/invitations";
import { MAILS_PER_DAY, SENDING_MS } from "../src/limits";
import { DailyLimit, startMailer } from "../src/mailer";
import { decodeInvitationText, invitationMail, type Mail } from "../src/mailText";
import { sesMail, signedHeaders } from "../src/ses";

const SITE = "https://game.test/";
/** Two seats, as the game server makes them. */
const SEATS = ["a".repeat(40), "b".repeat(40)];
const ANNA = { name: "Anna Berg", address: "anna@example.com" };
const BEN = { name: "Ben", address: "ben@example.com" };

let folder = "";
let logged: string[] = [];
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "mail-"));
  logged = [];
  for (const kind of ["log", "error", "warn"] as const) {
    vi.spyOn(console, kind).mockImplementation((...args) => void logged.push(args.join(" ")));
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  // Whatever happened: nobody's name or address is in a log.
  expect(logged.join("\n")).not.toMatch(/anna|ben|urs|@/i);
  rmSync(folder, { recursive: true });
});

describe("the invitation", () => {
  it("has the names, the link and what to do, as text and as HTML", () => {
    const mail = invitationMail("Urs", ANNA, `${SITE}?code=ABCDEFGH`);
    expect(mail.subject).not.toMatch(/Anna|Urs/);
    for (const body of [mail.text, mail.html]) {
      expect(body).toContain("Hello Anna Berg,");
      expect(body).toContain("Urs invites you");
      expect(body).toContain(`${SITE}?code=ABCDEFGH`);
      expect(body).toMatch(/laptop.*mouse.*keyboard/);
      expect(body).toMatch(/Urs tells you when/);
      expect(body).toMatch(
        /Thank you, and have fun\.[^]*Wickwardens team[^]*You get this mail because/,
      );
    }
  });

  it("shows markup in a name as text, should a check ever miss it", () => {
    const mail = invitationMail("<a href='x'>", { ...ANNA, name: "<script>&" }, SITE);
    expect(mail.html).not.toMatch(/<script|<a href='x'/);
    expect(mail.html).toContain("Hello &lt;script&gt;&amp;,");
  });
});

describe("the daily limit", () => {
  it("outlives a restart, starts again each day and keeps only a count", () => {
    const file = join(folder, "count.json");
    let day = "2026-12-22";
    const limit = () => new DailyLimit(file, () => day);
    expect(limit().take(MAILS_PER_DAY - 1)).toBe(true);
    expect(limit().take(2)).toBe(false);
    expect(limit().left()).toBe(1);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ day, count: MAILS_PER_DAY - 1 });
    day = "2026-12-23";
    expect(limit().left()).toBe(MAILS_PER_DAY);
    limit().take(5);
    limit().giveBack(2);
    expect(limit().left()).toBe(MAILS_PER_DAY - 3);
    // Never more than a day's worth, also when midnight came in between.
    day = "2026-12-24";
    limit().giveBack(2);
    expect(limit().left()).toBe(MAILS_PER_DAY);
    writeFileSync(file, "{");
    expect(() => limit().take(1)).toThrow();
  });
});

describe("the mail program", () => {
  let server: Server | undefined;
  afterEach(() => void server?.close());

  async function start(outcomes: InviteOutcome[], now = () => 0) {
    const sent: { address: string; mail: Mail }[] = [];
    const limit = new DailyLimit(join(folder, "count.json"));
    const send = async (address: string, mail: Mail) => {
      sent.push({ address, mail });
      return outcomes.shift() ?? "sent";
    };
    const socket = join(folder, "socket");
    server = await startMailer({ site: SITE, limit, send, now }, socket);
    return { sent, limit, program: mailProgram(socket) };
  }

  it("sends a mail of its own words to each and says what became of it", async () => {
    const { sent, limit, program } = await start(["refused", "sent"]);
    const result = await program.send("ABCDEFGH", { from: "Urs", players: [ANNA, BEN] }, SEATS);
    expect(result).toEqual({ results: ["refused", "sent"] });
    expect(sent.map((s) => s.address)).toEqual([ANNA.address, BEN.address]);
    // To each their own link, and to nobody that of another.
    for (const [i, name] of ["Anna+Berg", "Ben"].entries()) {
      const { text, html } = sent[i]!.mail;
      expect(text).toContain(`${SITE}?code=ABCDEFGH#seat=${SEATS[i]}&name=${name}\n`);
      expect(html).toContain(`href="${SITE}?code=ABCDEFGH#seat=${SEATS[i]}&amp;name=${name}"`);
      expect(text + html).not.toContain(SEATS[1 - i]);
    }
    expect(limit.left()).toBe(MAILS_PER_DAY - 2);
  });

  it("stops at the first mail that gets no answer", async () => {
    const { sent, program } = await start(["unsure"]);
    const result = await program.send("ABCDEFGH", { from: "Urs", players: [ANNA, BEN] }, SEATS);
    expect(result).toEqual({ results: ["unsure", "failed"] });
    expect(sent).toHaveLength(1);
  });

  it("starts no mail that the game server would no longer wait for", async () => {
    let clock = 0;
    const { sent, limit, program } = await start([], () => (clock += SENDING_MS / 2 + 1));
    const result = await program.send("ABCDEFGH", { from: "Urs", players: [ANNA, BEN] }, SEATS);
    expect(result).toEqual({ results: ["sent", "failed"] });
    expect(sent).toHaveLength(1);
    // What was not sent does not count.
    expect(limit.left()).toBe(MAILS_PER_DAY - 1);
  });

  it("sends nothing when it cannot count, and says so", async () => {
    const { sent, program } = await start([]);
    writeFileSync(join(folder, "count.json"), "{");
    const result = await program.send("ABCDEFGH", { from: "Urs", players: [ANNA] }, [SEATS[0]!]);
    expect(result).toEqual({ results: ["failed"] });
    expect(sent).toEqual([]);
  });

  it("checks everything itself and keeps the daily limit", async () => {
    const { sent, limit, program } = await start([]);
    const bad = { name: "Anna\nBcc: x", address: "anna@example.com" };
    await program.send("ABCDEFGH", { from: "Urs", players: [bad] }, [SEATS[0]!]);
    await program.send("https://x", { from: "Urs", players: [ANNA] }, [SEATS[0]!]);
    // A seat for each, and nothing else in the link.
    const both = { from: "Urs", players: [ANNA, BEN] };
    await program.send("ABCDEFGH", both, []);
    await program.send("ABCDEFGH", both, [SEATS[0]!]);
    await program.send("ABCDEFGH", both, [SEATS[0]!, "x&name=https://else.example"]);
    expect(sent).toEqual([]);
    limit.take(MAILS_PER_DAY - 1);
    const result = await program.send("ABCDEFGH", { from: "Urs", players: [ANNA, BEN] }, SEATS);
    expect(result).toEqual({ left: 1 });
    expect(sent).toEqual([]);
  });

  it("counts as not sent when it does not run", async () => {
    const program = mailProgram(join(folder, "nobody"));
    const result = await program.send("ABCDEFGH", { from: "Urs", players: [ANNA] }, [SEATS[0]!]);
    expect(result).toEqual({ results: ["failed"] });
  });
});

describe("SES", () => {
  const credentials = {
    accessKeyId: "AKIDEXAMPLE",
    secretAccessKey: "not-a-real-secret",
    sessionToken: "not-a-real-token",
  };

  it("signs as AWS's own library does", () => {
    const url = new URL("https://email.eu-central-1.amazonaws.com/v2/email/outbound-emails");
    const headers = signedHeaders(
      url,
      '{"a":"ü"}',
      "20261222T101500Z",
      "eu-central-1",
      credentials,
    );
    // Computed with botocore 1.42.97 for the same request.
    expect(headers.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20261222/eu-central-1/ses/aws4_request, " +
        "SignedHeaders=content-type;host;x-amz-date;x-amz-security-token, " +
        "Signature=fb64a685a54cfd2c6ed4d70624c3bb7158cfc2160ab3f33210623fe1236f1e82",
    );
  });

  function setup(answer: () => Response) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fake = async (input: unknown, init: RequestInit = {}): Promise<Response> => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("/api/token")) return new Response("token");
      if (url.endsWith("/security-credentials/")) return new Response("role");
      if (url.endsWith("/security-credentials/role")) {
        const found = { AccessKeyId: "A", SecretAccessKey: "S", Token: "T" };
        return Response.json({ ...found, Expiration: "2026-12-22T16:00:00Z" });
      }
      return answer();
    };
    const send = sesMail({
      region: "eu-central-1",
      from: "Wickwardens <invite@example.test>",
      configurationSet: "set",
      fetch: fake as typeof fetch,
      now: () => Date.parse("2026-12-22T10:00:00Z"),
    });
    return { calls, send: () => send(ANNA.address, invitationMail("Urs", ANNA, SITE)) };
  }

  it("sends to one address without a name, and asks for credentials once", async () => {
    const { calls, send } = setup(() => Response.json({ MessageId: "1" }));
    expect(await send()).toBe("sent");
    expect(await send()).toBe("sent");
    expect(calls).toHaveLength(5);
    const body = JSON.parse(calls[3]!.init.body as string) as Record<string, unknown>;
    expect(body).toMatchObject({
      FromEmailAddress: "Wickwardens <invite@example.test>",
      Destination: { ToAddresses: [ANNA.address] },
      ConfigurationSetName: "set",
    });
  });

  it("tells a refused address from a failure, and never logs SES's message", async () => {
    const error = (status: number, kind: string) => () =>
      Response.json(
        { message: `Email address is not verified: ${ANNA.address}` },
        { status, headers: { "x-amzn-errortype": `${kind}:http://x/${ANNA.address}` } },
      );
    expect(await setup(error(400, "MessageRejected")).send()).toBe("refused");
    expect(await setup(error(400, "SendingPausedException")).send()).toBe("failed");
    expect(await setup(error(403, "AccessDeniedException")).send()).toBe("failed");
    expect(await setup(error(429, "TooManyRequestsException")).send()).toBe("failed");
    const lost = setup(() => {
      throw new TypeError(`no answer for ${ANNA.address}`);
    });
    expect(await lost.send()).toBe("unsure");
    expect(logged).toContain("mail: SES answered 400 MessageRejected");
  });
});

describe("the operator's words for invitations", () => {
  const written = { subject: "Los geht's", body: "Hi {name} <b>, {from} asks you.\n\n{link}" };

  it("stand around the program's own link and footer", () => {
    const template = decodeInvitationText(JSON.stringify(written));
    const mail = invitationMail("Urs", ANNA, `${SITE}?code=ABCDEFGH`, template);
    expect(mail.subject).toBe(written.subject);
    expect(mail.text).toContain(`${SITE}?code=ABCDEFGH`);
    expect(mail.text).toContain("entered your name and address");
    expect(mail.html).toContain("&lt;b&gt;");
    expect(mail.html).toContain(`href="${SITE}?code=ABCDEFGH"`);
  });

  it("are refused with an address of their own, without the link or when broken", () => {
    for (const body of ["no link", "{link} https://else.example", "{link} {code}"]) {
      expect(decodeInvitationText(JSON.stringify({ ...written, body }))).toBeUndefined();
    }
    expect(decodeInvitationText("{")).toBeUndefined();
  });
});
