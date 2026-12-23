/** Pictures of a session: who may bring them, who may see them, when they go, and the mail. */
import {
  MAX_PICTURE_BYTES,
  PICTURES_PER_SESSION,
  PICTURE_DAYS,
  cleanJpeg,
} from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { accountPictures } from "../../game/src/bookings";
import { frame, jpeg, segment } from "../../../packages/protocol/test/jpeg";
import { DAY, HOUR, OPERATOR, SERVER_KEY, START, at, testService, type Reply } from "./helpers";

const service = testService();
const LEAD = "lead@example.test";
const SETTINGS = {
  ...{ name: "Erika Muster", street: "Weg 2", zip: "00000", city: "Musterstadt", country: "DE" },
  ...{ email: "billing@example.test", taxNumber: "000/000/00000", vatId: "" },
  ...{ iban: "DE02120300000000202051", bic: "", accountHolder: "", paymentDays: 14 },
  ...{ replyTo: "reply@example.test", smallBusiness: true },
};

const idOf = (n: number): string => String(n).padStart(32, "0");
const base64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64");
const picture = (n: number, score = 50, more: object = {}) => ({
  id: idOf(n),
  score,
  jpeg: base64(jpeg([], undefined, n)),
  ...more,
});
const byServer = { "X-Server-Key": SERVER_KEY };

/** A trial that has begun, with its lead's token. */
async function playing(email = LEAD, start = 2 * DAY) {
  const token = await service.signIn(email);
  const { body } = await service.confirmed(token, { kind: "trial", start: at(start) });
  service.time = START + start + 60_000;
  const code = new URL(body.link).searchParams.get("code")!;
  const id: string = body.id;
  return {
    ...{ token, code, id },
    send: (given: object, extra: Record<string, string> = byServer): Promise<Reply> =>
      service.ask("POST", `/session/${code}/pictures`, given, undefined, extra),
    flip: (on: unknown, by = token) => service.ask("PUT", `/pictures/${id}`, { on }, by),
    see: (n: number, by?: string) =>
      service.ask("GET", `/pictures/${id}/${idOf(n)}`, undefined, by),
    /** As the lead's page shows them. */
    async view() {
      const account = await service.ask("GET", "/account", undefined, token);
      return account.body.bookings.find((b: { id: string }) => b.id === id).pictures;
    },
  };
}
const ids = (view: { list: { id: string }[] }): number[] => view.list.map((p) => Number(p.id));

