/** The conversations at the public address: what arrives, the operator's answers, and how long. */
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { emptyData, encodeData, over, shedTalks, type Talk, type TalkMail } from "../src/database";
import { KEPT, PUBLIC_INBOX } from "../src/mails";
import { rawMail } from "../src/sesSender";
import { TALKS, bareSubject, quoteOf, type TalkLine, type TalkMailView } from "../src/talks";
import { DAY, HOUR, OPERATOR, START, at, testService } from "./helpers";

const INFO = "info@game.example.test";
const KIM = "kim@example.test";
const LEAD = "lead@example.test";
const PASSED = (domain = "example.test") =>
  `amazonses.com; spf=pass; dkim=pass; dmarc=pass header.from=${domain};`;

let answers = 0;
const newId = (): string => (++answers).toString(16).padStart(16, "0");

function calls(service: ReturnType<typeof testService>) {
  const write = (headers: Record<string, string>, text = "How many can play?"): Promise<void> => {
    const all = { "Authentication-Results": PASSED(), From: KIM, To: INFO, ...headers };
    const lines = Object.entries(all).map(([name, value]) => `${name}: ${value}`);
    return service.arrives([...lines, "", text].join("\r\n"), undefined, PUBLIC_INBOX);
  };
  const state = async () => (await service.asOperator("GET", "/operator/talks")).body;
  const talks = async (): Promise<TalkLine[]> => (await state()).talks;
  const mailsOf = async (talk: string): Promise<TalkMailView[]> =>
    (await service.asOperator("GET", `/operator/talks/${talk}`)).body.mails;
  const waiting = async (): Promise<number> =>
    (await service.asOperator("GET", "/operator/bookings")).body.talks.waiting;
  /** Answers the newest mail of the newest conversation. */
  const answer = async (text = "Up to ten.", more: object = {}) => {
    const [talk] = await talks();
    const mail = (await mailsOf(talk!.id)).filter(({ ours }) => !ours).at(-1)!;
    const asked = { talk: talk!.id, mail: mail.id, id: newId(), text, ...more };
    return { ...(await service.asOperator("POST", "/operator/talks", asked)), asked };
  };
  const sent = () => service.mails.filter(({ mail }) => mail.from !== undefined);
  const copies = () => service.mails.filter(({ mail }) => mail.subject.startsWith("Fwd: "));
  return { write, state, talks, mailsOf, waiting, answer, sent, copies };
}

