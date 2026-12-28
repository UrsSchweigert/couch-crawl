/** The words about feedback and testimonials, and that no page tells of what may follow one. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { beforeText, giftText, givenText } from "../src/account/feedback";
import { problemText } from "../src/account/words";
import type { Feedback } from "../src/operator/api";
import { discountLine } from "../src/operator/discounts";
import { shownAs, untoldText, useText } from "../src/operator/feedback";

const entry = (more: Partial<Feedback>): Feedback => ({
  ...{ id: "a", email: "lead@example.test", at: "2027-01-05T12:00:00Z", testimonial: "Fun." },
  ...more,
});

describe("the screen for feedback", () => {
  it("says nothing of a discount before a testimonial is sent", () => {
    const page = readFileSync(new URL("../account.html", import.meta.url), "utf8");
    const screen = /data-screen="feedback"[\s\S]*?<\/section>/.exec(page)![0];
    const privacy = /<p id="privacy-feedback">[\s\S]*?<\/p>/.exec(page)![0];
    const said = [screen, privacy, beforeText({}), beforeText({ sent: "2027-01-05T12:00:00Z" })];
    for (const reason of ["no-words", "not-played", "feedback-used", "feedback-full"]) {
      said.push(problemText(reason));
    }
    expect(said.join("\n")).not.toMatch(/discount|gift|reward|thank-you|%|percent/i);
    // Nobody has allowed anything by leaving the box alone.
    expect(/<input id="feedback-publish"[^>]*>/.exec(screen)![0]).not.toContain("checked");
  });

  it("says after one how much, for how long, and for whom", () => {
    expect(giftText({ percent: 20, months: 6 })).toContain("20% off every paid session");
    expect(giftText({ percent: 20, months: 6 })).toContain("for 6 months from today");
    expect(givenText("kim@example.test", "2027-07-05", true, true)).toMatch(
      /^kim@example.test gets the discount on paid sessions requested until 5 Jul 2027\./,
    );
    const other = (mailed: boolean) => givenText("jo@example.test", "2027-07-05", false, mailed);
    expect(other(true)).toContain("you can forward: we do not write to that address");
    expect(other(false)).toContain("could not mail you");
  });
});

describe("the operator's list", () => {
  it("says whether a testimonial may be used, and what to say beside it", () => {
    expect(useText(entry({}))).toMatch(/^Not to be published/);
    expect(useText(entry({}))).toContain("before their account page had told them of a discount");
    const allowed = useText(entry({ publish: true, knew: true }));
    expect(allowed).toMatch(/^May be published\. Written after they knew of the discount/);
    expect(allowed).toContain("say so beside it if you publish it");
    expect(allowed).toContain("Save a copy of this entry");
  });

  it("says what to tell a lead whose mail did not go out", () => {
    const untold = { email: "lead@example.test", to: "jo@example.test", until: "2027-07-05" };
    expect(untoldText(untold)).toContain("20% off for jo@example.test, until 5 Jul 2027.");
  });

  it("names people as they want it", () => {
    expect(shownAs(entry({ name: "Kim", company: "ACME" }))).toBe("Kim, ACME");
    expect(shownAs(entry({}))).toBe("no name given");
  });

  it("tells a thank-you from our own discounts", () => {
    const thanks = { email: "a@example.test", percent: 20, until: "2027-07-05", thanks: true as const }; // prettier-ignore
    expect(discountLine(thanks)).toBe("Thank-you for a testimonial: 20% off, until 5 Jul 2027");
  });
});
