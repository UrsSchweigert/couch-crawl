/** The how-to guides: which mail carries which, who can download them, and whether they are true. */
import { globSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CREDIT_HOURS,
  EARLY_MINUTES,
  FAILED_MINUTES,
  KICKOFF_MINUTES,
  MONEY_BACK,
} from "@couch-crawl/protocol";
import { describe, expect, it, vi } from "vitest";
import { sourcesOf } from "../../../tools/guides/sources";
import { GUIDES, guidesWith, loadGuides, type GuideId } from "../src/guides";
import { MailRefused, type Mail } from "../src/mail";
import { rawMail, sesSender } from "../src/sesSender";
import { DEFINITIONS, type TemplateId } from "../src/templates";
import { DAY, OPERATOR, at, testService } from "./helpers";

const ROOT = join(import.meta.dirname, "../../..");
const IDS = Object.keys(GUIDES) as GuideId[];
const EMAIL = "lead@example.test";
const FOR_LEADS = [GUIDES.lead, GUIDES.player];
const files = (mail: Mail): string[] => (mail.attachments ?? []).map(({ name }) => name);

describe("the guides in the mails", () => {
  const service = testService();
  const sent = () =>
    service.mails
      .filter(({ address, mail }) => address === EMAIL && !mail.subject.includes("code"))
      .map(({ mail }) => mail);
  const play = { kind: "play", size: "small", host: "kickoff" };

  it("go with the request and with the link, and not with the mail about paying", async () => {
    await service.open();
    const token = await service.signIn(EMAIL);
    const { id } = (await service.confirmed(token, { ...play, start: at(5 * DAY) })).body;
    await service.asOperator("POST", "/operator/paid", { booking: id });
    expect(sent().map((mail) => [mail.subject, files(mail)])).toEqual([
      ["We have your Wickwardens request", FOR_LEADS],
      ["Your Wickwardens request is confirmed: payment is next", []],
      ["Your Wickwardens link", FOR_LEADS],
    ]);
    expect(sent()[0]!.text).toMatch(/\n\nAttached: a guide for you, and a guide for your players/);
    // Before the thanks and the signature.
    expect(sent()[0]!.text).toMatch(
      /\(PDF\)\.\n\nThank you for your request\.\n\nWickwardens team$/,
    );
    expect(sent()[1]!.text).not.toContain("Attached");
    for (const { data } of sent()[0]!.attachments!) {
      expect(data.subarray(0, 5).toString()).toBe("%PDF-");
    }
    // The operator's own mails stay as they were.
    for (const { address, mail } of service.mails) {
      if (address === OPERATOR) expect(mail.attachments).toBeUndefined();
    }
  });

  it("go with a confirmed trial, and with nothing after that", async () => {
    await service.open();
    const token = await service.signIn(EMAIL);
    const { id } = (await service.confirmed(token, { kind: "trial", start: at(DAY) })).body;
    expect(files(sent().at(-1)!)).toEqual(FOR_LEADS);
    await service.asOperator("PUT", `/operator/bookings/${id}`, { start: at(2 * DAY) });
    await service.asOperator("DELETE", `/operator/bookings/${id}`);
    expect(sent()).toHaveLength(4);
    expect(sent().slice(2).flatMap(files)).toEqual([]);
  });

  it("never bring the host's or the operator's to a team lead, whatever the mail", () => {
    const guides = loadGuides();
    expect(Object.keys(guides)).toEqual(IDS);
    for (const id of Object.keys(DEFINITIONS) as TemplateId[]) {
      for (const { name } of guidesWith(id, guides)) expect(FOR_LEADS).toContain(name);
    }
  });

  for (const [how, error] of [
    ["is refused", new MailRefused("too large")],
    ["gets no answer", new Error("timeout")],
  ] as const) {
    it(`do not keep a mail from going out: one that ${how} goes without them`, async () => {
      await service.open();
      const token = await service.signIn(EMAIL);
      const push = service.mails.push.bind(service.mails);
      service.mails.push = (entry) => {
        if (entry.mail.attachments) throw error;
        return push(entry);
      };
      const { status, body } = await service.ask(
        "POST",
        "/bookings",
        { kind: "trial", start: at(DAY) },
        token,
      );
      expect(status).toBe(201);
      expect(sent()).toHaveLength(1);
      expect(sent()[0]!.text).not.toContain("Attached");
      // What is kept is what went out.
      const { mails } = (await service.asOperator("GET", `/operator/mails/${body.id}`)).body;
      expect(mails).toMatchObject([{ files: [] }]);
      expect(mails[0].outcome).toBeUndefined();
      expect(mails[0].text).toBe(sent()[0]!.text);
    });
  }

  it("can be missing or in part: the rest goes all the same", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const folder = mkdtempSync(join(tmpdir(), "guides-"));
    expect(guidesWith("received", loadGuides(folder))).toEqual([]);
    writeFileSync(join(folder, GUIDES.player), "%PDF-");
    expect(guidesWith("received", loadGuides(folder)).map(({ name }) => name)).toEqual([
      GUIDES.player,
    ]);
    expect(error).toHaveBeenCalledTimes(7);
  });

  it("stay far below what mailboxes take, and are given up early enough for a second try", async () => {
    const attachments = guidesWith("released", loadGuides());
    const mail: Mail = { subject: "Link", text: "Link", attachments, within: 20 };
    // SES takes 40 MB; many a company's mailbox only 10.
    expect(rawMail("a@example.test", EMAIL, mail).length).toBeLessThan(3_000_000);
    const silent = sesSender({
      ...{ region: "eu-central-1", from: "a@example.test", configurationSet: "x" },
      credentials: () => ({ accessKeyId: "a", secretAccessKey: "b", sessionToken: "c" }),
      fetch: (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener("abort", () => reject(new Error("late")));
        }),
    });
    await expect(silent.send(EMAIL, mail)).rejects.toThrow("late");
  });
});