describe("mails to the public address in the panel", () => {
  const service = testService({ receiving: true, answering: true });
  const { write, state, talks, mailsOf, waiting, answer, sent, copies } = calls(service);

  it("are listed with sender, time, subject, text and names of files, the newest first", async () => {
    await write({ Subject: "A question", "Message-ID": "<one@mail.test>" });
    service.time += HOUR;
    const type = 'multipart/mixed; boundary="b"';
    const parts = [
      ...["--b", "", "See the plan.", "--b"],
      ...['Content-Disposition: attachment; filename="plan.pdf"', "", "x", "--b--"],
    ];
    await write(
      { From: "sam@example.test", Subject: "Offer", "Content-Type": type },
      parts.join("\r\n"),
    );
    expect(await state()).toMatchObject({ address: INFO, receiving: true, answering: true });
    expect(await talks()).toEqual([
      expect.objectContaining({
        ...{ subject: "Offer", with: "sam@example.test", at: at(HOUR), mails: 1, waits: true },
      }),
      expect.objectContaining({ subject: "A question", with: KIM, at: at(0), waits: true }),
    ]);
    expect(await waiting()).toBe(2);
    const [offer, question] = await talks();
    expect(await mailsOf(offer!.id)).toMatchObject([
      { text: "See the plan.", files: ["plan.pdf"] },
    ]);
    expect(await mailsOf(question!.id)).toEqual([
      {
        ...{ id: expect.any(String), at: at(0), with: KIM, ours: false, forwarded: true },
        ...{ text: "How many can play?", files: [] },
      },
    ]);
    // The full copy still goes to the operator's own mailbox, and says where to answer.
    const copy = copies().at(-1)!;
    expect(copy).toMatchObject({ address: OPERATOR, mail: { replyTo: "sam@example.test" } });
    expect(copy.mail.attachments).toHaveLength(1);
    expect(copy.mail.text).toContain(
      `https://admin.example.test/operator.html#mails/${offer!.id}\n`,
    );
    expect(copy.mail.text).toContain("shows the address of your own mailbox");
  });

  it("are answered from that address, with what they answer quoted, and that is kept", async () => {
    await service.asOperator("PUT", "/operator/settings", {
      ...{ replyTo: "inbox@example.test", country: "DE", paymentDays: 14, smallBusiness: true },
    });
    await write(
      { Subject: "AW: A question", "Message-ID": "<one@mail.test>" },
      "How many?\r\nI wrote to inbox@example.test before.",
    );
    expect((await answer("Up to ten.\r\n\r\nWickwardens team")).status).toBe(204);
    const [out, ...more] = sent();
    expect(more).toEqual([]);
    expect(out).toEqual({
      address: KIM,
      mail: {
        from: `Wickwardens <${INFO}>`,
        subject: "Re: A question",
        text:
          "Up to ten.\n\nWickwardens team\n\n" +
          `${KIM}, 2027-01-04 00:01 UTC:\n> How many?\n> I wrote to [...] before.\n`,
        headers: { "In-Reply-To": "<one@mail.test>", References: "<one@mail.test>" },
      },
    });
    // Nowhere in it, the head included.
    expect(rawMail(out!.mail.from!, KIM, out!.mail)).not.toMatch(/boss@|inbox@/);
    const [talk] = await talks();
    expect(talk).toMatchObject({ waits: false, mails: 2, with: KIM });
    expect(await waiting()).toBe(0);
    const kept = (await mailsOf(talk!.id))[1]!;
    expect(kept).toMatchObject({ ours: true, text: "Up to ten.\n\nWickwardens team" });
    expect(kept.quoted).toContain("> How many?");
    expect(kept.unsure).toBeUndefined();
  });

  it("show in one conversation with what was written before, and wait again", async () => {
    await write({ Subject: "A question", "Message-ID": "<one@mail.test>" });
    service.messageId = "<ses-1@eu-central-1.amazonses.com>";
    await answer();
    // By our own mail alone, and by theirs alone: programs differ in what they name.
    for (const [name, value] of [
      ["In-Reply-To", service.messageId],
      ["References", "<one@mail.test> <unknown@mail.test>"],
    ] as const) {
      service.time += HOUR;
      await write({ Subject: "Something else", [name]: value, From: "colleague@example.test" });
    }
    const [talk, ...others] = await talks();
    expect(others).toEqual([]);
    expect(talk).toMatchObject({ mails: 4, waits: true, with: "colleague@example.test" });
    // The answer goes to who wrote that one.
    await answer();
    expect(sent().map(({ address }) => address)).toEqual([KIM, "colleague@example.test"]);
  });

  it("are joined by sender and subject where nothing else says so, but not for a forged one", async () => {
    await write({ Subject: "A question" });
    await write({ Subject: "Re: AW: A question" });
    expect(await talks()).toMatchObject([{ mails: 2 }]);
    await write({ Subject: "Re: A question", From: "other@example.test" });
    await write({
      ...{ Subject: "Re: A question" },
      "Authentication-Results": "amazonses.com; spf=fail; dmarc=fail header.from=example.test;",
    });
    await write({ Subject: "" });
    await write({ Subject: "" });
    expect((await talks()).map(({ mails }) => mails).sort()).toEqual([1, 1, 1, 1, 2]);
  });

  it("say whether anything vouches for the sender", async () => {
    await write({ Subject: "a" });
    await write({ Subject: "b", "Authentication-Results": "amazonses.com; dmarc=none;" });
    await write({ Subject: "c", "Authentication-Results": "amazonses.com; dmarc=fail;" });
    const doubts = await Promise.all((await talks()).map(async ({ id }) => (await mailsOf(id))[0]));
    expect(Object.fromEntries(doubts.map((m) => [m!.text && m!.doubt, 1]))).toEqual({
      ...{ undefined: 1, unproven: 1, fails: 1 },
    });
  });

  it("put nothing of a stranger's into the head of an answer", async () => {
    await write({
      Subject: "=?utf-8?B?SGVsbG8NCkJjYzogdmljdGltQGV4YW1wbGUudGVzdA==?=",
      "Message-ID": "<a b@mail.test\r\n Bcc: victim@example.test>",
    });
    await answer();
    const { mail } = sent()[0]!;
    expect(mail.subject).toBe("Re: Hello Bcc: victim@example.test");
    const head = rawMail(mail.from!, KIM, mail).split("\r\n\r\n")[0]!;
    // Without the boundary: it is ours and random, and its hex digits can spell "bcc".
    expect(head.replace(/boundary="part-[0-9a-f]{32}"/, "")).not.toMatch(/victim|Bcc/i);
    expect(head.match(/^[\w-]+:/gm)).toEqual([
      ...["From:", "To:", "Subject:", "MIME-Version:", "Content-Type:"],
    ]);
  });

  it("are answered once for each id, and not by what is no answer", async () => {
    await write({ Subject: "A question" });
    const { asked } = await answer();
    const post = (more: object) =>
      service.asOperator("POST", "/operator/talks", { ...asked, id: newId(), ...more });
    // The page did not hear the answer and asks again.
    expect((await post({ id: asked.id })).status).toBe(204);
    expect(sent()).toHaveLength(1);
    for (const [more, status, error] of [
      [{ text: " \n\u202e " }, 400, "empty-answer"],
      [{ text: "x".repeat(10_001) }, 400, "long-answer"],
      [{ text: 7 }, 400, "bad-request"],
      [{ id: "../kept/x" }, 400, "bad-request"],
      [{ talk: newId() }, 404, "no-talk"],
      [{ mail: asked.id }, 404, "no-talk"],
      [{ text: `Write to ${OPERATOR.toUpperCase()}` }, 400, "own-mailbox"],
    ] as const) {
      expect(await post(more), error).toMatchObject({ status, body: { error } });
    }
    // As long as it may be, in letters of four bytes.
    expect((await post({ text: "\u{1f409}".repeat(5000) })).status).toBe(204);
    expect(sent()).toHaveLength(2);
  });

  it("leave no trace of an answer that was refused, and keep one that may be out", async () => {
    await write({ Subject: "A question" });
    await talks();
    service.mailDown = true;
    expect(await answer()).toMatchObject({ status: 502, body: { error: "answer-refused" } });
    service.mailDown = false;
    const [talk] = await talks();
    expect(talk).toMatchObject({ mails: 1, waits: true });
    expect([...service.received.files.keys()]).toHaveLength(1);
    service.mailSilent = true;
    expect(await answer()).toMatchObject({ status: 502, body: { error: "mail-unknown" } });
    expect((await mailsOf(talk!.id))[1]).toMatchObject({ unsure: true, text: "Up to ten." });
    expect(await waiting()).toBe(1);
  });

  it("send nothing that could not be kept, or not be quoted", async () => {
    await write({ Subject: "A question" });
    const { put, get } = service.received;
    service.received.put = () => Promise.reject(new Error("down"));
    expect(await answer()).toMatchObject({ status: 502, body: { error: "answer-refused" } });
    service.received.put = put;
    service.received.get = () => Promise.reject(new Error("down"));
    expect(await answer()).toMatchObject({ status: 503, body: { error: "text-missing" } });
    service.received.get = get;
    expect(sent()).toEqual([]);
    expect(await talks()).toMatchObject([{ mails: 1 }]);
  });

  it("still wait if they have written again before the answer was sent", async () => {
    await write({ Subject: "A question" });
    const [first] = await mailsOf((await talks())[0]!.id);
    await write({ Subject: "A question" }, "And when?");
    expect((await answer("Ten.", { mail: first!.id })).status).toBe(204);
    expect(sent()[0]!.mail.text).not.toContain("And when?");
    expect(await talks()).toMatchObject([{ mails: 3, waits: true }]);
  });

  it("can be marked as needing no answer, until something new arrives", async () => {
    await write({ Subject: "Thanks" });
    const [talk] = await talks();
    const settle = (id: unknown) => service.asOperator("PUT", "/operator/talks", { talk: id });
    expect((await settle(talk!.id)).status).toBe(204);
    expect((await settle("none")).status).toBe(404);
    expect(await waiting()).toBe(0);
    await write({ Subject: "Thanks" });
    expect(await waiting()).toBe(1);
  });

  it("are deleted at once, also where they were put with a booking", async () => {
    await service.open();
    const token = await service.signIn(LEAD);
    const made = await service.confirmed(token, { kind: "trial", start: at(DAY) });
    await write({ Subject: "Secret plan", From: LEAD });
    const ofBooking = async () =>
      (await service.asOperator("GET", `/operator/mails/${made.body.id}`)).body.mails;
    const [talk] = await talks();
    expect((await ofBooking())[0]).toMatchObject({ subject: "Secret plan", talk: talk!.id });
    await answer("Ten.");
    expect(service.received.files.size).toBe(3);
    expect((await service.asOperator("DELETE", `/operator/talks/${talk!.id}`)).status).toBe(204);
    expect(service.received.files.size).toBe(0);
    expect(service.database.dump()).not.toContain("Secret plan");
    expect(await ofBooking()).toHaveLength(2);
    expect((await service.asOperator("GET", `/operator/talks/${talk!.id}`)).status).toBe(404);
  });

  it("go with the account of who wrote them, and the others stay", async () => {
    const token = await service.signIn(LEAD);
    await write({ Subject: "Mine", From: LEAD });
    await write({ Subject: "Theirs" });
    expect((await service.ask("DELETE", "/account", undefined, token)).status).toBe(204);
    expect(await talks()).toMatchObject([{ subject: "Theirs" }]);
    expect(service.received.files.size).toBe(1);
  });

  it("go 90 days after the last mail, and not before", async () => {
    await write({ Subject: "A question" });
    const files = () => [...service.received.files.values()].map(({ at }) => at);
    service.time += 70 * DAY;
    await service.sweep();
    // The mail store deletes by itself 90 days after a text was written: this one is still needed.
    expect(files()).toEqual([service.time]);
    await write({ Subject: "A question" }, "Still there?");
    service.time += 89 * DAY;
    await service.sweep();
    expect((await mailsOf((await talks())[0]!.id)).map(({ text }) => text)).toEqual([
      ...["How many can play?", "Still there?"],
    ]);
    service.time += 2 * DAY;
    await service.sweep();
    service.operator = "";
    expect(await talks()).toEqual([]);
    expect(files()).toEqual([]);
  });

  it("are for operators only", async () => {
    await write({ Subject: "A question" });
    const [talk] = await talks();
    const token = await service.signIn(LEAD);
    for (const [method, path] of [
      ["GET", "/operator/talks"],
      ["POST", "/operator/talks"],
      ["PUT", "/operator/talks"],
      ["GET", `/operator/talks/${talk!.id}`],
      ["DELETE", `/operator/talks/${talk!.id}`],
    ] as const) {
      const body = method === "GET" ? undefined : {};
      expect((await service.ask(method, path, body, token)).status, path).toBe(403);
      expect((await service.ask(method, path, body)).status, path).toBe(401);
    }
  });

  it("are answered a hundred times a day at most", async () => {
    await write({ Subject: "A question" });
    const { asked } = await answer();
    await service.database.atomically((tx) =>
      tx.putCounter("answers from the public address", {
        ...{ times: Array.from({ length: 100 }, () => service.time), expires: service.time + DAY },
      }),
    );
    const again = { ...asked, id: newId() };
    expect(await service.asOperator("POST", "/operator/talks", again)).toMatchObject({
      status: 429,
    });
  });

  /** As SES reports it; `about`: lines of the mail that came back. */
  const report = (to: string, about: string[], action = "failed"): string =>
    [
      ...["--b", "Content-Type: text/plain", "", "An error occurred.", "--b"],
      ...["Content-Type: message/delivery-status", "", "Reporting-MTA: dns; a.smtp.test", ""],
      ...[`Final-Recipient: rfc822;${to}`, `Action: ${action}`, "Status: 5.1.1"],
      ...["Diagnostic-Code: smtp; 550 5.1.1", " user \u202eunknown", "", "--b"],
      ...["Content-Type: message/rfc822", "", ...about, "", "Up to ten.", "--b--"],
    ].join("\r\n");
  const bounce = (body: string, more: Record<string, string> = {}): Promise<void> =>
    write(
      {
        ...{ From: "MAILER-DAEMON@eu-central-1.amazonses.com", Subject: "Delivery Status" },
        "Content-Type": 'multipart/report; report-type=delivery-status; boundary="b"',
        "Authentication-Results": PASSED("amazonses.com"),
        ...more,
      },
      body,
    );

  it("that come back are marked with the server's words, wait again, and the operator is told", async () => {
    await write({ Subject: "A question" });
    service.messageId = "<ses-1@eu-central-1.amazonses.com>";
    await answer();
    await answer("And one more.");
    service.messageId = undefined;
    const [talk] = await talks();
    expect(talk!.waits).toBe(false);
    // About the later one: the address alone would say so too, so the first one is asked for.
    const first = (await mailsOf(talk!.id))[1]!;
    await service.database.atomically((tx) => {
      const [kept] = tx.talks();
      delete kept!.mails[2]!.ref;
      tx.putTalk(kept!);
    });
    await bounce(report("x@example.test", ["Message-ID: <ses-1@eu-central-1.amazonses.com>"]));
    expect(await talks()).toMatchObject([{ mails: 3, waits: true }]);
    const back = (await mailsOf(talk!.id)).find(({ id }) => id === first.id);
    expect(back).toMatchObject({
      returned: true,
      why: "550 5.1.1 user unknown",
      text: "Up to ten.",
    });
    const notices = () => service.mails.filter(({ mail }) => /came back/.test(mail.subject));
    expect(notices()).toMatchObject([{ address: OPERATOR }]);
    expect(notices()[0]!.mail.text).toContain(`Your answer to ${KIM} from the operator panel`);
    expect(notices()[0]!.mail.text).toContain(`#mails/${talk!.id}`);
    // The code, and nothing else of what the report says.
    expect(notices()[0]!.mail.text).toContain("Code of the mail server: 5.1.1\n");
    expect(notices()[0]!.mail.text).not.toMatch(/550|unknown|occurred/);
    expect(notices()[0]!.mail.attachments).toBeUndefined();
    // The same once more changes and says nothing.
    await bounce(report("x@example.test", ["Message-ID: <ses-1@eu-central-1.amazonses.com>"]));
    expect(notices()).toHaveLength(1);
    expect(copies()).toHaveLength(1);
    expect([...service.received.files.keys()].every((key) => key.startsWith(TALKS))).toBe(true);
  });

  it("that come back without a name are found by the address, and only lately", async () => {
    await write({ Subject: "A question" });
    await answer();
    // Marked as spam: it is looked at first of all.
    await bounce(report(KIM.toUpperCase(), ["Subject: Re: A question"]), {
      ...{ "X-SES-Spam-Verdict": "FAIL" },
    });
    expect(await talks()).toMatchObject([{ waits: true, returned: true }]);
    await answer("Once more.");
    expect(await talks()).toMatchObject([{ waits: false }]);
    expect((await talks())[0]!.returned).toBeUndefined();
    service.time += 8 * DAY;
    await bounce(report(KIM, []));
    expect(await waiting()).toBe(0);
  });

  it("are not marked by a report that they are late, or about a mail of somebody else's", async () => {
    await write({ Subject: "A question" });
    await answer();
    await bounce(report(KIM, [], "delayed"));
    await bounce(report("nobody@example.test", ["Message-ID: <other@mail.test>"]));
    expect(await talks()).toMatchObject([{ mails: 2, waits: false }]);
    expect(copies()).toHaveLength(1);
  });

  const cameBack = () => service.mails.filter(({ mail }) => /came back/.test(mail.subject));
  const inbox = () => [...service.received.files.keys()].filter((key) => !key.startsWith(TALKS));

  it("are told of later where the notice cannot be sent at once", async () => {
    await write({ Subject: "A question" });
    await answer();
    service.mailDown = true;
    await bounce(report(KIM, []));
    service.mailDown = false;
    expect(await talks()).toMatchObject([{ waits: true, returned: true }]);
    expect(cameBack()).toEqual([]);
    expect(inbox()).toHaveLength(1);
    service.time += HOUR;
    await service.sweep();
    expect(cameBack()).toHaveLength(1);
    expect(inbox()).toEqual([]);
  });

  it("are not marked by a report that anybody else wrote, and nobody is told", async () => {
    await write({ Subject: "A question" });
    service.messageId = "<ses-1@eu-central-1.amazonses.com>";
    await answer();
    service.messageId = undefined;
    const theirs = report(KIM, ["Message-ID: <ses-1@eu-central-1.amazonses.com>"]);
    const daemon = "MAILER-DAEMON@eu-central-1.amazonses.com";
    for (const headers of [
      // Another sender, with checks that pass for it.
      { From: KIM, "Authentication-Results": PASSED() },
      { From: "x@notamazonses.com", "Authentication-Results": PASSED("notamazonses.com") },
      { From: "x@amazonses.com.example.test", "Authentication-Results": PASSED() },
      // The right one, forged: the checks say no, pass for somebody else, or say nothing.
      {
        "Authentication-Results": "amazonses.com; spf=pass; dmarc=fail header.from=amazonses.com;",
      },
      { "Authentication-Results": PASSED() },
      { "Authentication-Results": "amazonses.com; dkim=pass header.i=@example.test; dmarc=none;" },
      { "Authentication-Results": "" },
      // Two senders, of which the check may mean the other.
      { from: KIM, "Authentication-Results": "amazonses.com; dkim=pass header.i=@amazonses.com;" },
    ] as Record<string, string>[]) {
      await bounce(theirs, headers);
      expect(await talks(), JSON.stringify(headers)).toMatchObject([{ mails: 2, waits: false }]);
    }
    expect(cameBack()).toEqual([]);
    expect(copies()).toHaveLength(1);
    expect(inbox()).toEqual([]);
    expect(service.logged()).toContain("a delivery report that is not from the mail service");
    // By DKIM alone, for the domain above it, it is the mail service's.
    await bounce(theirs, {
      ...{ From: `Mail Delivery <${daemon}>` },
      "Authentication-Results": "amazonses.com; dkim=pass header.i=@amazonses.com; dmarc=none;",
    });
    expect(cameBack()).toHaveLength(1);
  });

  it("are found by the address only where a Message-ID is missing", async () => {
    await write({ Subject: "A question" });
    service.messageId = "<ses-1@eu-central-1.amazonses.com>";
    await answer();
    service.messageId = undefined;
    const other = report(KIM, ["Message-ID: <ses-2@eu-central-1.amazonses.com>"]);
    // Both have one, and they differ: it is about another mail.
    await bounce(other);
    expect(await waiting()).toBe(0);
    expect(service.logged()).toContain("a delivery report with nothing to do");
    await bounce(report(KIM, []));
    expect(await waiting()).toBe(1);
    // Of this answer none is known.
    await answer("Once more.");
    await bounce(other);
    expect(await waiting()).toBe(1);
    expect(cameBack()).toHaveLength(2);
  });

  it("leave out text and subject of a sender for whom nothing speaks", async () => {
    await write({ Subject: "Buy this", "Authentication-Results": "" }, "Their advertisement.");
    expect((await answer("Who are you?")).status).toBe(204);
    expect(sent()).toMatchObject([
      { address: KIM, mail: { subject: "Re: Your mail to Wickwardens", text: "Who are you?\n" } },
    ]);
  });

  it("to a sender whom the checks speak against need a second word, and quote nothing", async () => {
    await write(
      { Subject: "Buy this", "Authentication-Results": "amazonses.com; dmarc=fail;" },
      "Their advertisement.",
    );
    expect(await answer()).toMatchObject({ status: 409, body: { error: "doubtful-sender" } });
    expect(sent()).toEqual([]);
    expect(await talks()).toMatchObject([{ mails: 1, waits: true }]);
    expect((await answer("Who are you?", { sure: true })).status).toBe(204);
    expect(sent()).toMatchObject([
      { address: KIM, mail: { subject: "Re: Your mail to Wickwardens", text: "Who are you?\n" } },
    ]);
    expect((await mailsOf((await talks())[0]!.id))[1]!.quoted).toBeUndefined();
  });

  it("do not wait because a program answers, but do for what it sends by itself", async () => {
    await service.open();
    const token = await service.signIn(LEAD);
    await service.confirmed(token, { kind: "trial", start: at(DAY) });
    await write({ Subject: "A question", From: LEAD });
    const question = (await mailsOf((await talks())[0]!.id))[0]!;
    const away = { Subject: "Re: A question", From: LEAD };
    await write({ ...away, "Auto-Submitted": "auto-replied" }, "I am away.");
    // It waited before, for the question, and answering that one ends it.
    expect(await waiting()).toBe(1);
    await answer("Ten.", { mail: question.id });
    expect(await waiting()).toBe(0);
    for (const headers of [
      { "Auto-Submitted": "auto-replied" },
      { Precedence: "auto_reply" },
      { "X-Autoreply": "yes" },
    ] as Record<string, string>[]) {
      await write({ ...away, ...headers }, "I am away.");
      expect(await waiting(), JSON.stringify(headers)).toBe(0);
    }
    const all = await mailsOf((await talks())[0]!.id);
    expect(all.filter(({ auto }) => auto)).toHaveLength(4);
    await write({ ...away, "Auto-Submitted": "auto-generated" }, "Your ticket is closed.");
    expect(await waiting()).toBe(1);
    await write({ Subject: "Your account", "Auto-Submitted": "auto-generated" });
    expect(await waiting()).toBe(2);
  });

  it("without a usable sender, or from one of ours, cannot be answered", async () => {
    await service.open();
    const token = await service.signIn(LEAD);
    await service.confirmed(token, { kind: "trial", start: at(DAY) });
    const replyTo = service.mails.at(-1)!.mail.replyTo!;
    // Kept all the same, as it names the address of a booking.
    await write({ From: "nobody", Cc: replyTo, Subject: "Hm" });
    expect(await answer()).toMatchObject({ status: 409, body: { error: "no-sender" } });
    await write({ From: `x@${INFO.split("@")[1]}`, Cc: replyTo, Subject: "Hm 2" });
    service.time += HOUR;
    expect((await answer()).status).toBe(409);
    expect(sent()).toEqual([]);
  });

  it("do not come back into the conversation once it is deleted while the copy waits", async () => {
    service.operator = await service.signIn(OPERATOR);
    service.mailDown = true;
    await write({ Subject: "A question" });
    const [talk] = await talks();
    await service.asOperator("DELETE", `/operator/talks/${talk!.id}`);
    service.mailDown = false;
    service.time += HOUR;
    await service.sweep();
    // The copy still goes out, without the way to what is gone.
    expect(copies()).toHaveLength(1);
    expect(copies()[0]!.mail.text).not.toContain("#mails/");
    expect(await talks()).toEqual([]);
    expect([...service.received.files.keys()]).toEqual([]);
  });
});

