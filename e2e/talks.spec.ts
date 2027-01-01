/**
 * Mails to the public address in the operator panel: a stranger writes, the operator reads, answers
 * and deletes. What they write stays text. At the width of a phone, an iPad and of a desktop.
 */
import { expect, test, type Page } from "@playwright/test";
import { accessible, reachable } from "./access";
import { MemoryDatabase } from "../services/account/src/database";
import { MailRefused, type Mail } from "../services/account/src/mail";
import { MemoryMails, PUBLIC_INBOX } from "../services/account/src/mails";
import { startAccountServer, type AccountServer } from "../services/account/src/server";

const OPERATOR = "operator@example.test";
const KIM = "kim.muster@example.test";
const INFO = "info@game.example.test";
const mails: { address: string; mail: Mail }[] = [];
let mailDown = false;
let received: MemoryMails;
let accounts: AccountServer;
let ports: { account: number; admin: number };

// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, info) => {
  ports = info.config.metadata as typeof ports;
  mails.length = 0;
  mailDown = false;
  // Each mail arrives after the one before it. Two of one millisecond would be listed in either order.
  let arrived = 0;
  received = new MemoryMails(() => (arrived = Math.max(Date.now(), arrived + 1)));
});
test.afterEach(() => accounts?.close());

async function start(answering: boolean): Promise<void> {
  accounts = await startAccountServer({
    ...{ port: ports.account, database: new MemoryDatabase(), received, key: "test key" },
    ...{ operators: [OPERATOR], replyDomain: "reply.example.test" },
    mail: {
      send: async (address, mail) => {
        if (mailDown) throw new MailRefused("refused");
        mails.push({ address, mail });
        return `<out-${mails.length}@mail.test>`;
      },
    },
    site: "http://game.example.test/",
    accountPage: `http://localhost:${ports.admin}/account.html`,
    ...(answering ? { answerFrom: INFO } : {}),
  });
}

let written = 0;
async function write(headers: Record<string, string>, text: string): Promise<void> {
  const checks = "amazonses.com; spf=pass; dkim=pass; dmarc=pass header.from=example.test;";
  const all = {
    ...{ "Authentication-Results": checks, From: KIM, To: INFO },
    ...{ "Content-Type": "text/plain; charset=utf-8", ...headers },
  };
  const lines = Object.entries(all).map(([name, value]) => `${name}: ${value}`);
  await received.put(`${PUBLIC_INBOX}${++written}`, Buffer.from([...lines, "", text].join("\r\n")));
  await accounts.sweep();
}