describe("pictures from the game server", () => {
  it("are kept with the booking, without what the file says about itself", async () => {
    await service.open();
    const s = await playing();
    const talking = base64(jpeg([segment(0xe1, [...Buffer.from("Exif Ada")])], undefined, 1));
    expect((await s.send({ ...picture(1), jpeg: talking })).status).toBe(204);
    expect(await s.view()).toEqual({
      on: true,
      list: [
        {
          id: idOf(1),
          at: new Date(service.time).toISOString(),
          until: new Date(service.time + PICTURE_DAYS * DAY).toISOString(),
        },
      ],
    });
    expect([...service.pictures.files.keys()]).toEqual([`${s.id}/${idOf(1)}.jpg`]);
    const seen = Buffer.from((await s.see(1, s.token)).body.jpeg, "base64");
    expect(seen.includes("Exif")).toBe(false);
    expect(cleanJpeg(seen)).toBeDefined();
  });

  it("are taken from nobody else, whatever they show", async () => {
    await service.open();
    const s = await playing();
    const strangers: Record<string, string>[] = [{}, { "X-Server-Key": "wrong" }];
    for (const extra of strangers) {
      expect(await s.send(picture(1), extra)).toMatchObject({ status: 404 });
    }
    const asLead = await service.ask("POST", `/session/${s.code}/pictures`, picture(1), s.token);
    expect(asLead.status).toBe(404);
    expect(service.pictures.files.size).toBe(0);
  });

  it("are refused if they are none, too large or not named rightly", async () => {
    await service.open();
    const s = await playing();
    const large = Buffer.alloc(MAX_PICTURE_BYTES * 2).toString("base64");
    for (const wrong of [
      picture(1, 50, { jpeg: base64(new Uint8Array(Buffer.from("<html>"))) }),
      picture(1, 50, { jpeg: base64(jpeg([], frame(8000, 8000))) }),
      picture(1, 50, { jpeg: large }),
      picture(1, 50, { jpeg: 7 }),
      picture(1, 50, { id: "../../templates/x" }),
      picture(1, 50, { drop: "../x" }),
      { ...picture(1), score: "high" },
    ]) {
      expect(await s.send(wrong)).toEqual({ status: 400, body: { error: "bad-request" } });
    }
    expect(service.pictures.files.size).toBe(0);
  });

  it("are at most ten: the named one goes, or else the one with the lowest score", async () => {
    await service.open();
    const s = await playing();
    for (let n = 1; n <= PICTURES_PER_SESSION; n++) await s.send(picture(n, 50 + n));
    await s.send(picture(20, 40, { drop: idOf(5) }));
    // A game server that was started again names none.
    await s.send(picture(21, 90));
    expect(ids(await s.view()).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 6, 7, 8, 9, 10, 21]);
    await s.send(picture(22, 1));
    expect(ids(await s.view())).not.toContain(22);
    expect(service.pictures.files.size).toBe(PICTURES_PER_SESSION);
  });

  it("come only while the session runs, and a little after", async () => {
    await service.open();
    const s = await playing();
    const began = service.time;
    service.time = began + HOUR + 5 * 60_000;
    expect((await s.send(picture(1))).status).toBe(204);
    service.time = began + HOUR + 20 * 60_000;
    expect((await s.send(picture(2))).status).toBe(404);
    const none = await service.ask("POST", "/session/ABCDEFGH/pictures", picture(3), "", byServer);
    expect(none.status).toBe(404);
  });

  it("speak the game server's own language", async () => {
    await service.open();
    const s = await playing();
    const store = accountPictures(service.url, SERVER_KEY)(s.code);
    const one = { id: idOf(1), score: 50, jpeg: jpeg() };
    expect(await store.keep(one)).toBe(true);
    await store.switch(false);
    expect(await store.keep(one)).toBe(false);
    expect(await s.view()).toEqual({ on: false, list: [] });
    expect(service.pictures.files.size).toBe(0);
    await expect(accountPictures(service.url, SERVER_KEY)("ABCDEFGH").keep(one)).resolves.toBe(
      false,
    );
  });
});

describe("who sees them", () => {
  it("is the lead of the booking and the operator, and nobody else", async () => {
    await service.open(2);
    const other = await service.signIn("other@example.test");
    const s = await playing();
    await s.send(picture(1));
    expect((await s.see(1, s.token)).status).toBe(200);
    expect((await s.see(1, service.operator)).status).toBe(200);
    expect(await s.see(1)).toMatchObject({ status: 401 });
    expect(await s.see(1, other)).toEqual({ status: 404, body: { error: "no-booking" } });
    expect(await s.flip(false, other)).toEqual({ status: 404, body: { error: "no-booking" } });
    const path = `/pictures/${s.id}/${idOf(1)}`;
    expect((await service.ask("DELETE", path, undefined, other)).status).toBe(404);
    expect((await service.ask("POST", "/operator/thanks", {}, s.token)).status).toBe(403);
    expect(service.pictures.files.size).toBe(1);
    expect((await s.see(2, s.token)).body).toEqual({ error: "no-picture" });
  });
});

