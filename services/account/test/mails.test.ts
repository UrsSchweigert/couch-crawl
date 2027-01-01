/** The mails with team leads: sent ones are kept, received ones are found and handed on. */
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { encodeData, emptyData, over } from "../src/database";
import { DynamoDatabase, type Stored, type Table } from "../src/dynamo";
import { GUIDES } from "../src/guides";
import { DEFAULT_SETTINGS } from "../src/invoices";
import { HELD, INBOX, KEPT, PUBLIC_INBOX, type MailView } from "../src/mails";
import { BILLING, DAY, HOUR, OPERATOR, REPLY_DOMAIN, at, testService } from "./helpers";

const EMAIL = "lead@example.test";
const OTHER = "other@example.test";
const SITE = "game.example.test";
const INFO = `info@${SITE}`;
const GUIDES_SENT = [GUIDES.lead, GUIDES.player];

function calls(service: ReturnType<typeof testService>) {
  const mailsOf = async (id: string): Promise<MailView[]> =>
    (await service.asOperator("GET", `/operator/mails/${id}`)).body.mails as MailView[];
  const row = async (id: string) => {
    const { bookings, receiving } = (await service.asOperator("GET", "/operator/bookings")).body;
    const found = (bookings as { id: string; mails: object }[]).find((b) => b.id === id);
    return { mails: found?.mails, receiving: receiving as boolean };
  };
  return { mailsOf, row };
}

describe("mails sent to a team lead", () => {
  const service = testService();
  const { mailsOf, row } = calls(service);

  it("are kept with their booking, and what goes to others or is secret is not", async () => {
    await service.open();
    const token = await service.signIn(EMAIL);
    const { id } = (await service.confirmed(token, { kind: "trial", start: at(DAY) })).body;
    const mails = await mailsOf(id);
    expect(mails.map(({ subject }) => subject)).toEqual([
      "Your Wickwardens session is confirmed",
      "We have your Wickwardens request",
    ]);
    expect(mails[0]).toMatchObject({ received: false, files: GUIDES_SENT, at: expect.any(String) });
    expect(mails[0]!.text).toContain("?code=");
    expect(JSON.stringify(mails)).not.toMatch(/sign-in code|Your code/);
    expect(await row(id)).toEqual({ mails: { sent: 2, received: 0 }, receiving: false });
    // The operator's own words for replies stay what they were.
    expect(service.mails.at(-1)!.mail.replyTo).toBeUndefined();
  });

  it("say when they did not go out, or when nobody knows", async () => {
    await service.open();
    const token = await service.signIn(EMAIL);
    service.mailDown = true;
    const { id } = (
      await service.ask("POST", "/bookings", { kind: "trial", start: at(DAY) }, token)
    ).body;
    service.mailDown = false;
    service.mailSilent = true;
    await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect((await mailsOf(id)).map(({ outcome }) => outcome)).toEqual(["unknown", "failed"]);
  });

  it("name the file of an invoice without keeping it a second time", async () => {
    await service.open();
    await service.asOperator("PUT", "/operator/settings", {
      ...{ name: "Test", ...BILLING, email: OPERATOR, replyTo: OPERATOR, taxNumber: "1" },
      ...{ iban: "DE02120300000000202051", paymentDays: 14, smallBusiness: true },
    });
    const token = await service.signIn(EMAIL);
    const { id } = (
      await service.confirmed(token, { kind: "play", size: "small", start: at(2 * DAY) })
    ).body;
    const sent = await service.asOperator("POST", "/operator/invoices", { booking: id });
    expect(sent.status).toBe(200);
    expect((await mailsOf(id))[0]).toMatchObject({ files: [`${sent.body.number}.pdf`] });
    expect(service.mails.at(-1)!.mail.replyTo).toBe(OPERATOR);
    // The invoice stays with a deleted account; its mail does not come back with "Send again".
    await service.ask("DELETE", "/account", undefined, token);
    const again = await service.asOperator("POST", "/operator/resend", {
      invoice: sent.body.number,
    });
    expect(again.status).toBe(200);
    const { mails } = JSON.parse(service.database.dump()) as { mails: unknown[] };
    expect(mails).toEqual([]);
  });

  it("are for operators only, and for bookings that exist", async () => {
    await service.open();
    const token = await service.signIn(EMAIL);
    const { id } = (await service.confirmed(token, { kind: "trial", start: at(DAY) })).body;
    const path = `/operator/mails/${id}`;
    expect((await service.ask("GET", path, undefined, token)).status).toBe(403);
    expect((await service.ask("GET", path)).status).toBe(401);
    expect((await service.asOperator("GET", "/operator/mails/none")).status).toBe(404);
  });

  it("go after 90 days, also while the booking is still there", async () => {
    await service.open();
    const token = await service.signIn(EMAIL);
    const { id } = (await service.confirmed(token, { kind: "trial", start: at(80 * DAY) })).body;
    service.time += 89 * DAY;
    await service.sweep();
    expect(JSON.parse(service.database.dump()).mails).toHaveLength(2);
    service.time += 2 * DAY;
    await service.sweep();
    expect(JSON.parse(service.database.dump()).mails).toEqual([]);
    service.operator = "";
    expect(await mailsOf(id)).toEqual([]);
  });
});

