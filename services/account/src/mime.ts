/**
 * Reads a received mail as text. Everything in it is a stranger's: nothing is run, followed or
 * loaded, HTML is only stripped to its words, files are named and not opened, and all of it has
 * limits. What is broken gives less text, never an error.
 */
import { MAX_MAIL_TEXT } from "./limits";

export interface ReadMail {
  /** All values of a header, by its name in small letters, the newest first. */
  header(name: string): string[];
  /** The address in From, unchecked; empty if there is none. */
  from: string;
  subject: string;
  text: string;
  /** The text was longer. */
  cut: boolean;
  /** Names of the attached files. */
  files: string[];
}

const MAX_PARTS = 60;
const MAX_DEPTH = 6;
/** Of one part, before it is decoded. */
const MAX_PART = 400_000;
const MAX_FILES = 10;
const MAX_NAME = 80;
const MAX_SUBJECT = 150;
const MAX_HEADERS = 64 * 1024;

type Headers = Map<string, string[]>;

/** A part of a mail as Latin-1, a character for each byte, with "\n" at the ends of lines. */
function split(part: string): [Headers, body: string] {
  const headers: Headers = new Map();
  const end = part.startsWith("\n") ? 0 : part.indexOf("\n\n");
  const head = part.slice(0, Math.min(end < 0 ? part.length : end, MAX_HEADERS));
  for (const line of head.replace(/\n[ \t]/g, " ").split("\n")) {
    const colon = line.indexOf(":");
    if (colon < 1) continue;
    const name = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    headers.set(name, [...(headers.get(name) ?? []), value].slice(0, 50));
  }
  return [headers, end < 0 ? "" : part.slice(end === 0 ? 1 : end + 2)];
}

function inCharset(bytes: Buffer, charset: string): string {
  try {
    return new TextDecoder(/^(us-)?ascii$/i.test(charset) ? "utf-8" : charset).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

const unquote = (text: string): Buffer =>
  Buffer.from(
    text.replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
    "latin1",
  );

/** Without what is not to be seen or changes how the rest is seen, such as reversed writing. */
export const plainText = (text: string): string =>
  // Letters that stand for nothing, but for those that hold an emoji or a Persian word together.
  text.replace(/\r\n?/g, "\n").replace(/[^\P{C}\n\t\u200c\u200d]/gu, "");

const oneLine = (text: string, most: number): string =>
  plainText(text.replace(/\s+/g, " ").slice(0, most)).trim();

/** A header's words, with those written as `=?utf-8?B?...?=` (RFC 2047). */
export function headerWords(value: string): string {
  const words = value.slice(0, 4000).replace(/\?=\s+=\?/g, "?==?");
  let result = "";
  let last = 0;
  /** Bytes of neighbours in one charset: some programs cut a letter in two. */
  let waiting: { charset: string; bytes: Buffer[] } | undefined;
  const flush = (): void => {
    if (waiting) result += inCharset(Buffer.concat(waiting.bytes), waiting.charset);
    waiting = undefined;
  };
  for (const match of words.matchAll(
    /=\?([\w.:-]{1,40})(?:\*[\w-]{1,20})?\?([bq])\?([^?\s]*)\?=/gi,
  )) {
    const [whole, charset = "", encoding = "", data = ""] = match;
    if (match.index > last) {
      flush();
      result += inCharset(Buffer.from(words.slice(last, match.index), "latin1"), "utf-8");
    }
    const bytes = /b/i.test(encoding)
      ? Buffer.from(data, "base64")
      : unquote(data.replace(/_/g, " "));
    if (waiting?.charset !== charset) flush();
    waiting ??= { charset, bytes: [] };
    waiting.bytes.push(bytes);
    last = match.index + whole.length;
  }
  flush();
  return result + inCharset(Buffer.from(words.slice(last), "latin1"), "utf-8");
}

/** `name` of a header such as `text/plain; charset="utf-8"`; `words`: with its letters read. */
function parameter(value: string, name: string, words = false): string | undefined {
  const text = value.slice(0, 2000);
  // `name*0=`: cut in pieces, of which the first is enough here.
  const found = new RegExp(`;\\s*${name}(\\*?)(?:0(\\*?))?\\s*=\\s*("[^"]*"|[^;\\s]*)`, "i").exec(
    text,
  );
  if (!found) return undefined;
  const given = found[3]!.replace(/^"|"$/g, "");
  const extended = /^([\w-]*)'[^']*'(.*)$/.exec(given);
  if ((!found[1] && !found[2]) || !extended) return words ? headerWords(given) : given;
  return inCharset(unquote(extended[2]!.replace(/%/g, "=")), extended[1] || "utf-8");
}

const ENTITIES: Record<string, string> = {
  ...{ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", euro: "€", shy: "" },
  ...{ auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß" },
  ...{ eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", hellip: "…", ndash: "–", mdash: "—" },
  ...{ lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bdquo: "„", bull: "•", copy: "©" },
};
const entity = (whole: string, name: string): string => {
  if (!name.startsWith("#")) return ENTITIES[name] ?? whole;
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
};

/** The words of a page, for a mail without a text part. The result is text, never markup. */
export function wordsOfHtml(html: string): string {
  // Of the same length, unlike with toLowerCase().
  const small = html.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  let text = "";
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    // Line ends mean nothing in HTML.
    text += html.slice(at, open < 0 ? undefined : open).replace(/\s+/g, " ");
    if (open < 0) break;
    const end = html.startsWith("<!--", open) ? "-->" : ">";
    const close = html.indexOf(end, open);
    if (close < 0) break;
    const tag = /^<(\/?[a-z][a-z0-9]*)/.exec(small.slice(open, open + 20))?.[1] ?? "";
    at = close + end.length;
    if (tag === "style" || tag === "script" || tag === "head" || tag === "title") {
      const after = small.indexOf(`</${tag}`, at);
      if (after < 0) break;
      at = after;
    } else if (/^(br|\/p|\/div|\/tr|\/li|\/h[1-6]|\/blockquote|hr)$/.test(tag)) text += "\n";
    else if (tag === "/td") text += " ";
  }
  return text
    .replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,8});/gi, entity)
    .split("\n")
    .map((line) => line.trim())
    .join("\n");
}

