/**
 * Feedback and testimonials: who may write, what is kept, and the thank-you that nobody is told of
 * before a testimonial is sent (docs/specs/accounts-booking.md).
 */
import { MAX_FEEDBACK, MAX_TESTIMONIAL, noCredits, nothingPlayed } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { decodeData, emptyData, encodeData, over } from "../src/database";
import { FEEDBACK_DAYS, MAX_DISCOUNTS, MAX_FEEDBACK_PER_ACCOUNT } from "../src/limits";
import { DEFINITIONS } from "../src/templates";
import { dayText, germanMonthsAfter } from "../src/times";
import { DAY, HOUR, SERVER_KEY, START, at, testService } from "./helpers";

const service = testService();
const LEAD = "lead@example.test";
const OTHER = "colleague@example.test";
const WORDS = { feedback: "More light in the cellar.", testimonial: "We laughed a lot." };
/** What must not be read anywhere before a testimonial is sent. */
const HINT = /discount|gift|reward|thank-you|%|percent/i;

/** A lead whose trial is over; `runs`: 0 if nobody played. */
async function lead(email = LEAD, runs = 1, day = 2) {
  const token = await service.signIn(email);
  const { body } = await service.confirmed(token, { kind: "trial", start: at(day * DAY) });
  const code = new URL(body.link).searchParams.get("code")!;
  service.time = START + day * DAY + HOUR / 2;
  const played = { ...nothingPlayed(), players: 2, minutes: 20, floor: runs, runs };
  await service.ask("POST", `/session/${code}/played`, { id: "0123456789abcdef", ...played }, undefined, { "X-Server-Key": SERVER_KEY }); // prettier-ignore
  const ask = (method: string, path: string, given?: unknown) =>
    service.ask(method, path, given, token);
  return {
    ask,
    over: () => void (service.time = START + day * DAY + 2 * HOUR),
    account: async () => (await ask("GET", "/account")).body,
    send: (given: object) => ask("POST", "/feedback", given),
    give: (to: string) => ask("POST", "/gift", { email: to }),
  };
}
async function ready(email = LEAD, day = 2) {
  const made = await lead(email, 1, day);
  made.over();
  return made;
}
const listed = async () => (await service.asOperator("GET", "/operator/feedback")).body.feedback;
const discounts = async () =>
  (await service.asOperator("GET", "/operator/discounts")).body.discounts;
const enter = (email: string, percent: number, until?: string) =>
  service.asOperator("PUT", "/operator/discounts", { email, percent, until });

