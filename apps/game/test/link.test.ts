import { describe, expect, it } from "vitest";
import { codeIn, playersLink, seatIn } from "../src/link";
import { controlsPage } from "../src/phone";

describe("an invitation link", () => {
  it("gives its code, also mistyped in small letters or with what stood around it", () => {
    expect(codeIn("https://game.test/play/?code=ABCD2345")).toBe("ABCD2345");
    expect(codeIn("https://game.test/play/?code=%20abcd-2345).")).toBe("ABCD2345");
    expect(codeIn("https://game.test/play/?online")).toBeUndefined();
  });

  it("gives the seat and the name of a personal one, and neither with what is passed on", () => {
    const link = "https://game.test/play/?code=ABCD2345#seat=abc_-9&name=Anna+Berg";
    expect(seatIn(link)).toEqual({ seat: "abc_-9", name: "Anna Berg" });
    expect(codeIn(link)).toBe("ABCD2345");
    expect(playersLink(link)).toBe("https://game.test/play/?code=ABCD2345");
    // Nor are the frame times that somebody has asked for.
    expect(playersLink("https://game.test/play/?figures&code=ABCD2345#host=k")).toBe(
      "https://game.test/play/?code=ABCD2345",
    );
    // The name is only a suggestion, and cleaned like any other.
    expect(seatIn("https://game.test/?code=A#seat=x&name=%3Cb%3EAnna")!.name).toBe("bAnna");
    expect(seatIn("https://game.test/?code=A#seat=x")).toEqual({ seat: "x", name: "" });
    expect(seatIn("https://game.test/?code=A#host=k")).toBeUndefined();
    expect(seatIn("https://game.test/?code=A#host=k&seat=x")).toBeUndefined();
    expect(seatIn("https://game.test/?code=A")).toBeUndefined();
  });

  it("leads a team lead on a phone to their own booking, never to the page with the key", () => {
    expect(controlsPage("/admin/", "ABCD2345")).toBe("/admin/account.html?code=ABCD2345");
    expect(controlsPage("/admin/", undefined)).toBe("/admin/account.html");
  });
});
