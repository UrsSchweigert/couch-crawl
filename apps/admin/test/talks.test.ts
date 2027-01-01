import { describe, expect, it } from "vitest";
import type { TalkMail } from "../src/operator/api";
import {
  cautions,
  droppedText,
  fromText,
  inMails,
  missingText,
  newestOf,
  talkIn,
} from "../src/operator/talks";

const mail = (more: Partial<TalkMail> = {}): TalkMail => ({
  ...{ id: "1", at: "2027-01-05T12:00:00Z", with: "kim@example.test", ours: false },
  ...{ files: [], forwarded: true, text: "Hello", ...more },
});

describe("mails to the public address", () => {
  it("are found by the address of the page, and by nothing else", () => {
    expect(talkIn("#mails/0123456789abcdef")).toBe("0123456789abcdef");
    expect(inMails("#mails")).toBe(true);
    for (const hash of ["", "#mails/", "#mails/../bookings", "#mailsx", "#reports"]) {
      expect(inMails(hash), hash).toBe(false);
    }
  });

  it("say what is missing, and nothing once all is there", () => {
    const state = { address: "info@x.test", receiving: true, answering: true };
    expect(missingText(state)).toBe("");
    expect(missingText({ ...state, answering: false })).toContain("setup_replies.py --answer once");
    const deaf = missingText({ ...state, receiving: false, answering: false });
    expect(deaf).toContain("Mails to info@x.test do not arrive here yet");
  });

  it("carry what has to be known before they are believed", () => {
    expect(cautions(mail(), mail())).toEqual([]);
    const odd = mail({ with: "", doubt: "fails", forwarded: false, files: ["a.pdf", "b.exe"] });
    expect(cautions(odd, mail())).toEqual([
      "It came without a usable address, so it cannot be answered.",
      "Careful: the checks speak against this sender.",
      "Not from the address that began this.",
      "The copy is not in your own mailbox yet.",
      "Files: a.pdf, b.exe. Open them in the copy in your own mailbox.",
    ]);
    expect(cautions(mail({ doubt: "unproven" }), mail())).toHaveLength(1);
    const ours = mail({ ours: true, forwarded: false });
    expect(cautions(ours, mail())).toEqual([]);
    expect(cautions({ ...ours, unsure: true }, mail())).toHaveLength(1);
  });

  it("are answered by the newest that is not ours, unless another is chosen", () => {
    const mails = [mail(), mail({ id: "2" }), mail({ id: "3", ours: true })];
    expect(newestOf(mails)?.id).toBe("2");
    expect(newestOf([])).toBeUndefined();
    expect(newestOf([...mails, mail({ id: "4", auto: true })])?.id).toBe("2");
    expect(newestOf([mail({ id: "4", auto: true })])?.id).toBe("4");
  });

  it("say what came back and what a program wrote", () => {
    const back = mail({ ours: true, returned: true, unsure: true, why: "550 user unknown" });
    expect(cautions(back, mail())).toEqual([
      "This answer came back: it was not delivered.",
      "The mail server says: 550 user unknown",
    ]);
    expect(cautions(mail({ auto: true }), mail())).toEqual(["An automatic answer."]);
  });

  it("say what goes out with an answer", () => {
    expect(fromText("info@x.test")).toContain("with the mail it answers quoted below");
    for (const doubt of ["fails", "unproven"] as const) {
      expect(fromText("info@x.test", doubt)).toContain("The mail and its subject are left out");
    }
    expect(fromText("info@x.test", "unproven")).not.toContain("speak against");
  });

  it("say once some went for lack of room", () => {
    expect(droppedText({})).toBe("");
    const at = "2027-01-05T12:00:00Z";
    expect(droppedText({ dropped: { n: 1, at } })).toMatch(/^1 conversation was deleted .* 5 Jan/);
    expect(droppedText({ dropped: { n: 12, at } })).toMatch(/^12 conversations were deleted/);
  });
});