describe("before the owner has run the script", () => {
  const quiet = testService({ receiving: true });
  const { write, state, talks, answer, copies } = calls(quiet);

  it("mails are shown, and answering says that it is off", async () => {
    await write({ Subject: "A question" });
    expect(await state()).toMatchObject({ address: INFO, receiving: true, answering: false });
    expect(await talks()).toHaveLength(1);
    expect(await answer()).toMatchObject({ status: 409, body: { error: "answering-off" } });
    expect(copies()[0]!.mail.text).toMatch(/^A mail to Wickwardens. Your answer goes to /);
  });

  const deaf = testService({ answering: true });
  it("nothing is there without a mail store, and nothing fails", async () => {
    const found = await deaf.asOperator("GET", "/operator/talks");
    expect(found).toMatchObject({
      ...{ status: 200, body: { receiving: false, answering: false, talks: [] } },
    });
  });
});

describe("room for conversations", () => {
  const talk = (n: number, mails = 1, ours = false): Talk => ({
    ...{ id: `talk ${n}`, subject: Math.random().toString(36).repeat(4) },
    mails: Array.from({ length: mails }, (_, i) => ({
      ...{ id: `${n}.${i}`, at: START + n * 1000 + i, with: `${Math.random()}@example.test` },
      ...{ ref: Math.random().toString(16).slice(2) },
      ...(ours && i > 0 ? { ours: true as const } : {}),
    })),
  });

  it("is bounded: what we answered stays longest, and the newest of each", () => {
    const data = emptyData();
    const tx = over(data, new Map());
    tx.putTalk(talk(0, 2, true));
    for (let n = 1; n < 500; n++) tx.putTalk(talk(n));
    expect(tx.talks()).toHaveLength(300);
    expect(tx.talks().some(({ id }) => id === "talk 0")).toBe(true);
    expect(tx.talks().some(({ id }) => id === "talk 1")).toBe(false);
    tx.putTalk(talk(600, 60));
    expect(
      tx
        .talks()
        .find(({ id }) => id === "talk 600")!
        .mails.map(({ id }) => id),
    ).toEqual(Array.from({ length: 40 }, (_, i) => `600.${i + 20}`));
    for (let n = 700; n < 760; n++) tx.putTalk(talk(n, 40));
    const all = tx.talks().reduce((sum, { mails }) => sum + mails.length, 0);
    expect(all).toBeLessThanOrEqual(900);
    expect(gzipSync(encodeData(data)).length).toBeLessThan(60_000);
  });

  it("goes to the doubtful last, and it is said that some went", async () => {
    const data = emptyData();
    const tx = over(data, new Map());
    const of = (n: number, more: Partial<TalkMail>): Talk => {
      const one = talk(n);
      return { ...one, mails: one.mails.map((mail) => ({ ...mail, ...more })) };
    };
    for (let n = 0; n < 100; n++) tx.putTalk(of(n, {}));
    for (let n = 100; n < 200; n++) tx.putTalk(of(n, { doubt: "unproven" }));
    for (let n = 200; n < 300; n++) tx.putTalk(of(n, { doubt: "fails" }));
    expect(tx.talksDropped()).toBeUndefined();
    const left = (from: number): number =>
      tx.talks().filter(({ id }) => Math.floor(Number(id.slice(5)) / 100) * 100 === from).length;
    for (let n = 300; n < 350; n++) tx.putTalk(of(n, {}));
    expect([left(0), left(100), left(200)]).toEqual([100, 100, 50]);
    for (let n = 350; n < 420; n++) tx.putTalk(of(n, {}));
    expect([left(0), left(100), left(200)]).toEqual([100, 80, 0]);
    expect(tx.talksDropped()).toEqual({ n: 120, at: START + 419_000 });
    shedTalks(data);
    expect(tx.talksDropped()!.n).toBe(270);
    tx.prune(START + 91 * DAY);
    expect(tx.talksDropped()).toBeUndefined();
  });

  const service = testService({ receiving: true });
  it("that ran out is said in the panel", async () => {
    const list = () => service.asOperator("GET", "/operator/talks");
    expect((await list()).body.dropped).toBeUndefined();
    await service.database.atomically((tx) => {
      for (let n = 0; n < 302; n++) tx.putTalk(talk(n));
    });
    expect((await list()).body.dropped).toEqual({ n: 2, at: at(301_000) });
  });

  it("is given up half by half until there is none", () => {
    const data = emptyData();
    const tx = over(data, new Map());
    for (let n = 0; n < 5; n++) tx.putTalk(talk(n));
    const left = [];
    while (shedTalks(data)) left.push(tx.talks().length);
    expect(left).toEqual([2, 1, 0]);
  });
});

describe("the words around an answer", () => {
  it("name who wrote when, and quote so much and no more", () => {
    expect(quoteOf(KIM, START, "a\n\nb")).toBe(`${KIM}, 2027-01-04 00:00 UTC:\n> a\n>\n> b`);
    const long = quoteOf(KIM, START, "x".repeat(6000));
    expect(long.length).toBeLessThan(5100);
    expect(long.endsWith("\n> [...]")).toBe(true);
  });

  it("do not pile up before the subject", () => {
    for (const subject of ["Plan", "Re: Plan", "RE: Aw: WG:Plan", "Fwd: re[2]: Plan "]) {
      expect(bareSubject(subject)).toBe("Plan");
    }
    expect(bareSubject("Regarding: Plan")).toBe("Regarding: Plan");
  });
});

it("texts have folders of their own, which the older release does not clear", () => {
  expect(TALKS).not.toBe(KEPT);
});
