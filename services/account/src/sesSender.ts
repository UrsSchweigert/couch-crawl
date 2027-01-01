/** The service's mails through Amazon SES, signed with the function's own role. */
import { randomBytes } from "node:crypto";
import { signedHeaders, type Credentials } from "../../game/src/ses";
import { MailRefused, type Mail, type MailSender } from "./mail";

export interface SesSenderOptions {
  region: string;
  /** Such as `Wickwardens <invite@example.test>`. */
  from: string;
  configurationSet: string;
  credentials: () => Credentials;
  fetch?: typeof fetch;
  now?: () => number;
}

/** Ten pictures are several megabytes. */
const RAW_MS = 20_000;
const SIMPLE_MS = 6000;

const base64Lines = (data: Buffer): string => data.toString("base64").replace(/.{76}/g, "$&\r\n");

/** A header of any characters, as encoded words of at most 75 characters (RFC 2047). */
export function headerText(text: string): string {
  const words: string[] = [];
  let part = "";
  for (const character of text.replace(/[\r\n]+/g, " ")) {
    if (Buffer.byteLength(part + character) > 45) {
      words.push(part);
      part = "";
    }
    part += character;
  }
  words.push(part);
  return words.map((word) => `=?UTF-8?B?${Buffer.from(word).toString("base64")}?=`).join("\r\n ");
}

/** A mail with files or headers of its own, as SES takes it raw. The addresses are checked before. */
export function rawMail(from: string, to: string, mail: Mail): string {
  const boundary = `part-${randomBytes(16).toString("hex")}`;
  return [
    `From: ${from}`,
    `To: ${to}`,
    ...(mail.replyTo ? [`Reply-To: ${mail.replyTo}`] : []),
    `Subject: ${headerText(mail.subject)}`,
    ...Object.entries(mail.headers ?? {}).map(([name, value]) => `${name}: ${value}`),
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(Buffer.from(mail.text)),
    ...(mail.attachments ?? []).flatMap(({ name, type, data }) => [
      `--${boundary}`,
      `Content-Type: ${type}; name="${name}"`,
      `Content-Disposition: attachment; filename="${name}"`,
      "Content-Transfer-Encoding: base64",
      "",
      base64Lines(data),
    ]),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

export function sesSender(options: SesSenderOptions): MailSender {
  const { region, from, configurationSet, credentials, now = Date.now } = options;
  const ask = options.fetch ?? ((input, init) => fetch(input, init));
  const url = new URL(`https://email.${region}.amazonaws.com/v2/email/outbound-emails`);
  const text = (data: string) => ({ Data: data, Charset: "UTF-8" });
  return {
    async send(address, mail) {
      const { attachments = [], replyTo, headers: own } = mail;
      const sender = mail.from ?? from;
      const raw = attachments.length > 0 || !!own;
      const body = JSON.stringify({
        FromEmailAddress: sender,
        Destination: { ToAddresses: [address] },
        ...(replyTo && !raw ? { ReplyToAddresses: [replyTo] } : {}),
        Content: raw
          ? { Raw: { Data: Buffer.from(rawMail(sender, address, mail)).toString("base64") } }
          : { Simple: { Subject: text(mail.subject), Body: { Text: text(mail.text) } } },
        ConfigurationSetName: configurationSet,
      });
      const date = new Date(now()).toISOString().replace(/[-:]|\.\d+/g, "");
      const headers = signedHeaders(url, body, date, region, credentials());
      const signal = AbortSignal.timeout(
        mail.within ?? (attachments.length > 0 ? RAW_MS : SIMPLE_MS),
      );
      const response = await ask(url, { method: "POST", headers, body, signal });
      if (response.ok) {
        // It has gone out, whatever becomes of the answer.
        const { MessageId: id } = (await response.json().catch(() => ({}))) as {
          MessageId?: unknown;
        };
        return typeof id === "string" ? `<${id}@${region}.amazonses.com>` : undefined;
      }
      // Only the kind of error: its message repeats the address.
      const kind = /^[A-Za-z]{1,60}/.exec(response.headers.get("x-amzn-errortype") ?? "")?.[0];
      console.error(`account: SES answered ${response.status} ${kind ?? ""}`.trim());
      throw new MailRefused("mail not sent");
    },
  };
}