describe("room for kept mails", () => {
  const text = "A sentence of the size of a mail to a team lead, with its link. ".repeat(11);
  const booking = (n: number) => ({
    ...{ id: `booking ${n}`, email: EMAIL, kind: "trial" as const, start: n, code: `${n}` },
    ...{ state: "requested" as const, held: [] },
  });
  const random = () => Math.random().toString(36).slice(2, 12);

  it("is bounded, for one booking and in all, and the newest stay", () => {
    const data = emptyData();
    const tx = over(data, new Map());
    for (let n = 0; n < 60; n++) {
      tx.putBooking(booking(n));
      for (let i = 0; i < 45; i++) {
        tx.putMail({ id: random(), booking: `booking ${n}`, at: n * 100 + i, subject: "S", text });
      }
    }
    const kept = tx.mails();
    expect(kept.length).toBeLessThanOrEqual(600);
    expect(kept.filter((mail) => mail.booking === "booking 59")).toHaveLength(40);
    expect(kept.some((mail) => mail.booking === "booking 0")).toBe(false);
    expect(gzipSync(encodeData(data)).length).toBeLessThan(100_000);
  });

  it("is given up before a booking is refused", async () => {
    let state: Stored | undefined;
    const table: Pick<Table, "get" | "write"> = {
      get: async () => state,
      write: async (next) => {
        state = next;
        return true;
      },
    };
    const database = new DynamoDatabase(table);
    const noise = () => Array.from({ length: 500 }, random).join("");
    await database.atomically((tx) => {
      tx.putBooking(booking(1));
      for (let n = 2; n < 60; n++) {
        tx.putBooking({ ...booking(n), code: noise() });
        tx.putMail({ id: random(), booking: "booking 1", at: n, subject: "S", text: noise() });
      }
    });
    expect(state!.data.length).toBeLessThan(300_000);
    const left = await database.atomically((tx) => [tx.bookings().length, tx.mails().length]);
    expect(left[0]).toBe(59);
    expect(left[1]).toBeLessThan(40);
  });
});

