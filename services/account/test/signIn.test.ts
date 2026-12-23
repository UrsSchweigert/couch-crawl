import { describe, expect, it } from "vitest";
import { placeOf } from "../src/signIn";
import { DAY, HOUR, OPERATOR, testService } from "./helpers";

const MINUTE = 60_000;
const service = testService();
const EMAIL = "lead@example.test";
const WRONG = { status: 401, body: { error: "wrong-code" } };
const TOO_MANY = { status: 429, body: { error: "too-many" } };
const USED = { status: 429, body: { error: "codes-used" } };

/** A page in some browser, from a place of its own unless told otherwise. */
let places = 0;
function browser(from = `10.0.${++places >> 8}.${places & 255}`) {
  let ticket = "";
  let known: string[] = [];
  const page = {
    get ticket(): string {
      return ticket;
    },
    get known(): string[] {
      return known;
    },
    from,
    request: async (email = EMAIL) => {
      const reply = await service.ask("POST", "/signin/code", { email, known }, undefined, {
        "X-Test-Source": from,
      });
      if (reply.status === 202) ticket = reply.body.ticket;
      return reply;
    },
    enter: async (code: string, email = EMAIL) => {
      const reply = await service.ask("POST", "/signin", { email, code, ticket }, undefined, {
        "X-Test-Source": from,
      });
      if (reply.status === 200) known = [reply.body.known];
      return reply;
    },
  };
  return page;
}
const mailText = (): string => service.mails.at(-1)!.mail.text;
const longCode = (): string | undefined => /long code: ([A-Z0-9-]{19})$/m.exec(mailText())?.[1];

describe("one-time codes", () => {
  it("signs in once, whatever the case of the address", async () => {
    const page = browser();
    expect((await page.request("  Lead@Example.test ")).status).toBe(202);
    const code = service.lastCode();
    const signedIn = await page.enter(code);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({ email: EMAIL, operator: false });
    expect(await page.enter(code)).toEqual(WRONG);
  });

  it("keeps no code, ticket, token or unknown address in clear", async () => {
    const page = browser();
    await page.request();
    const code = service.lastCode();
    for (const secret of [code, EMAIL, page.ticket]) {
      expect(service.database.dump()).not.toContain(secret);
    }
    const { token } = (await page.enter(code)).body;
    expect(service.database.dump()).not.toContain(token);
  });

  it("expires after ten minutes", async () => {
    const page = browser();
    await page.request();
    service.time += 10 * MINUTE;
    expect(await page.enter(service.lastCode())).toEqual(WRONG);
  });

  it("is dead after five wrong tries", async () => {
    const page = browser();
    await page.request();
    for (let i = 0; i < 5; i++) expect(await page.enter("000000")).toEqual(WRONG);
    expect(await page.enter(service.lastCode())).toEqual(WRONG);
  });

  it("works only on the page that asked, and for the address it was asked for", async () => {
    const [page, other] = [browser(), browser()];
    await page.request();
    const code = service.lastCode();
    expect(await other.enter(code)).toEqual(WRONG);
    await other.request("other@example.test");
    expect(await other.enter(code)).toEqual(WRONG);
    expect(await page.enter(code, "other@example.test")).toEqual(WRONG);
    expect((await page.enter(code)).status).toBe(200);
  });

  it("tells a page that knows no tickets apart from a wrong code", async () => {
    await browser().request();
    const body = { email: EMAIL, code: service.lastCode() };
    expect(await service.ask("POST", "/signin", body)).toEqual({
      status: 400,
      body: { error: "old-page" },
    });
  });

  it("is neither replaced nor used up by what others do", async () => {
    const [page, stranger] = [browser(), browser()];
    await page.request();
    const code = service.lastCode();
    await stranger.request();
    for (let i = 0; i < 6; i++) expect(await stranger.enter("000000")).toEqual(WRONG);
    expect((await page.enter(code)).status).toBe(200);
  });

  it("limits how many tries come from one place", async () => {
    const pages: string[] = [];
    for (let i = 0; i < 7; i++) {
      // Asked for elsewhere, tried from one place.
      const asking = browser();
      await asking.request(`p${i}@example.test`);
      pages.push(asking.ticket);
    }
    const enter = (i: number) =>
      service.ask(
        "POST",
        "/signin",
        { email: `p${i}@example.test`, code: "000000", ticket: pages[i] },
        undefined,
        { "X-Test-Source": "10.9.9.9" },
      );
    for (let i = 0; i < 30; i++) expect(await enter(Math.floor(i / 5))).toEqual(WRONG);
    expect(await enter(6)).toEqual(TOO_MANY);
  });

  it("answers the same with and without an account", async () => {
    await service.signIn(EMAIL);
    service.time += HOUR;
    const [a, b] = [browser(), browser()];
    const known = await a.request();
    const unknown = await b.request("nobody@example.test");
    expect(unknown.status).toBe(known.status);
    expect(Object.keys(unknown.body)).toEqual(Object.keys(known.body));
    expect(service.mails.at(-1)!.mail.subject).toBe(service.mails.at(-2)!.mail.subject);
    expect(await a.enter("000000")).toEqual(await b.enter("000000", "nobody@example.test"));
    expect(await b.enter("000000", "never-asked@example.test")).toEqual(WRONG);
  });

  it("refuses what is no address", async () => {
    for (const email of ["", "a b@c.de", "x@y", "a@b.de,c@d.de", 3]) {
      const reply = await service.ask("POST", "/signin/code", { email });
      expect(reply).toEqual({ status: 400, body: { error: "bad-email" } });
    }
    expect(service.mails).toHaveLength(0);
  });

  it("does not repeat or log the address when the mail cannot be sent", async () => {
    service.mailDown = true;
    expect(await browser().request()).toEqual({ status: 503, body: { error: "no-mail" } });
  });

  it("ends with signing out, and after 30 days", async () => {
    const token = await service.signIn(EMAIL);
    const account = () => service.ask("GET", "/account", undefined, token);
    expect((await account()).status).toBe(200);
    await service.ask("POST", "/signout", undefined, token);
    expect((await account()).status).toBe(401);
    const second = await service.signIn(EMAIL);
    service.time += 30 * DAY;
    expect((await service.ask("GET", "/account", undefined, second)).status).toBe(401);
  });
});

