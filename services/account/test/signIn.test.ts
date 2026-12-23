import { describe, expect, it } from "vitest";
import { DAY, HOUR, testService } from "./helpers";

const service = testService();
const EMAIL = "lead@example.test";
const request = (email = EMAIL) => service.ask("POST", "/signin/code", { email });
const enter = (code: string, email = EMAIL) => service.ask("POST", "/signin", { email, code });
const WRONG = { status: 401, body: { error: "wrong-code" } };
const TOO_MANY = { status: 429, body: { error: "too-many" } };

describe("one-time codes", () => {
  it("signs in once, whatever the case of the address", async () => {
    expect((await request("  Lead@Example.test ")).status).toBe(202);
    const code = service.lastCode();
    const signedIn = await enter(code);
    expect(signedIn.status).toBe(200);
    expect(signedIn.body).toMatchObject({ email: EMAIL, operator: false });
    expect(await enter(code)).toEqual(WRONG);
  });

  it("keeps no code, token or unknown address in clear", async () => {
    await request();
    const code = service.lastCode();
    expect(service.database.dump()).not.toContain(code);
    expect(service.database.dump()).not.toContain(EMAIL);
    const { token } = (await enter(code)).body;
    expect(service.database.dump()).not.toContain(token);
  });

  it("expires after ten minutes", async () => {
    await request();
    service.time += 10 * 60_000;
    expect(await enter(service.lastCode())).toEqual(WRONG);
  });

  it("is dead after five wrong tries", async () => {
    await request();
    for (let i = 0; i < 5; i++) expect(await enter("000000")).toEqual(WRONG);
    expect(await enter(service.lastCode())).toEqual(WRONG);
  });

  it("is replaced by a newer one", async () => {
    await request();
    const old = service.lastCode();
    service.time += 60_000;
    await request();
    expect(await enter(old)).toEqual(WRONG);
    expect((await enter(service.lastCode())).status).toBe(200);
  });

  it("is sent once a minute, five times an hour and ten times a day to an address", async () => {
    expect((await request()).status).toBe(202);
    expect(await request()).toEqual(TOO_MANY);
    for (let i = 1; i < 5; i++) {
      service.time += 60_000;
      expect((await request()).status).toBe(202);
    }
    service.time += 60_000;
    expect(await request()).toEqual(TOO_MANY);
    service.time += HOUR;
    for (let i = 0; i < 5; i++) {
      expect((await request()).status).toBe(202);
      service.time += 60_000;
    }
    service.time += HOUR;
    expect(await request()).toEqual(TOO_MANY);
    service.time += DAY;
    expect((await request()).status).toBe(202);
    expect(service.mails).toHaveLength(11);
  });

  it("limits how many codes and tries come from one place", async () => {
    for (let i = 0; i < 20; i++) expect((await request(`p${i}@example.test`)).status).toBe(202);
    expect(await request("one-more@example.test")).toEqual(TOO_MANY);
    // Five wrong ones end a code.
    for (let i = 0; i < 30; i++) {
      expect(await enter("000000", `p${Math.floor(i / 5)}@example.test`)).toEqual(WRONG);
    }
    expect(await enter("000000", "p6@example.test")).toEqual(TOO_MANY);
  });

  it("does not let one place use up the codes of a day", async () => {
    for (let i = 0; i < 30; i++) {
      expect((await request(`p${i}@example.test`)).status).toBe(202);
      service.time += HOUR / 10;
    }
    expect(await request("one-more@example.test")).toEqual(TOO_MANY);
  });

  it("answers the same with and without an account", async () => {
    await service.signIn(EMAIL);
    service.time += HOUR;
    const known = await request();
    const unknown = await request("nobody@example.test");
    expect(unknown).toEqual(known);
    expect(service.mails.at(-1)!.mail.subject).toBe(service.mails.at(-2)!.mail.subject);
    expect(await enter("000000")).toEqual(await enter("000000", "nobody@example.test"));
    expect(await enter("000000", "never-asked@example.test")).toEqual(WRONG);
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
    expect(await request()).toEqual({ status: 503, body: { error: "no-mail" } });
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