describe("mails received from a team lead", () => {
  const service = testService({ receiving: true });
  const { mailsOf, row } = calls(service);

  const written = (headers: Record<string, string>, text = "We are eight, not six."): string =>
    [...Object.entries(headers).map(([name, value]) => `${name}: ${value}`), "", text].join("\r\n");

  async function booked(email = EMAIL): Promise<{ id: string; token: string; replyTo: string }> {
    const token = await service.signIn(email);
    const { id } = (await service.confirmed(token, { kind: "trial", start: at(DAY) })).body;
    const mine = service.mails.filter(({ address }) => address === email);
    return { id, token, replyTo: mine.at(-1)!.mail.replyTo! };
  }
  const forwarded = () => service.mails.filter(({ mail }) => mail.subject.startsWith("Fwd: "));

  it("are found by the address that was answered, kept and handed on", async () => {
    await service.open();
    const { id, replyTo } = await booked();
    expect(replyTo).toMatch(new RegExp(`^Wickwardens <r-[0-9a-f]{20}@${REPLY_DOMAIN}>$`));
    // Another address than the account's: a colleague answers.
    const raw = written({ From: `Kim <${OTHER}>`, To: replyTo, Subject: "Re: Your session" });
    await service.arrives(raw);
    expect((await mailsOf(id))[0]).toEqual({
      ...{ id: expect.any(String) as string, received: true, at: expect.any(String) as string },
      ...{ subject: "Re: Your session", text: "We are eight, not six.", files: [] },
      ...{ from: OTHER, forwarded: true },
    });
    expect(await row(id)).toEqual({ mails: { sent: 2, received: 1 }, receiving: true });
    const [copy] = forwarded();
    expect(copy!.address).toBe(OPERATOR);
    expect(copy!.mail.replyTo).toBe(OTHER);
    expect(copy!.mail.text).toContain(EMAIL);
    expect(copy!.mail.text).toContain("We are eight, not six.");
    expect(copy!.mail.attachments).toEqual([
      { name: "original.eml", type: "application/octet-stream", data: Buffer.from(raw) },
    ]);
    // The original, with whatever is attached to it, is not kept.
    expect([...service.received.files.keys()]).toEqual([expect.stringContaining(KEPT)]);
    await service.sweep();
    expect(forwarded()).toHaveLength(1);
  });

  it("go to the address for replies that the operator has entered", async () => {
    await service.open();
    await service.asOperator("PUT", "/operator/settings", {
      ...{ replyTo: "inbox@example.test", country: "DE", paymentDays: 14, smallBusiness: true },
    });
    const { replyTo } = await booked();
    expect(replyTo).toContain(REPLY_DOMAIN);
    await service.arrives(written({ From: EMAIL, To: replyTo, Subject: "Hi" }));
    expect(forwarded().map(({ address }) => address)).toEqual(["inbox@example.test"]);
  });

  it("never go back to the address they came in by, and are not lost for it", async () => {
    await service.open();
    const entered = { country: "DE", paymentDays: 14, smallBusiness: true } as const;
    const mine = `me@${REPLY_DOMAIN}`;
    const { status } = await service.asOperator("PUT", "/operator/settings", {
      ...{ ...entered, replyTo: mine },
    });
    expect(status).toBe(400);
    // Nor to any other of the website's own, which only this service receives.
    const info = await service.asOperator("PUT", "/operator/settings", {
      ...{ ...entered, replyTo: INFO },
    });
    expect(info).toMatchObject({ status: 400, body: { error: "own-address" } });
    // One that was entered before answers arrived here.
    await service.database.atomically((tx) =>
      tx.putSettings({ ...DEFAULT_SETTINGS, ...entered, replyTo: mine }),
    );
    const { id, replyTo } = await booked();
    await service.arrives(written({ From: EMAIL, To: replyTo, Subject: "Hi" }));
    expect(forwarded().map(({ address }) => address)).toEqual([OPERATOR]);
    expect(await mailsOf(id)).toHaveLength(3);
  });

  it("from a flood of one kind are held back, and those of a customer still arrive", async () => {
    await service.open();
    const { replyTo } = await booked();
    for (let i = 0; i < 50; i++) {
      await service.arrives(written({ From: OTHER, To: INFO }), `flood-${i}`, PUBLIC_INBOX);
    }
    const held = [...service.received.files.keys()].filter((key) => key.startsWith(HELD));
    expect(held).toHaveLength(10);
    const told = service.mails.filter(({ mail }) => mail.subject.includes("held back"));
    expect(told.map(({ address }) => address)).toEqual([OPERATOR]);
    await service.arrives(written({ From: EMAIL, To: replyTo, Subject: "Cancel" }), "real");
    expect(forwarded().at(-1)!.mail.subject).toBe("Fwd: Cancel");
  });

  it("say in the copy when the booking is only guessed, and doubt an unchecked sender", async () => {
    await service.open(2);
    const { id } = await booked();
    await service.arrives(
      written({
        "Authentication-Results": "amazonses.com; spf=fail; dkim=none; dmarc=none",
        ...{ From: EMAIL, To: `hello@${REPLY_DOMAIN}`, Subject: "Please cancel" },
      }),
    );
    expect((await mailsOf(id))[0]).toMatchObject({ guessed: true, doubtful: true });
    expect(forwarded()[0]!.mail.text).toContain("not certain");
    expect(forwarded()[0]!.mail.text).toContain("no check confirms this sender");
  });

  it("are guessed by the sender's address, and doubted where the checks fail", async () => {
    await service.open(2);
    const { id } = await booked();
    await service.arrives(
      written({
        "Authentication-Results": "amazonses.com; spf=fail; dmarc=fail header.from=example.test;",
        ...{ From: EMAIL.toUpperCase(), To: `hello@${REPLY_DOMAIN}`, Subject: "New question" },
      }),
    );
    expect((await mailsOf(id))[0]).toMatchObject({ guessed: true, doubtful: true, from: EMAIL });
    expect(forwarded()[0]!.mail.text).toContain("the checks speak against this sender");
  });

  it("come first, however many wait at the public address", async () => {
    await service.open();
    const { replyTo } = await booked();
    for (let i = 0; i < 1500; i++) {
      const raw = Buffer.from(written({ From: OTHER, To: INFO, Subject: `${i}` }));
      await service.received.put(`${PUBLIC_INBOX}${i}`, raw);
    }
    service.time += HOUR;
    await service.arrives(written({ From: EMAIL, To: replyTo, Subject: "Cancel" }), "zz");
    expect(forwarded()[0]!.mail.subject).toBe("Fwd: Cancel");
    // The public ones get what is left of the same look.
    expect(forwarded()).toHaveLength(20);
    const waiting = [...service.received.files.keys()].filter((k) => k.startsWith(PUBLIC_INBOX));
    expect(waiting).toHaveLength(1500 - 19);
  });

  it("of strangers are handed on and not kept; spam and unusable senders are set aside", async () => {
    await service.open();
    await service.arrives(written({ From: OTHER, To: `x@${REPLY_DOMAIN}`, Subject: "Offer" }));
    expect(forwarded()[0]!.mail.text).toContain("none was found for this sender");
    const spam = { "X-SES-Spam-Verdict": "FAIL", From: OTHER, To: `x@${REPLY_DOMAIN}` };
    await service.arrives(written(spam), "one", PUBLIC_INBOX);
    await service.arrives(written({ From: "<>", To: `x@${REPLY_DOMAIN}` }), "two");
    await service.arrives("", "empty");
    await service.arrives("a note", "AMAZON_SES_SETUP_NOTIFICATION");
    expect(forwarded()).toHaveLength(1);
    // As they came, for a look by hand; nobody is told.
    expect([...service.received.files.keys()]).toEqual([`${HELD}spam/one`, `${HELD}sender/two`]);
    expect(service.received.files.get(`${HELD}spam/one`)!.data.toString()).toBe(written(spam));
    expect(service.mails.some(({ mail }) => mail.subject.includes("held back"))).toBe(false);
    expect(service.database.dump()).not.toContain(OTHER);
  });

  it("say in the copy whether anything vouches for a stranger's own domain", async () => {
    await service.open();
    const said = async (results: string, from = "x@victim.test"): Promise<string> => {
      const headers = { "Authentication-Results": `amazonses.com; ${results}` };
      await service.arrives(written({ ...headers, From: from, To: INFO }));
      return /^From: \S+ ?(.*)$/m.exec(forwarded().at(-1)!.mail.text)![1]!;
    };
    const spf = (address: string) =>
      `spf=pass (spfCheck: domain of x designates 192.0.2.1 as permitted sender) client-ip=192.0.2.1; envelope-from=${address}; helo=mail.test;`;
    const UNPROVEN = "(no check confirms this sender)";
    for (const [results, words] of [
      [`${spf("x@victim.test")} dmarc=none header.from=victim.test;`, ""],
      [`${spf("b@bounce.victim.test")} dmarc=none header.from=victim.test;`, ""],
      ["spf=none; dkim=pass header.i=@victim.test; dmarc=none header.from=victim.test;", ""],
      ["spf=none; dkim=none; dmarc=pass header.from=victim.test;", ""],
      // A pass for somebody else.
      [`${spf("x@evil.test")} dkim=pass header.i=@evil.test; dmarc=none;`, UNPROVEN],
      [`${spf("x@notvictim.test")} dmarc=none;`, UNPROVEN],
      ["dmarc=pass header.from=evil.test;", UNPROVEN],
      // What the sender chose reads like a result.
      [`${spf('"a; dmarc=pass header.from=victim.test; b"@evil.test')} dmarc=none;`, UNPROVEN],
      [`${spf('"a; dkim=pass header.i=@victim.test; b"@evil.test')} dmarc=none;`, UNPROVEN],
      ["spf=fail (dmarc=pass header.from=victim.test); dmarc=none;", UNPROVEN],
      ["spf=none; dmarc=pass header.from=victim.test; dmarc=none;", UNPROVEN],
      ['spf=none; helo="; dmarc=pass header.from=victim.test;', UNPROVEN],
      [`${spf("x@victim.test")} dmarc=fail;`, "(the checks speak against this sender)"],
    ] as const) {
      expect(await said(results), results).toBe(words);
    }
  });

  it("to the public address reach the operator, who sees who wrote and can answer", async () => {
    await service.open();
    await service.asOperator("PUT", "/operator/settings", {
      ...{ replyTo: "inbox@example.test", country: "DE", paymentDays: 14, smallBusiness: true },
    });
    expect(service.mails.every(({ mail }) => !mail.headers)).toBe(true);
    const PASSED = "amazonses.com; spf=pass; dkim=pass; dmarc=pass header.from=example.test;";
    const raw = written({ "Authentication-Results": PASSED, From: `Kim <${OTHER}>`, To: INFO });
    await service.arrives(raw, "one", PUBLIC_INBOX);
    const [copy, ...more] = forwarded();
    expect(more).toEqual([]);
    expect(copy).toMatchObject({ address: "inbox@example.test", mail: { replyTo: OTHER } });
    expect(copy!.mail.text).toContain(`From: ${OTHER}\n`);
    // Else whoever wrote would get the operator's out-of-office notice.
    expect(copy!.mail.headers).toEqual({
      ...{ "Auto-Submitted": "auto-forwarded", "X-Auto-Response-Suppress": "All" },
    });
    expect(copy!.mail.attachments![0]!.data.toString()).toBe(raw);
    // Without the right to write as the address, the copy says what it always said.
    expect(copy!.mail.text).toMatch(
      new RegExp(`^A mail to Wickwardens. Your answer goes to ${OTHER}`),
    );
    // Its text alone is kept, for the panel (`talks.test.ts`).
    expect([...service.received.files.keys()]).toEqual([expect.stringMatching(/^talks\//)]);
  });

  it("do not go round in circles: our own and automatic answers are dropped", async () => {
    await service.open();
    for (const headers of [
      { From: `Wickwardens <invite@${SITE}>`, Subject: "Fwd: Offer" },
      { From: `x@${REPLY_DOMAIN}` },
      { From: `x@mail.${SITE}` },
      { From: OTHER, "Auto-Submitted": "auto-replied (vacation)" },
      { From: OTHER, "Content-Type": "multipart/report; report-type=delivery-status; boundary=b" },
    ] as Record<string, string>[]) {
      await service.arrives(written({ To: INFO, ...headers }));
    }
    expect(forwarded()).toEqual([]);
    expect(service.received.files.size).toBe(0);
    expect(service.logged()).toContain("dropped: from our own address");
    expect(service.logged()).toContain("dropped: an automatic answer");
    // What a program sends by itself is for the operator, as is a name that only looks like ours.
    await service.arrives(written({ From: OTHER, To: INFO, "Auto-Submitted": "auto-generated" }));
    await service.arrives(written({ From: `x@not${SITE}`, To: INFO }));
    expect(forwarded()).toHaveLength(2);
  });

  it("with a virus are handed on without the original", async () => {
    await service.open();
    const { replyTo } = await booked();
    // What the sender writes about the check comes after what the mail service has written.
    const raw = written({ "X-SES-Virus-Verdict": "FAIL", "x-ses-virus-verdict": "PASS" }, "");
    await service.arrives(raw.trimEnd() + "\r\n" + written({ From: EMAIL, To: replyTo }));
    expect(forwarded()[0]!.mail.attachments).toBeUndefined();
    expect(forwarded()[0]!.mail.text).toContain("found a virus");
  });

  it("wait while mails cannot be sent, and go without the original the second time", async () => {
    await service.open();
    const { id, replyTo } = await booked();
    service.mailDown = true;
    await service.arrives(written({ From: EMAIL, To: replyTo, Subject: "Hi" }), "one");
    expect((await mailsOf(id))[0]).toMatchObject({ subject: "Hi", text: expect.any(String) });
    expect((await mailsOf(id))[0]!.forwarded).toBeUndefined();
    service.mailDown = false;
    await service.sweep();
    expect(forwarded()).toEqual([]);
    service.time += HOUR / 2;
    await service.sweep();
    expect(forwarded()).toHaveLength(1);
    expect(forwarded()[0]!.mail.attachments).toBeUndefined();
    expect(await mailsOf(id)).toHaveLength(3);
    expect((await mailsOf(id))[0]).toMatchObject({ forwarded: true });
    expect(service.received.files.has(`${INBOX}one`)).toBe(false);
  });

  it("are given up after five tries, not sent on for ever", async () => {
    await service.open();
    const { replyTo } = await booked();
    // Taken, but without an answer: the operator may have it already.
    service.mailSilent = true;
    await service.arrives(written({ From: EMAIL, To: replyTo, Subject: "Hi" }));
    for (let i = 0; i < 40; i++) {
      service.time += HOUR;
      await service.sweep();
    }
    expect(forwarded()).toHaveLength(5);
  });

  it("are limited in number, so that nobody can fill the operator's inbox", async () => {
    await service.open();
    const { id, replyTo } = await booked();
    for (let i = 0; i < 45; i++) {
      await service.arrives(written({ From: OTHER, To: INFO }), `public-${i}`, PUBLIC_INBOX);
    }
    expect(forwarded()).toHaveLength(40);
    // Strangers at the address for answers have a count of their own.
    for (let i = 0; i < 25; i++) {
      await service.arrives(written({ From: OTHER, To: `x@${REPLY_DOMAIN}` }));
    }
    expect(forwarded()).toHaveLength(60);
    for (let i = 0; i < 35; i++) await service.arrives(written({ From: EMAIL, To: replyTo }));
    expect(forwarded()).toHaveLength(90);
    expect((await mailsOf(id)).filter(({ received }) => received)).toHaveLength(30);
    expect([...service.received.files.keys()].filter((key) => key.startsWith(INBOX))).toEqual([]);
  });

  it("are deleted with the account, texts included", async () => {
    await service.open();
    const { token, replyTo } = await booked();
    await service.arrives(written({ From: OTHER, To: replyTo, Subject: "Secret plan" }));
    expect(service.received.files.size).toBe(1);
    expect((await service.ask("DELETE", "/account", undefined, token)).status).toBe(204);
    expect(service.received.files.size).toBe(0);
    expect(service.database.dump()).not.toMatch(/Secret plan|other@/);
    // An answer that comes later is a stranger's.
    await service.arrives(written({ From: OTHER, To: replyTo, Subject: "Later" }));
    expect(service.received.files.size).toBe(0);
  });

  it("leave no text behind when that could not be deleted at once", async () => {
    await service.open();
    const { token, replyTo } = await booked();
    await service.arrives(written({ From: EMAIL, To: replyTo }));
    const { remove } = service.received;
    service.received.remove = () => Promise.reject(new Error("down"));
    expect((await service.ask("DELETE", "/account", undefined, token)).status).toBe(204);
    expect(service.received.files.size).toBe(1);
    service.received.remove = remove;
    service.time = Math.ceil(service.time / HOUR) * HOUR;
    await service.sweep();
    expect(service.received.files.size).toBe(0);
  });

  it("of the discount ask for answers here, not at the operator's own mailbox", async () => {
    await service.open();
    await service.asOperator("PUT", "/operator/settings", {
      ...{ replyTo: "inbox@example.test", country: "DE", paymentDays: 14, smallBusiness: true },
    });
    const { id, token } = await booked();
    await service.database.atomically((tx) => {
      const found = tx.bookings().find((b) => b.id === id)!;
      tx.putBooking({ ...found, thanked: service.time });
    });
    await service.ask("POST", "/feedback", { testimonial: "Fun." }, token);
    expect((await service.ask("POST", "/gift", { email: EMAIL }, token)).status).toBe(200);
    const { replyTo } = service.mails.at(-1)!.mail;
    expect(replyTo).toBe(`Wickwardens <answers@${REPLY_DOMAIN}>`);
    await service.arrives(written({ From: EMAIL, To: replyTo!, Subject: "Thanks" }));
    expect(forwarded().map(({ address }) => address)).toEqual(["inbox@example.test"]);
  });

  it("let the thank-you mail go without an address of the operator's own", async () => {
    // Answers arrive here in any case, so nothing has to be entered first.
    await service.open();
    const { id } = await booked();
    const picture = { id: "p1", at: service.time, score: 1 };
    await service.database.atomically((tx) => {
      const found = tx.bookings().find((b) => b.id === id)!;
      tx.putBooking({ ...found, pictures: [picture] });
    });
    const asked = { booking: id, pictures: [picture.id], preview: true };
    expect((await service.asOperator("POST", "/operator/thanks", asked)).status).toBe(200);
  });
});