describe("how many codes are sent", () => {
  it("to an address from one place: one a minute, three an hour, five a day", async () => {
    const page = browser();
    expect((await page.request()).status).toBe(202);
    expect(await page.request()).toEqual(TOO_MANY);
    for (const wait of [MINUTE, MINUTE]) {
      service.time += wait;
      expect((await page.request()).status).toBe(202);
    }
    service.time += MINUTE;
    expect(await page.request()).toEqual(TOO_MANY);
    for (const wait of [HOUR, MINUTE]) {
      service.time += wait;
      expect((await page.request()).status).toBe(202);
    }
    service.time += HOUR;
    expect(await page.request()).toEqual(TOO_MANY);
    service.time += DAY;
    expect((await page.request()).status).toBe(202);
  });

  it("to an address from all places: five an hour and ten a day", async () => {
    for (let i = 0; i < 5; i++) expect((await browser().request()).status).toBe(202);
    expect(await browser().request()).toEqual(USED);
    service.time += HOUR;
    for (let i = 0; i < 5; i++) expect((await browser().request()).status).toBe(202);
    service.time += HOUR;
    expect(await browser().request()).toEqual(USED);
    expect(service.mails).toHaveLength(10);
    service.time += DAY;
    expect((await browser().request()).status).toBe(202);
  });

  it("from one place for all addresses: ten an hour and fifteen a day", async () => {
    const page = browser();
    for (let i = 0; i < 10; i++) {
      expect((await page.request(`p${i}@example.test`)).status).toBe(202);
    }
    expect(await page.request("one-more@example.test")).toEqual(TOO_MANY);
    service.time += HOUR;
    for (let i = 10; i < 15; i++) {
      expect((await page.request(`p${i}@example.test`)).status).toBe(202);
    }
    service.time += HOUR;
    expect(await page.request("one-more@example.test")).toEqual(TOO_MANY);
    expect((await browser().request("one-more@example.test")).status).toBe(202);
  });

  it("takes a whole IPv6 network for one place", () => {
    expect(placeOf("2001:db8:1:2:3:4:5:6")).toBe(placeOf("2001:db8:1:ff::1"));
    expect(placeOf("2001:db8:1::1")).not.toBe(placeOf("2001:db8:1:100::1"));
    expect(placeOf("2001:db8:1::1")).not.toBe(placeOf("2001:db8:2::1"));
    expect(placeOf("::ffff:192.0.2.7")).toBe("192.0.2.7");
  });
});

