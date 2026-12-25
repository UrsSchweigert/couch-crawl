import { personalLink } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { NEW_SITE } from "../../admin/src/config";
import { LINK_HOST, codeOf, mayOpen } from "../src/links";

const SITE = `https://${LINK_HOST}/play/`;

describe("a link that opened the app", () => {
  it("is at the site's address", () => expect(LINK_HOST).toBe(NEW_SITE));

  it("gives the code of a session, from the mail to the lead and from an invitation", () => {
    expect(codeOf(`${SITE}?code=ABCDEFGH`)).toBe("ABCDEFGH");
    expect(codeOf(personalLink(SITE, "ABCDEFGH", "x".repeat(40), "Anna Berg"))).toBe("ABCDEFGH");
  });

  it.each([
    `https://${LINK_HOST}/admin/account.html`,
    `https://${LINK_HOST}/admin/account.html?code=ABCDEFGH`,
    `https://${LINK_HOST}/`,
    SITE,
    `${SITE}?code=%3Cb%3E`,
    `http://${LINK_HOST}/play/?code=ABCDEFGH`,
    `https://${LINK_HOST}.example.com/play/?code=ABCDEFGH`,
    "https://example.com/play/?code=ABCDEFGH",
    "nonsense",
  ])("is nothing to the app: %s", (link) => expect(codeOf(link)).toBeUndefined());
});

describe("a link in the app", () => {
  for (const here of ["https://localhost/", "capacitor://localhost/index.html?session=a"]) {
    it(`leads nowhere but to a mail and the app's own page, at ${here}`, () => {
      expect(mayOpen("mailto:?subject=Hi", here)).toBe(true);
      expect(mayOpen("index.html?session=b", here)).toBe(true);
      for (const link of [
        "account.html",
        "/admin/account.html",
        "https://wickwardens.com/",
        "https://wickwardens.com/admin/account.html",
        "https://derschweigert.de/impressum",
        "https://checkout.example.com/pay",
        "http://localhost:5174/index.html",
        "javascript:alert(1)",
        "blob:https://localhost/x",
        "tel:123",
        "intent://pay",
      ]) {
        expect(mayOpen(link, here), link).toBe(false);
      }
    });
  }
});