describe("a mail with headers of its own", () => {
  it("is sent raw, with and without files", async () => {
    const bodies: string[] = [];
    const sender = sesSender({
      ...{ region: "eu-central-1", from: "a@example.test", configurationSet: "x" },
      credentials: () => ({ accessKeyId: "a", secretAccessKey: "b", sessionToken: "c" }),
      fetch: async (_, init) => {
        bodies.push(init!.body as string);
        return new Response("{}");
      },
    });
    const plain = { subject: "S", text: "T", replyTo: "b@example.test" };
    await sender.send(EMAIL, { ...plain, headers: { "Auto-Submitted": "auto-forwarded" } });
    await sender.send(EMAIL, plain);
    const [raw, simple] = bodies.map((body) => JSON.parse(body).Content);
    const text = Buffer.from(raw.Raw.Data, "base64").toString();
    expect(text).toContain("\r\nAuto-Submitted: auto-forwarded\r\n");
    expect(text).toContain("\r\nReply-To: b@example.test\r\n");
    expect(text).toContain(Buffer.from("T").toString("base64"));
    expect(simple.Simple).toBeDefined();
  });
});

describe("the guides in the operator panel", () => {
  const service = testService();

  it("are there for the operator alone", async () => {
    const lead = await service.signIn(EMAIL);
    for (const id of IDS) {
      const path = `/operator/guides/${id}`;
      const got = await service.asOperator("GET", path);
      expect(got.status).toBe(200);
      expect(got.body.name).toBe(GUIDES[id]);
      expect(Buffer.from(got.body.pdf, "base64").equals(loadGuides()[id]!)).toBe(true);
      // The function on AWS answers with 6 MB at most.
      expect(got.body.pdf.length).toBeLessThan(4_000_000);
      expect((await service.ask("GET", path)).status).toBe(401);
      expect((await service.ask("GET", path, undefined, lead)).status).toBe(403);
    }
    for (const id of ["nothing", "constructor", "..%2Fpackage.json"]) {
      expect((await service.asOperator("GET", `/operator/guides/${id}`)).status).toBe(404);
    }
  });

  it("are in the function's zip", () => {
    const script = readFileSync(join(ROOT, "infra/aws/build_account.sh"), "utf8");
    expect(script).toContain('cp services/account/guides/*.pdf "$work/"');
    expect(script).toContain("./*.pdf");
  });
});

describe("what the guides say", () => {
  const html = (id: GuideId): string =>
    readFileSync(join(ROOT, `tools/guides/${id}.html`), "utf8").replace(/\s+/g, " ");

  it("is what the PDFs were made from (else: npm run guides)", () => {
    const made = readFileSync(join(ROOT, "services/account/guides/sources.txt"), "utf8").trim();
    expect(made).toBe(sourcesOf());
  });

  it("names buttons and titles as the pages do", () => {
    const pages = globSync("apps/{admin,game}/{*.html,src/**/*.ts}", { cwd: ROOT })
      .map((path) => readFileSync(join(ROOT, path), "utf8").replace(/\s+/g, " "))
      .join("\n");
    const missing = IDS.flatMap((id) =>
      [...html(id).matchAll(/<b class="ui">(.*?)<\/b>/g)]
        .map(([, words]) => words!)
        .filter((words) => !['"', "'", "`", ">", " "].some((q) => pages.includes(q + words)))
        .map((words) => `${id}: ${words}`),
    );
    expect(missing).toEqual([]);
  });

  it("has the numbers of the rules", () => {
    const facts: Record<string, number> = {
      days: MONEY_BACK.days,
      hours: MONEY_BACK.hours,
      percent: MONEY_BACK.percent,
      credit: CREDIT_HOURS,
      failed: FAILED_MINUTES,
      kickoff: KICKOFF_MINUTES,
      early: EARLY_MINUTES,
    };
    const said = IDS.flatMap((id) => [
      ...html(id).matchAll(/<span data-fact="(\w+)">(\d+)<\/span>/g),
    ]);
    expect(new Set(said.map(([, fact]) => fact))).toEqual(new Set(Object.keys(facts)));
    for (const [, fact, number] of said) expect(Number(number), fact).toBe(facts[fact!]);
  });

  it("holds no address, and for the team no price and no way to pay (D16)", () => {
    for (const id of IDS) expect(html(id)).not.toMatch(/@|https?:/);
    for (const id of ["lead", "player"] as const) {
      expect(html(id)).not.toMatch(/EUR|€|\bprices?\b|\bcosts? \d|Stripe|host link|operator/i);
    }
  });
});