describe("somebody who asks for codes all day", () => {
  /** Codes for made-up addresses from so many places, until each is refused. */
  async function drain(count: number): Promise<number> {
    let sent = 0;
    for (let place = 0; place < count; place++) {
      const page = browser();
      for (let i = 0; ; i++) {
        if ((await page.request(`made-up-${place}-${i}@example.test`)).status !== 202) break;
        sent++;
      }
    }
    return sent;
  }

  it("does not keep a browser out that has signed in before", async () => {
    const own = browser();
    await own.request();
    await own.enter(service.lastCode());
    service.time += DAY;
    while ((await browser().request()).status === 202);
    expect(await browser().request()).toEqual(USED);
    expect((await own.request()).status).toBe(202);
    expect((await own.enter(service.lastCode())).status).toBe(200);
  });

  it("does not keep a new browser out either: the last mail has a code that works there", async () => {
    let seen: string | undefined;
    for (let i = 0; i < 5; i++) {
      expect(seen).toBeUndefined();
      await browser().request();
      seen = longCode();
    }
    expect(seen).toBeDefined();
    const own = browser();
    expect(await own.request()).toEqual(USED);
    // Nobody wears it out, and it outlives the ten minutes of the short one.
    const stranger = browser();
    for (let i = 0; i < 40; i++) {
      expect(await stranger.enter("ABCD-EFGH-JKLM-NPQR")).toEqual(WRONG);
    }
    service.time += DAY - 1;
    expect(await own.enter(seen!, "other@example.test")).toEqual(WRONG);
    expect((await own.enter(` ${seen!.toLowerCase()} `)).status).toBe(200);
    expect(await browser().enter(seen!)).toEqual(WRONG);
  });

  it("cannot wear out the long code through the short one of the same mail", async () => {
    for (let i = 0; i < 4; i++) await browser().request();
    const stranger = browser();
    await stranger.request();
    const long = longCode()!;
    const short = service.lastCode();
    for (let i = 0; i < 5; i++) await stranger.enter("000000");
    expect(await stranger.enter(short)).toEqual(WRONG);
    expect((await browser().enter(long)).status).toBe(200);
  });

  it("cannot count on a mail that did not go out", async () => {
    for (let i = 0; i < 4; i++) await browser().request();
    service.mailDown = true;
    const own = browser();
    expect((await own.request()).status).toBe(503);
    service.mailDown = false;
    const other = browser();
    expect((await other.request()).status).toBe(202);
    expect((await own.enter(longCode()!)).status).toBe(200);
  });

  it("gets no long code after a day, nor one that is kept in clear", async () => {
    for (let i = 0; i < 5; i++) await browser().request();
    const long = longCode()!;
    expect(service.database.dump()).not.toContain(long.replaceAll("-", ""));
    service.time += DAY;
    expect(await browser().enter(long)).toEqual(WRONG);
  });

  it("needs many places to use up the day, and never more than 200 mails go out", async () => {
    // The first half is gone after five places; then three codes a place.
    expect(await drain(8)).toBeLessThan(90);
    expect((await browser().request("new@example.test")).status).toBe(202);
    await drain(40);
    expect(await browser().request("newer@example.test")).toEqual(TOO_MANY);
    expect(service.mails).toHaveLength(130);
  });

  it("leaves known browsers and the operator their part of the day", async () => {
    const [lead, operator] = [browser(), browser()];
    await lead.request();
    await lead.enter(service.lastCode());
    await operator.request(OPERATOR);
    await operator.enter(service.lastCode(), OPERATOR);
    service.time += DAY;
    await drain(60);
    expect((await lead.request()).status).toBe(202);
    expect((await operator.request(OPERATOR)).status).toBe(202);
    // Somebody with many mailboxes of their own uses up the part of the known browsers.
    let more = 0;
    for (let i = 0; i < 30; i++) {
      const page = browser();
      const email = `own-${i}@example.test`;
      page.known.push(...(await proofOf(email)));
      for (let n = 0; n < 5; n++) {
        if ((await page.request(email)).status === 202) more++;
        service.time += MINUTE;
      }
    }
    expect(more).toBe(49);
    service.time += MINUTE;
    expect(await lead.request()).toEqual(TOO_MANY);
    expect((await operator.request(OPERATOR)).status).toBe(202);
  });

  /** As from a sign-in on an earlier day. */
  async function proofOf(email: string): Promise<string[]> {
    const time = service.time;
    service.time = time - 30 * DAY;
    const { CodeSignIn } = await import("../src/signIn");
    const maker = new CodeSignIn({ key: "test key", now: () => service.time } as never);
    const proof = maker.proof(email);
    service.time = time;
    return [proof];
  }

  it("leaves the operator a code in a new browser too", async () => {
    await drain(60);
    expect(await browser().request("new@example.test")).toEqual(TOO_MANY);
    const page = browser();
    expect((await page.request(OPERATOR)).status).toBe(202);
    expect((await page.enter(service.lastCode(), OPERATOR)).body.operator).toBe(true);
  });

  it("cannot claim to be a known browser", async () => {
    const own = browser();
    await own.request();
    await own.enter(service.lastCode());
    const [proof] = own.known;
    const ask = (known: unknown, email = EMAIL) =>
      service.ask("POST", "/signin/code", { email, known }, undefined, {
        "X-Test-Source": "10.8.8.8",
      });
    service.time += DAY;
    for (let i = 0; i < 5; i++) await browser().request();
    const [tag, until, signature] = proof!.split(".");
    const later = `${tag}.${(Number.parseInt(until!, 36) + 1).toString(36)}.${signature}`;
    for (const known of [undefined, proof, [], [3], ["x"], [later], [`${proof}0`], [null]]) {
      expect(await ask(known)).toEqual(USED);
    }
    // Somebody else's proof is none, and an old one no longer.
    expect((await ask([proof])).status).toBe(202);
    for (let i = 0; i < 5; i++) await browser().request("other@example.test");
    expect(await ask([proof], "other@example.test")).toEqual(USED);
    service.time += 181 * DAY;
    for (let i = 0; i < 5; i++) await browser().request();
    expect(await ask([proof])).toEqual(USED);
  });

  it("is told apart for who signed in before there were proofs", async () => {
    const token = await service.signIn(EMAIL);
    const { known } = (await service.ask("GET", "/account", undefined, token)).body;
    service.time += DAY;
    for (let i = 0; i < 5; i++) await browser().request();
    expect(
      (await service.ask("POST", "/signin/code", { email: EMAIL, known: [known] })).status,
    ).toBe(202);
  });
});