describe("feedback", () => {
  it("is for who has played, once the session is over", async () => {
    await service.open(3);
    const nobody = await lead("nobody@example.test", 0);
    nobody.over();
    expect((await nobody.account()).feedback).toBeUndefined();
    expect((await nobody.send(WORDS)).body).toEqual({ error: "not-played" });
    const one = await lead(LEAD, 1, 4);
    expect((await one.send(WORDS)).body).toEqual({ error: "not-played" });
    one.over();
    expect((await one.account()).feedback).toEqual({});
    expect((await one.send(WORDS)).status).toBe(204);
    expect((await service.ask("POST", "/feedback", WORDS)).status).toBe(401);
  });

  it("alone is kept for the operator, without a name, and nothing follows", async () => {
    await service.open();
    const one = await ready();
    const mails = service.mails.length;
    await one.send({ feedback: "  Fine.\r\nReally.  ", name: "Kim", publish: true });
    expect((await one.account()).feedback).toEqual({ sent: expect.any(String) });
    expect((await one.give(LEAD)).body).toEqual({ error: "no-gift" });
    expect(service.mails).toHaveLength(mails);
    const [entry, ...more] = await listed();
    expect(more).toEqual([]);
    const about = { id: expect.any(String), at: expect.any(String), email: LEAD };
    expect(entry).toEqual({ ...about, feedback: "Fine.\nReally." });
  });

  it("is refused if it is empty, too long or no text, and after a few times", async () => {
    await service.open();
    const one = await ready();
    const refused = async (given: object) => (await one.send(given)).body?.error;
    expect(await refused({})).toBe("no-words");
    expect(await refused({ feedback: " \n", testimonial: "\u202e" })).toBe("no-words");
    expect(await refused({ feedback: "x".repeat(MAX_FEEDBACK + 1) })).toBe("bad-request");
    expect(await refused({ testimonial: "x".repeat(MAX_TESTIMONIAL + 1) })).toBe("bad-request");
    expect(await refused({ feedback: 1 })).toBe("bad-request");
    expect(await refused({ ...WORDS, publish: "yes" })).toBe("bad-request");
    expect(await listed()).toEqual([]);
    const all = { feedback: "ü".repeat(MAX_FEEDBACK), testimonial: "ü".repeat(MAX_TESTIMONIAL) };
    for (let i = 0; i < MAX_FEEDBACK_PER_ACCOUNT; i++) {
      expect((await one.send(all)).status).toBe(204);
    }
    expect(await refused(WORDS)).toBe("feedback-used");
  });

  it("is seen and deleted by operators only", async () => {
    await service.open();
    const one = await ready();
    await one.send(WORDS);
    expect((await one.ask("GET", "/operator/feedback")).status).toBe(403);
    const [{ id }] = await listed();
    expect((await one.ask("POST", "/operator/feedback", { id, remove: true })).status).toBe(403);
    const remove = (given: object) => service.asOperator("POST", "/operator/feedback", given);
    expect((await remove({ id })).status).toBe(400);
    expect((await remove({ id, remove: true })).status).toBe(204);
    expect((await remove({ id, remove: true })).status).toBe(404);
    expect(await listed()).toEqual([]);
  });

  it("can be sent again once the session is forgotten, not by who never wrote", async () => {
    await service.open(2);
    const one = await ready();
    await ready("silent@example.test", 4);
    await one.send({ feedback: "Fine." });
    service.time += 91 * DAY;
    await service.sweep();
    // The sign-ins are over by then too.
    const ask = async (email: string, method: string, path: string, given?: object) =>
      service.ask(method, path, given, await service.signIn(email));
    expect((await ask(LEAD, "GET", "/account")).body).toMatchObject({
      ...{ bookings: [], feedback: { sent: expect.any(String) } },
    });
    expect((await ask(LEAD, "POST", "/feedback", WORDS)).status).toBe(204);
    const other = await ask("silent@example.test", "POST", "/feedback", WORDS);
    expect(other.body).toEqual({ error: "not-played" });
  });

  it("goes with the account, and by itself after two years", async () => {
    await service.open();
    const one = await ready();
    await one.send(WORDS);
    await one.give(OTHER);
    await one.ask("DELETE", "/account");
    expect(await listed()).toEqual([]);
    expect(service.database.dump()).not.toContain("laughed");
    // What another address was given stays theirs.
    expect(await discounts()).toMatchObject([{ email: OTHER, percent: 20 }]);

    const data = emptyData();
    const tx = over(data, new Map());
    tx.putAccount({ email: LEAD, credits: noCredits(), created: START });
    tx.putFeedback({ id: "a", email: LEAD, at: START, ...WORDS });
    tx.prune(START + FEEDBACK_DAYS * DAY);
    expect(decodeData(encodeData(data)).feedback.size).toBe(1);
    // An account that has nothing else stays as long as its words do.
    expect(tx.account(LEAD)).toBeDefined();
    tx.prune(START + FEEDBACK_DAYS * DAY + 1);
    expect(tx.feedback()).toEqual([]);
    expect(tx.account(LEAD)).toBeUndefined();
  });
});