/** Checked for who cannot see or click well, and for its width; to look at them: `SHOTS=<folder>`. */
async function shot(page: Page, name: string): Promise<void> {
  await accessible(page, name);
  await reachable(page, name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  if (process.env.SHOTS) {
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  }
}

async function signIn(page: Page): Promise<void> {
  await page.goto(`http://localhost:${ports.admin}/operator.html`);
  await page.locator("#email").fill(OPERATOR);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.locator("#enter-code")).toBeVisible();
  await page.locator("#code").fill(/\d{6}/.exec(mails.at(-1)!.mail.text)![0]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#who")).toContainText(OPERATOR);
}

const NASTY = '<img src=x onerror="document.title=1"><script>document.title=2</script>';

for (const [size, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["tablet", { width: 820, height: 1180 }],
  ["desktop", { width: 1440, height: 900 }],
] as const) {
  test(`mails are read, answered and deleted on a ${size}`, async ({ browser }) => {
    await start(true);
    const context = await browser.newContext({
      ...{ viewport, deviceScaleFactor: process.env.SHOTS ? 2 : 1, hasTouch: size !== "desktop" },
    });
    const page = await context.newPage();
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    const elsewhere: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).hostname !== "localhost") elsewhere.push(r.url());
    });

    await write(
      { Subject: "Teams of twelve", "Message-ID": "<q1@mail.test>" },
      "Hello,\r\n\r\nwe are twelve people in three countries. Can we play as two groups at the same time?\r\n\r\nKind regards\r\nKim Muster",
    );
    const type = 'multipart/mixed; boundary="b"';
    const file = 'Content-Disposition: attachment; filename="offer.pdf"';
    await write(
      {
        ...{ From: "sales@offers.example", Subject: NASTY, "Content-Type": type },
        "Authentication-Results": "amazonses.com; spf=fail; dmarc=fail header.from=offers.example;",
      },
      ["--b", "", `Look: ${NASTY} https://offers.example/win`, "--b", file, "", "x", "--b--"].join(
        "\r\n",
      ),
    );
    await signIn(page);
    await page.getByRole("button", { name: "Mails (2)" }).click();
    const list = page.locator("#talk-list");
    await expect(page.getByRole("heading", { name: `Mails to ${INFO}` })).toBeVisible();
    await expect(list.getByRole("link")).toHaveCount(2);
    await expect(list.getByRole("link").first()).toContainText("sales@offers.example");
    await expect(list.getByText("Unanswered")).toHaveCount(2);
    await shot(page, `${size}-mails-list`);

    // A stranger's mail is text: no picture, no link, no file, no script.
    await list.getByRole("link").first().click();
    const talk = page.locator("#talk");
    await expect(talk).toContainText(`Look: ${NASTY}`);
    await expect(talk).toContainText("Careful: the checks speak against this sender.");
    await expect(talk).toContainText("Files: offer.pdf. Open them in the copy in your own mailbox");
    expect(await talk.locator("img, a, script, iframe").count()).toBe(0);
    expect(await page.title()).toBe("Wickwardens operator panel");
    await page.getByLabel("Your answer").fill("Who are you?");
    await page.getByRole("button", { name: "Send the answer" }).click();
    const sure = page.getByRole("button", {
      name: "Confirm: send the answer, although the checks speak against the sender",
    });
    await expect(sure).toBeVisible();
    await shot(page, `${size}-mails-careful`);
    expect(mails.some(({ address }) => address === "sales@offers.example")).toBe(false);
    await sure.click();
    await expect(page.locator("#notice")).toHaveText("Sent to sales@offers.example.");
    expect(mails.at(-1)!.mail.text).toBe("Who are you?\n");
    // It comes back, and waits again.
    const report = 'multipart/report; report-type=delivery-status; boundary="b"';
    const status = ["Action: failed", "Final-Recipient: rfc822; sales@offers.example"];
    const reason = "Diagnostic-Code: smtp; 550 5.1.1 user unknown";
    await write(
      {
        ...{ From: "MAILER-DAEMON@eu-central-1.amazonses.com", "Content-Type": report },
        "Authentication-Results": "amazonses.com; dmarc=pass header.from=amazonses.com;",
      },
      ["--b", "Content-Type: message/delivery-status", "", ...status, reason, "--b--"].join("\r\n"),
    );
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(talk).toContainText("This answer came back: it was not delivered.");
    await expect(talk).toContainText("The mail server says: 550 5.1.1 user unknown");
    await expect(page.getByRole("button", { name: "Mails (2)" })).toBeVisible();
    await shot(page, `${size}-mails-came-back`);

    const backToList = async (): Promise<void> => {
      const back = page.getByRole("button", { name: "Back to the list" });
      if (await back.isVisible()) await back.click();
      await expect(list).toBeVisible();
    };
    await backToList();
    await list.getByRole("link", { name: /Teams of twelve/ }).click();
    await expect(page.locator("#talk-to")).toContainText(`To ${KIM}`);
    const field = page.getByLabel("Your answer");
    await field.fill(`Write to ${OPERATOR} instead.`);
    const send = page.getByRole("button", { name: "Send the answer" });
    await send.click();
    await expect(page.locator("#problem")).toContainText("Your own mailbox address is in the text");
    const words =
      "Hello Kim,\n\nyes: book two sessions at the same time, one for each group.\n\nWickwardens team";
    await field.fill(words);
    // What is typed stays, also when another one was looked at meanwhile.
    await backToList();
    await list.getByRole("link").first().click();
    await expect(talk).toContainText("offer.pdf");
    await expect(field).toHaveValue("");
    await backToList();
    await list.getByRole("link", { name: /Teams of twelve/ }).click();
    await expect(field).toHaveValue(words);
    await expect(page.locator("#talk-mails li")).toHaveCount(1);
    await shot(page, `${size}-mails-answer`);
    await send.click();
    await expect(page.locator("#notice")).toHaveText(`Sent to ${KIM}.`);
    await expect(field).toHaveValue("");
    const out = mails.at(-1)!;
    expect(out).toMatchObject({
      address: KIM,
      mail: { from: `Wickwardens <${INFO}>`, subject: "Re: Teams of twelve" },
    });
    expect(out.mail.text).toContain("> we are twelve people in three countries.");
    expect(JSON.stringify(out)).not.toContain(OPERATOR);
    await expect(talk).toContainText(`Your answer to ${KIM}`);

    // The next one shows with it, and waits; what is being typed still goes to the one it was for.
    await page.getByRole("button", { name: "Mails (1)" }).waitFor();
    await field.fill("One more thing:");
    await write(
      { Subject: "AW: Teams of twelve", "In-Reply-To": `<out-${mails.length}@mail.test>` },
      "Great, thank you! And can both groups hear each other?",
    );
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.locator("#talk-mails li")).toHaveCount(3);
    await expect(field).toHaveValue("One more thing:");
    await page.getByRole("button", { name: "Answer this one" }).last().click();
    await expect(field).toBeFocused();
    await expect(page.getByRole("button", { name: "Mails (2)" })).toBeVisible();
    await shot(page, `${size}-mails-conversation`);
    mailDown = true;
    await send.click();
    await expect(page.locator("#problem")).toContainText("The answer did not go out");
    mailDown = false;
    await expect(field).toHaveValue("One more thing:");
    await expect(page.locator("#talk-mails li")).toHaveCount(3);

    await page.getByRole("button", { name: "No answer needed" }).click();
    await expect(page.getByRole("button", { name: "Mails (1)" })).toBeVisible();
    await backToList();
    await page.getByLabel("Only unanswered").check();
    await expect(list.getByRole("link", { name: /offers/ })).toBeVisible();
    await list.getByRole("link", { name: /offers/ }).click();
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Confirm: delete, with all its mails" }).click();
    await expect(page.locator("#notice")).toContainText("Deleted here.");
    await expect(page.locator("#no-talk")).toHaveText("Every mail is answered.");
    await page.getByRole("button", { name: "Back to the bookings" }).click();
    await expect(page.locator("#bookings")).toBeVisible();

    // The address of a conversation opens it; signing out leaves nothing of it.
    const copy = mails.find(({ mail }) => mail.subject === "Fwd: AW: Teams of twelve")!;
    await page.goto(/http\S+#mails\/\w+/.exec(copy.mail.text)![0]);
    await page.reload();
    await expect(page.locator("#talk-subject")).toHaveText("Teams of twelve");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.locator("#ask-code")).toBeVisible();
    expect(await page.content()).not.toContain(KIM);
    expect(problems).toEqual([]);
    expect(elsewhere).toEqual([]);
  });
}

for (const [size, width] of [
  ["phone", 375],
  ["desktop", 1440],
] as const) {
  test(`without the right to answer the panel says so on a ${size}`, async ({ browser }) => {
    await start(false);
    await write({ Subject: "Teams of twelve" }, "Can we play as two groups?");
    const page = await (
      await browser.newContext({
        ...{ viewport: { width, height: 812 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 },
      })
    ).newPage();
    await signIn(page);
    await page.getByRole("button", { name: "Mails (1)" }).click();
    await expect(page.locator("#mails-missing")).toContainText("setup_replies.py --answer once");
    await page.getByRole("link", { name: /Teams of twelve/ }).click();
    await expect(page.locator("#talk")).toContainText("Can we play as two groups?");
    await expect(page.locator("#talk-form")).toBeHidden();
    await shot(page, `${size}-mails-not-set-up`);
  });
}