/** What a mail server says about a mail of ours that it did not deliver (RFC 3464). */
export interface Report {
  /** Every Message-ID in it: that of the mail it is about is among them. */
  ids: string[];
  /** Whom that was for, in small letters. */
  recipients: string[];
  /** Such as `5.1.1`; empty if it gave none. */
  status: string;
  /** The words of whichever server refused it, if it gave any: a stranger's, as all in a mail. */
  why: string;
}

const MAX_REPORT = 200_000;
const MAX_WHY = 300;

/**
 * Who wrote it is for the caller to find out. Nothing if it is no such report, or says that the mail
 * is only late or has arrived.
 */
export function readReport(raw: Buffer): Report | undefined {
  const text = raw.toString("latin1", 0, MAX_REPORT).replace(/\r\n/g, "\n");
  const [headers, body] = split(text);
  const type = headers.get("content-type")?.[0] ?? "";
  if (!/^multipart\/report\b.*\bdelivery-status\b/i.test(type)) return undefined;
  const lines = body.replace(/\n[ \t]+/g, " ").split("\n");
  const all = (name: RegExp): string[] =>
    lines.flatMap((line) => {
      const colon = line.indexOf(":");
      return colon > 0 && name.test(line.slice(0, colon)) ? [line.slice(colon + 1).trim()] : [];
    });
  if (!all(/^action$/i).some((action) => /^failed\b/i.test(action))) return undefined;
  // `rfc822; kim@example.test`, and `smtp; 550 5.1.1 user unknown`.
  const value = (field: string): string => field.slice(field.indexOf(";") + 1).trim();
  return {
    ids: all(/^(original-)?message-id$/i).slice(0, 20),
    recipients: all(/^(final|original)-recipient$/i)
      .slice(0, 20)
      .map((field) => value(field).replace(/^<|>$/g, "").toLowerCase()),
    status: /^[245]\.\d{1,3}\.\d{1,3}\b/.exec(all(/^status$/i)[0] ?? "")?.[0] ?? "",
    why: oneLine(headerWords(value(all(/^diagnostic-code$/i)[0] ?? "")), MAX_WHY),
  };
}

export function readMail(raw: Buffer): ReadMail {
  const [headers, body] = split(raw.toString("latin1").replace(/\r\n/g, "\n"));
  const texts: string[] = [];
  const pages: string[] = [];
  const files: string[] = [];
  let parts = 0;

  function walk(own: Headers, content: string, depth: number): void {
    if (++parts > MAX_PARTS || depth > MAX_DEPTH) return;
    const type = own.get("content-type")?.[0] ?? "text/plain";
    const kind = /^[\w.+-]+\/[\w.+-]+/.exec(type)?.[0].toLowerCase() ?? "text/plain";
    if (kind.startsWith("multipart/")) {
      const boundary = parameter(type, "boundary");
      if (!boundary) return;
      const pieces = `\n${content}`.split(`\n--${boundary}`);
      for (const piece of pieces.slice(1, MAX_PARTS)) {
        // After the last one: `--`.
        if (piece.startsWith("--")) break;
        walk(...split(piece.slice(piece.indexOf("\n") + 1)), depth + 1);
      }
      return;
    }
    const disposition = own.get("content-disposition")?.[0] ?? "";
    const name = parameter(disposition, "filename", true) ?? parameter(type, "name", true);
    const isText = kind === "text/plain" || kind === "text/html";
    if (!isText || name !== undefined || /^attachment/i.test(disposition)) {
      if (files.length < MAX_FILES) files.push(oneLine(name ?? kind, MAX_NAME));
      return;
    }
    const encoding = own.get("content-transfer-encoding")?.[0]?.toLowerCase() ?? "";
    const some = content.slice(0, MAX_PART);
    const bytes = encoding.includes("base64")
      ? Buffer.from(some, "base64")
      : encoding.includes("quoted-printable")
        ? unquote(some.replace(/=[ \t]*\n/g, ""))
        : Buffer.from(some, "latin1");
    const text = inCharset(bytes, parameter(type, "charset") ?? "utf-8");
    (kind === "text/html" ? pages : texts).push(text);
  }
  walk(headers, body, 0);

  const written = texts.join("\n\n");
  const words = written.trim() ? written : pages.map(wordsOfHtml).join("\n\n");
  const text = plainText(words)
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
  const sender = headers.get("from")?.[0]?.slice(0, 1000) ?? "";
  return {
    header: (name) => headers.get(name) ?? [],
    from: /<([^<>\s]*)>[^<>]*$/.exec(sender)?.[1] ?? sender.trim(),
    subject: oneLine(headerWords(headers.get("subject")?.[0] ?? ""), MAX_SUBJECT),
    text: plainText(text.slice(0, MAX_MAIL_TEXT)),
    cut: text.length > MAX_MAIL_TEXT,
    files,
  };
}