describe("when they go", () => {
  it("is when the lead leaves one out, or switches them off", async () => {
    await service.open();
    const s = await playing();
    await s.send(picture(1));
    await s.send(picture(2));
    const path = `/pictures/${s.id}/${idOf(1)}`;
    expect((await service.ask("DELETE", path, undefined, s.token)).status).toBe(204);
    expect(ids(await s.view())).toEqual([2]);
    expect((await s.flip("no")).status).toBe(400);
    expect((await s.flip(false)).status).toBe(204);
    expect(await s.view()).toEqual({ on: false, list: [] });
    expect(service.pictures.files.size).toBe(0);
    expect(await s.send(picture(3))).toEqual({ status: 409, body: { error: "pictures-off" } });
    expect(service.pictures.files.size).toBe(0);
  });

  it("can be decided before the session, and the game server is told", async () => {
    await service.open();
    const token = await service.signIn(LEAD);
    const asked = { kind: "trial", start: at(2 * DAY) };
    const { id } = (await service.ask("POST", "/bookings", asked, token)).body;
    expect((await service.ask("PUT", `/pictures/${id}`, { on: false }, token)).status).toBe(204);
    const { body } = await service.asOperator("POST", "/operator/confirm", { booking: id });
    expect(body.pictures).toEqual({ on: false, list: [] });
    const code = new URL(body.link).searchParams.get("code")!;
    const told = async () =>
      (await service.ask("GET", `/session/${code}`, undefined, undefined, byServer)).body.pictures;
    expect(await told()).toBe("off");
    await service.ask("PUT", `/pictures/${id}`, { on: true }, token);
    expect(await told()).toBe("on");
  });

  it("is after 30 days by themselves", async () => {
    await service.open();
    const s = await playing();
    await s.send(picture(1));
    service.time += PICTURE_DAYS * DAY - 1000;
    s.token = await service.signIn(LEAD);
    // Past the day they go: hidden at once, deleted with the next round of the timer.
    expect((await s.see(1, s.token)).status).toBe(404);
    const view = await service.ask("GET", "/account", undefined, s.token);
    expect(view.body.bookings[0].pictures).toEqual({ on: true, list: [] });
    expect(service.pictures.files.size).toBe(1);
    await service.sweep();
    expect(service.pictures.files.size).toBe(0);
    expect(service.database.dump()).not.toContain(idOf(1));
  });

  it("is with the account, or the account stays", async () => {
    await service.open();
    const s = await playing();
    await s.send(picture(1));
    const { remove } = service.pictures;
    service.pictures.remove = () => Promise.reject(new Error("down"));
    expect((await service.ask("DELETE", "/account", undefined, s.token)).status).toBe(500);
    expect((await service.ask("GET", "/account", undefined, s.token)).status).toBe(200);
    service.pictures.remove = remove;
    expect((await service.ask("DELETE", "/account", undefined, s.token)).status).toBe(204);
    expect(service.pictures.files.size).toBe(0);
  });

  it("is out of sight at once, even if the store cannot delete them yet", async () => {
    await service.open();
    const s = await playing();
    await s.send(picture(1));
    const { remove } = service.pictures;
    service.pictures.remove = () => Promise.reject(new Error("down"));
    expect((await s.flip(false)).status).toBe(500);
    expect(await s.view()).toEqual({ on: false, list: [] });
    expect((await s.see(1, s.token)).status).toBe(404);
    expect((await s.flip(true)).status).toBe(503);
    service.pictures.remove = remove;
    await service.sweep();
    expect(service.pictures.files.size).toBe(0);
    expect((await s.flip(true)).status).toBe(204);
  });

  const nothingLeft = (id: string): void => {
    expect(service.pictures.files.size).toBe(0);
    expect(service.database.dump()).not.toContain(`${id}/`);
  };

  it("is later for one that was replaced while the store could not delete", async () => {
    await service.open();
    const s = await playing();
    for (let n = 1; n <= PICTURES_PER_SESSION; n++) await s.send(picture(n, 50 + n));
    const { remove } = service.pictures;
    service.pictures.remove = () => Promise.reject(new Error("down"));
    expect((await s.send(picture(20, 90, { drop: idOf(5) }))).status).toBe(204);
    expect(service.pictures.files.size).toBe(PICTURES_PER_SESSION + 1);
    await service.sweep();
    expect(service.pictures.files.size).toBe(PICTURES_PER_SESSION + 1);
    service.pictures.remove = remove;
    await service.sweep();
    expect([...service.pictures.files.keys()]).not.toContain(`${s.id}/${idOf(5)}.jpg`);
    expect(ids(await s.view())).toHaveLength(PICTURES_PER_SESSION);
    expect(service.pictures.files.size).toBe(PICTURES_PER_SESSION);
  });

  it("includes files that no list knows of", async () => {
    await service.open();
    const s = await playing();
    await s.send(picture(1));
    const stray = `${s.id}/${idOf(7)}.jpg`;
    const other = `another/${idOf(7)}.jpg`;
    await service.pictures.put(stray, Buffer.from("x"));
    await service.pictures.put(other, Buffer.from("x"));
    expect((await s.flip(false)).status).toBe(204);
    expect([...service.pictures.files.keys()]).toEqual([other]);
    await service.pictures.put(stray, Buffer.from("x"));
    expect((await service.ask("DELETE", "/account", undefined, s.token)).status).toBe(204);
    expect([...service.pictures.files.keys()]).toEqual([other]);
  });

  it("includes one that arrives while the account is being deleted", async () => {
    await service.open();
    const s = await playing();
    await s.send(picture(1));
    const { remove } = service.pictures;
    let late: Reply | undefined;
    service.pictures.remove = async (keys) => {
      service.pictures.remove = remove;
      await remove.call(service.pictures, keys);
      late = await s.send(picture(2));
    };
    expect((await service.ask("DELETE", "/account", undefined, s.token)).status).toBe(204);
    // It was kept with the booking, which then went.
    expect(late!.status).toBe(204);
    nothingLeft(s.id);
  });

  it("includes one whose call ended after the file was written", async () => {
    await service.open();
    const s = await playing();
    const { put } = service.pictures;
    const { atomically } = service.database;
    service.pictures.put = async (key, data) => {
      await put.call(service.pictures, key, data);
      // As if the function had been stopped here: nothing more is written.
      service.database.atomically = () => Promise.reject(new Error("stopped"));
    };
    expect((await s.send(picture(1))).status).toBe(500);
    service.database.atomically = atomically;
    service.pictures.put = put;
    expect(service.pictures.files.size).toBe(1);
    // Not at once: another call could still be writing.
    await service.sweep();
    expect(service.pictures.files.size).toBe(1);
    service.time += 5 * 60_000;
    await service.sweep();
    nothingLeft(s.id);
  });

  it("is not forgotten when the lead has many newer bookings", async () => {
    await service.open();
    const s = await playing();
    await s.send(picture(1));
    await service.database.atomically((tx) => {
      const found = tx.bookings().find((b) => b.id === s.id)!;
      // Not a trial that was used up: that one stays anyway.
      const booking = { ...found, kind: "play", size: "full", state: "cancelled" } as const;
      tx.putBooking(booking);
      for (let n = 0; n < 25; n++) {
        const start = booking.start + (n + 1) * 1000;
        tx.putBooking({ ...booking, id: `newer-${n}`, code: `N${n}`, start, pictures: [] });
      }
    });
    await service.sweep();
    expect(ids(await s.view())).toEqual([1]);
    service.time += PICTURE_DAYS * DAY;
    await service.sweep();
    nothingLeft(s.id);
    await service.sweep();
    expect(service.database.dump()).not.toContain(s.id);
  });

  it("includes one from before they were switched off and on again", async () => {
    await service.open();
    const s = await playing();
    const { put } = service.pictures;
    service.pictures.put = async (key, data) => {
      service.pictures.put = put;
      expect((await s.flip(false)).status).toBe(204);
      expect((await s.flip(true)).status).toBe(204);
      await put.call(service.pictures, key, data);
    };
    expect(await s.send(picture(1))).toEqual({ status: 409, body: { error: "pictures-off" } });
    expect(await s.view()).toEqual({ on: true, list: [] });
    nothingLeft(s.id);
    expect((await s.send(picture(2))).status).toBe(204);
  });

  it("is also when the game server says so long after the end", async () => {
    await service.open();
    const s = await playing();
    await s.send(picture(1));
    service.time += HOUR + DAY;
    const store = accountPictures(service.url, SERVER_KEY)(s.code);
    const wrongKey = accountPictures(service.url, "wrong")(s.code);
    // "Not found" to a stranger is no "done".
    await expect(wrongKey.switch(false)).rejects.toThrow("404");
    expect(service.pictures.files.size).toBe(1);
    await store.switch(false);
    nothingLeft(s.id);
    // On again changes nothing any more, and is not tried for ever.
    await store.switch(true);
    s.token = await service.signIn(LEAD);
    expect((await s.view())?.on).toBe(false);
    expect((await service.ask("DELETE", "/account", undefined, s.token)).status).toBe(204);
    await expect(store.switch(false)).resolves.toBe(undefined);
  });
});

