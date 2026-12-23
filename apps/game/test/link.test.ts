import { describe, expect, it } from "vitest";
import { codeIn } from "../src/link";
import { controlsPage } from "../src/phone";

describe("an invitation link", () => {
  it("gives its code, also mistyped in small letters or with what stood around it", () => {
    expect(codeIn("https://game.test/play/?code=ABCD2345")).toBe("ABCD2345");
    expect(codeIn("https://game.test/play/?code=%20abcd-2345).")).toBe("ABCD2345");
    expect(codeIn("https://game.test/play/?online")).toBeUndefined();
  });

  it("leads a team lead on a phone to their own booking, never to the page with the key", () => {
    expect(controlsPage("/admin/", "ABCD2345")).toBe("/admin/account.html?code=ABCD2345");
    expect(controlsPage("/admin/", undefined)).toBe("/admin/account.html");
  });
});