describe("the thank-you for a testimonial", () => {
  it("is told to nobody before one is sent", async () => {
    await service.open();
    const one = await ready();
    expect(JSON.stringify((await one.account()).feedback)).not.toMatch(HINT);
    expect((await one.give(LEAD)).body).toEqual({ error: "no-gift" });
    const { body } = await service.asOperator("GET", "/operator/templates");
    const thanks = body.templates.find((t: { id: string }) => t.id === "thanks");
    const words = await service.asOperator("POST", "/operator/preview", {
      ...{ id: "thanks", subject: thanks.subject, body: thanks.body },
    });
    expect(words.body.body).toContain("account#feedback");
    expect(words.body.body).toContain("Without your written yes we quote nothing.");
    expect(`${words.body.subject} ${words.body.body}`).not.toMatch(HINT);
    await one.send({ feedback: "Fine." });
    expect(JSON.stringify((await one.account()).feedback)).not.toMatch(HINT);
  });

  it("waits until an address is chosen, then counts for that one, once", async () => {
    await service.open();
    const one = await ready();
    expect((await one.send({ testimonial: "Fun." })).status).toBe(204);
    const gift = { percent: 20, months: 6 };
    expect((await one.account()).feedback.gift).toEqual(gift);
    service.time += 3 * DAY;
    expect((await one.account()).feedback.gift).toEqual(gift);
    expect((await one.give("nonsense")).body).toEqual({ error: "bad-email" });
    const until = germanMonthsAfter(service.time, 6);
    expect(await one.give(" Lead@Example.test ")).toEqual({
      status: 200,
      body: { until, mailed: true },
    });
    const { address, mail } = service.mails.at(-1)!;
    expect(address).toBe(LEAD);
    expect(mail.subject).toBe("Confirmed: a Wickwardens discount");
    expect(mail.text).not.toContain("forward");
    expect(mail.text).toContain(`20% off every paid session, host included, requested until ${dayText(until)}.`); // prettier-ignore
    const account = await one.account();
    expect(account.discount).toEqual({ percent: 20, until });
    expect(account.feedback.gift).toBeUndefined();
    expect((await one.give(OTHER)).body).toEqual({ error: "no-gift" });
    // Another testimonial is welcome, and brings no other thank-you.
    expect((await one.send({ testimonial: "Still fun." })).status).toBe(204);
    expect((await one.account()).feedback.gift).toBeUndefined();
    expect((await listed()).map((entry: { knew?: true }) => entry.knew)).toEqual([true, undefined]);
  });

  it("does not depend on the words or on a yes to publishing, which the operator sees", async () => {
    await service.open(3);
    const one = await ready();
    await one.send({
      testimonial: "Not for us.",
      name: " Kim\nMuster ",
      role: "",
      company: "ACME",
    });
    expect((await one.account()).feedback.gift).toBeDefined();
    const two = await ready("two@example.test", 4);
    await two.send({ testimonial: "Yes!", publish: true });
    const [second, first] = await listed();
    expect(first).toMatchObject({ name: "Kim Muster", company: "ACME" });
    expect(first).not.toHaveProperty("publish");
    expect(first).not.toHaveProperty("role");
    expect(second).toMatchObject({ email: "two@example.test", publish: true });
  });

  it("never writes to another address: the lead gets a mail that can be forwarded", async () => {
    await service.open();
    const one = await ready();
    await one.send(WORDS);
    const before = service.mails.length;
    const { until } = (await one.give(OTHER)).body;
    expect(service.mails).toHaveLength(before + 1);
    const { address, mail } = service.mails.at(-1)!;
    expect(address).toBe(LEAD);
    expect(mail.text).toContain(`there is now a discount for ${OTHER}`);
    expect(mail.text).toContain(`requested until ${dayText(until)}`);
    expect(mail.text).toContain("https://admin.example.test/account.html");
    expect(mail.text).toContain("https://admin.example.test/#privacy");
    expect(mail.text).toContain("can be forwarded, as it is");
    // Whoever gets it learns nothing of what the lead wrote, and is not asked to answer.
    expect(mail.text).not.toMatch(/testimonial|feedback|laughed|answer|reply/i);
    const token = await service.signIn(OTHER);
    const theirs = await service.ask("GET", "/account", undefined, token);
    expect(theirs.body.discount).toMatchObject({ percent: 20 });
    expect((await one.account()).discount).toBeUndefined();
    // Nothing keeps who gave it to whom once the mail is out.
    expect(service.database.dump()).not.toContain("untold");
  });

  it("answers the same whatever the address has", async () => {
    await service.open(4);
    await enter("rich@example.test", 50);
    await service.signIn("known@example.test");
    const leads = [];
    for (const day of [2, 4, 6]) leads.push(await ready(`${day}@example.test`, day));
    const answers = new Set<string>();
    for (const to of ["rich@example.test", "known@example.test", "new@example.test"]) {
      const one = leads.pop()!;
      await one.send(WORDS);
      answers.add(JSON.stringify(await one.give(to)));
    }
    expect([...answers]).toEqual([expect.stringContaining('"mailed":true')]);
  });

  for (const how of ["mailDown", "mailSilent"] as const) {
    it(`counts without its mail, and the operator sees whom to tell (${how})`, async () => {
      await service.open();
      const one = await ready();
      await one.send(WORDS);
      service[how] = true;
      const { status, body } = await one.give(OTHER);
      service[how] = false;
      expect([status, body.mailed]).toEqual([200, false]);
      expect(await discounts()).toMatchObject([{ email: OTHER, percent: 20 }]);
      const untold = async () =>
        (await service.asOperator("GET", "/operator/feedback")).body.untold;
      expect(await untold()).toEqual([{ email: LEAD, to: OTHER, until: body.until }]);
      const told = { told: LEAD };
      expect((await one.ask("POST", "/operator/feedback", told)).status).toBe(403);
      expect((await service.asOperator("POST", "/operator/feedback", told)).status).toBe(204);
      expect(await untold()).toEqual([]);
      expect((await one.give(OTHER)).body).toEqual({ error: "no-gift" });
    });
  }

  describe("whose mail did not go out keeps the chosen address no longer than its discount", () => {
    /** A discount for `OTHER` of which the lead has not been told. */
    async function untoldOne() {
      await service.open();
      const one = await ready();
      await one.send(WORDS);
      service.mailDown = true;
      const { until } = (await one.give(OTHER)).body as { until: string };
      service.mailDown = false;
      return until;
    }
    const untold = () =>
      service.database.atomically((tx) =>
        tx.accounts().flatMap((a) => (a.untold ? [a.untold] : [])),
      );

    it("when the operator removes it, but not with their own discount", async () => {
      const until = await untoldOne();
      await enter(OTHER, 10);
      const remove = (thanks: boolean) =>
        service.asOperator("PUT", "/operator/discounts", { email: OTHER, remove: true, thanks });
      await remove(false);
      expect(await untold()).toEqual([{ to: OTHER, until }]);
      await remove(true);
      expect(await untold()).toEqual([]);
      expect(service.database.dump()).not.toContain(OTHER);
    });

    it("when the person deletes their account", async () => {
      await untoldOne();
      const token = await service.signIn(OTHER);
      expect(await untold()).toHaveLength(1);
      expect((await service.ask("DELETE", "/account", undefined, token)).status).toBe(204);
      expect(await untold()).toEqual([]);
    });

    it("when its time is over", async () => {
      const until = await untoldOne();
      const prune = (days: number) =>
        service.database.atomically((tx) => {
          // Held by something of its own, or the account itself would be forgotten.
          tx.putToken("a", { email: LEAD, expires: START + 999 * DAY });
          tx.prune(Date.parse(until) + days * DAY);
        });
      await prune(30);
      expect(await untold()).toHaveLength(1);
      await prune(32);
      expect(await service.database.atomically((tx) => tx.account(LEAD))).toBeDefined();
      expect(await untold()).toEqual([]);
      expect(service.database.dump()).not.toContain(OTHER);
    });
  });

  it("never adds up: the larger one that is valid counts", async () => {
    await service.open();
    const one = await ready();
    const today = germanMonthsAfter(service.time, 0);
    const percent = async () => (await one.account()).discount?.percent;
    await enter(LEAD, 10);
    await one.send(WORDS);
    await one.give(LEAD);
    expect(await percent()).toBe(20);
    await enter(LEAD, 30, today);
    expect(await percent()).toBe(30);
    // When the larger one is over, the thank-you is still there.
    service.time += DAY;
    expect(await percent()).toBe(20);
    expect(await discounts()).toHaveLength(2);
    // Of two that are as large the longer one.
    await enter(LEAD, 20);
    expect((await one.account()).discount).toEqual({ percent: 20 });
    // Each is removed alone.
    const remove = (more: object) =>
      service.asOperator("PUT", "/operator/discounts", { email: LEAD, remove: true, ...more });
    await remove({});
    expect((await discounts()).map((d: { thanks?: true }) => d.thanks)).toEqual([true]);
    await remove({ thanks: true });
    expect(await percent()).toBeUndefined();
  });

  it("is over after its last day, and both go with the account", async () => {
    await service.open();
    const one = await ready();
    await enter(LEAD, 10);
    await one.send(WORDS);
    const { until } = (await one.give(LEAD)).body;
    const entry = { email: LEAD, percent: 20, until, thanks: true as const };
    const data = emptyData();
    const tx = over(data, new Map());
    tx.putDiscount(entry);
    tx.prune(Date.parse(until) + 30 * DAY);
    expect(tx.discounts()).toHaveLength(1);
    tx.prune(Date.parse(until) + 32 * DAY);
    expect(tx.discounts()).toEqual([]);
    await one.ask("DELETE", "/account");
    expect(await discounts()).toEqual([]);
  });

  it("is refused for every address alike when the list is full, and can be had later", async () => {
    await service.open();
    const one = await ready();
    await one.send(WORDS);
    await service.database.atomically((tx) => {
      for (let i = 0; i < MAX_DISCOUNTS; i++) {
        tx.putDiscount({ email: `${i}@example.test`, percent: 5 });
      }
    });
    for (const to of ["0@example.test", OTHER]) {
      expect(await one.give(to)).toEqual({ status: 503, body: { error: "feedback-full" } });
    }
    expect((await one.account()).feedback.gift).toBeDefined();
  });

  it("lasts six months by the calendar in Germany", () => {
    expect(germanMonthsAfter(Date.parse("2027-01-04T12:00:00Z"), 6)).toBe("2027-07-04");
    expect(germanMonthsAfter(Date.parse("2027-08-31T12:00:00Z"), 6)).toBe("2028-02-29");
    // Midnight has passed there already.
    expect(germanMonthsAfter(Date.parse("2027-06-30T22:30:00Z"), 6)).toBe("2028-01-01");
  });

  it("has its words in the operator's list of texts, and the thanks mail hints at none", () => {
    expect(DEFINITIONS.thanks.body).toContain("{feedback_note}");
    expect(DEFINITIONS.thanks.body).not.toMatch(HINT);
  });
});