describe("the thank-you mail", () => {
  async function played() {
    await service.open();
    await service.asOperator("PUT", "/operator/settings", SETTINGS);
    const s = await playing();
    for (const n of [1, 2, 3]) await s.send(picture(n));
    service.time += HOUR;
    const thank = (more: object = {}, pictures = [idOf(1), idOf(3)]) =>
      service.asOperator("POST", "/operator/thanks", { booking: s.id, pictures, ...more });
    return { ...s, thank, before: service.mails.length };
  }

  it("goes with the chosen pictures, in the operator's words, once and by hand", async () => {
    const { thank, before, view } = await played();
    const { status, body: words } = await thank({ preview: true });
    expect(status).toBe(200);
    expect(words.body).toContain("Attached: 2 pictures");
    expect(words.body).toContain("Without your written yes we quote nothing.");
    expect(service.mails).toHaveLength(before);

    const sent = await thank({ subject: "Thanks!", body: `${words.body}\n\nSee you.` });
    expect(sent.status).toBe(200);
    expect(service.mails).toHaveLength(before + 1);
    const { address, mail } = service.mails.at(-1)!;
    expect(address).toBe(LEAD);
    expect(mail).toMatchObject({ subject: "Thanks!", replyTo: "reply@example.test" });
    expect(mail.text).toContain("See you.");
    expect(mail.attachments!.map(({ name, type }) => [name, type])).toEqual([
      ["couch-crawl-1.jpg", "image/jpeg"],
      ["couch-crawl-2.jpg", "image/jpeg"],
    ]);
    const [first, second] = mail.attachments!.map(({ data }) => data);
    expect(first!.equals(Buffer.from(jpeg([], undefined, 1)))).toBe(true);
    expect(second!.equals(Buffer.from(jpeg([], undefined, 3)))).toBe(true);
    expect((await view()).thanked).toBeDefined();
    expect((await view()).unsure).toBe(undefined);
    expect(await thank({ subject: "Again", body: "x" })).toEqual({
      status: 409,
      body: { error: "thanked" },
    });
  });

  it("is never sent by the clock", async () => {
    const { before } = await played();
    service.time += 5 * DAY;
    await service.sweep();
    expect(service.mails).toHaveLength(before);
  });

  it("is refused without pictures, words or a place for the answer", async () => {
    const { thank, before } = await played();
    const words = { subject: "a", body: "b" };
    const refused = async (more: object, pictures?: string[]) =>
      (await thank({ ...words, ...more }, pictures)).body.error;
    expect(await refused({}, [])).toBe("no-picture");
    expect(await refused({}, [idOf(9)])).toBe("no-picture");
    expect(await refused({ body: " " })).toBe("bad-request");
    expect(await refused({ subject: "x".repeat(200) })).toBe("bad-request");
    expect(await refused({ booking: "x" })).toBe("no-booking");
    await service.asOperator("PUT", "/operator/settings", { ...SETTINGS, replyTo: "" });
    expect(await refused({})).toBe("no-reply-address");
    expect(service.mails).toHaveLength(before);
  });

  it("can be tried again if it could not go", async () => {
    const { thank, before } = await played();
    service.mailDown = true;
    expect((await thank({ subject: "a", body: "b" })).body).toEqual({ error: "no-mail" });
    service.mailDown = false;
    expect((await thank({ subject: "a", body: "b" })).status).toBe(200);
    expect(service.mails).toHaveLength(before + 1);
    expect(service.mails.at(-1)!.address).not.toBe(OPERATOR);
  });

  it("can be tried again if a picture could not be read", async () => {
    const { thank, before } = await played();
    const { get } = service.pictures;
    service.pictures.get = () => Promise.reject(new Error("down"));
    expect((await thank({ subject: "a", body: "b" })).body).toEqual({ error: "no-mail" });
    service.pictures.get = get;
    expect((await thank({ subject: "a", body: "b" })).status).toBe(200);
    expect(service.mails).toHaveLength(before + 1);
  });

  it("does not go twice if the mail service took it without an answer", async () => {
    const { thank, before, view } = await played();
    service.mailSilent = true;
    const words = { subject: "a", body: "b" };
    expect(await thank(words)).toEqual({ status: 503, body: { error: "mail-unknown" } });
    service.mailSilent = false;
    expect(await view()).toMatchObject({ thanked: expect.any(String), unsure: true });
    expect((await thank(words)).body).toEqual({ error: "thanked" });
    expect(service.mails).toHaveLength(before + 1);
  });
});
