import { describe, expect, it } from "vitest";
import { headerWords, readMail, wordsOfHtml } from "../src/mime";

const mail = (...lines: string[]): Buffer => Buffer.from(lines.join("\r\n"));

describe("a received mail", () => {
  it("is read as text, with its files named", () => {
    const read = readMail(
      mail(
        "X-SES-Virus-Verdict: PASS",
        'From: "Lead, Anna" <Anna@example.test>',
        "Subject: =?utf-8?B?R3LDvMOf?=",
        " =?utf-8?Q?e_an_alle?=",
        'Content-Type: multipart/mixed; boundary="a b"',
        "",
        "To be ignored",
        "--a b",
        "Content-Type: multipart/alternative; boundary=in",
        "",
        "--in",
        "Content-Type: text/plain; charset=iso-8859-1",
        "Content-Transfer-Encoding: quoted-printable",
        "",
        "Sch=F6nen Tag, wir kommen =",
        "alle.",
        "--in",
        "Content-Type: text/html; charset=utf-8",
        "",
        "<p>Not this one</p>",
        "--in--",
        "--a b",
        "Content-Type: application/pdf",
        "Content-Disposition: attachment; filename*=utf-8''Bestell%C3%BCng.pdf",
        "Content-Transfer-Encoding: base64",
        "",
        "JVBERi0=",
        "--a b--",
        "after",
      ),
    );
    expect(read).toMatchObject({
      from: "Anna@example.test",
      subject: "Grüße an alle",
      text: "Schönen Tag, wir kommen alle.",
      files: ["Bestellüng.pdf"],
      cut: false,
    });
    expect(read.header("x-ses-virus-verdict")).toEqual(["PASS"]);
  });

  it("gives the words of HTML where there is no text, and nothing that runs or loads", () => {
    const html =
      "<html><head><title>T</title><style>p{color:red}</style></head><body><!-- > hidden -->" +
      "<p>Hello&nbsp;<b>you</b> &amp; all &lt;b&gt;</p>\n<script>alert(1)</script>" +
      '<img src="https://evil.example/x.png" onerror="alert(2)"><div>Second&#x21; line</div></body>';
    expect(readMail(mail("Content-Type: text/html", "", html)).text).toBe(
      "Hello you & all <b>\nSecond! line",
    );
    expect(wordsOfHtml("a <b")).toBe("a");
    expect(wordsOfHtml("<!-- never closed")).toBe("");
  });

  it("loses letters that hide or turn round what is written", () => {
    const { text, subject } = readMail(
      mail("Subject: a\u202Eb\u0007c", "", "one\u202E two\u0000\u200b 👩‍🚀\tthree"),
    );
    expect(subject).toBe("abc");
    expect(text).toBe("one two 👩‍🚀\tthree");
  });

  it("is cut where it is too long", () => {
    const read = readMail(mail("", "x".repeat(50_000)));
    expect(read.text).toHaveLength(20_000);
    expect(read.cut).toBe(true);
  });

  it("joins a letter that was cut in two", () => {
    expect(headerWords("=?utf-8?B?w7w=?= =?utf-8?B?w7w=?=")).toBe("üü");
    expect(headerWords("=?utf-8?B?ww==?= =?utf-8?B?vA==?=")).toBe("ü");
    expect(headerWords("=?no-such-set?Q?abc?= plain")).toBe("abc plain");
  });

  it("does not fail or take long, whatever is in it", () => {
    const deep = Array.from(
      { length: 50 },
      (_, i) => `Content-Type: multipart/mixed; boundary=b${i}\n\n--b${i}\n`,
    ).join("");
    const long = 1_000_000;
    const nasty = [
      "",
      "\n",
      ":\n:\n",
      "Content-Type: multipart/mixed\n\n--\n",
      "Content-Type: multipart/mixed; boundary=\n\n--\n--\n",
      `${deep}text`,
      `Content-Type: multipart/mixed; boundary=x\n\n${"--x\n\n".repeat(long / 5)}`,
      `Content-Type: text/html\n\n${"<style>".repeat(long / 7)}`,
      `Content-Type: text/html\n\n${"&nbsp;".repeat(long / 6)}`,
      `Content-Type: text/html\n\n${"<!--".repeat(long / 4)}`,
      `Content-Type: text/html\n\n${"<".repeat(long)}`,
      `Content-Transfer-Encoding: quoted-printable\n\n${"= ".repeat(long / 2)}`,
      `Content-Transfer-Encoding: quoted-printable\n\n${" ".repeat(long)}`,
      `Subject: ${"=?utf-8?Q?".repeat(long / 10)}\n\n`,
      `From: ${"<".repeat(long)}\n\n`,
      `Content-Type: text/plain; ${"name ".repeat(long / 5)}\n\n`,
      `${"a:\n".repeat(long / 3)}\n`,
      `Content-Type: text/html\n\n&#99999999;&#xffffff;&#0;&#55296;`,
    ];
    const began = performance.now();
    for (const raw of nasty) {
      expect(readMail(Buffer.from(raw)).text.length).toBeLessThanOrEqual(20_000);
    }
    expect(performance.now() - began).toBeLessThan(5000);
  });
});
