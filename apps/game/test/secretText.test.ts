import { describe, expect, it } from "vitest";
import { speak } from "../src/language";
import { ARRIVAL_MS, SECRET_WORDS, SecretNews } from "../src/secretText";

describe("the news of a secret", () => {
  it("is not told again when the lead takes an earlier run up again", () => {
    const news = new SecretNews();
    news.line(4, 0b101, 1, false, 0, false, 7);
    news.line(0, 0, 0, false, 10_000, false, 8);
    expect(news.line(4, 0b101, 1, false, 20_000, false, 7)).not.toContain("Secret found");
  });

  it("is told when one is found", () => {
    const news = new SecretNews();
    news.line(2, 0, 0, true, 0, false, 7);
    expect(news.line(2, 0b10, 0, false, 10_000, false, 7)).toBe(
      "Secret found, 1 of 3: Old Clapper grows weaker",
    );
  });

  it("names the last boss once that of the place is beaten, and speaks German", () => {
    speak("de");
    const news = new SecretNews();
    news.line(5, 0b111, 2, true, 0, false, 7);
    expect(news.line(5, 0b10111, 2, false, 10_000, false, 7)).toBe(
      "Geheimnis gefunden, 4 von 9: der Lantern King wird schwächer",
    );
    speak("en");
  });

  it("points to the map once that gives the place away, and only once", () => {
    const news = new SecretNews();
    news.line(2, 0, 0, true, 0, false, 7);
    expect(news.line(2, 0, 0, true, 300_000, true, 7)).toBe(SECRET_WORDS.map);
    expect(news.line(2, 0, 0, true, 300_000 + ARRIVAL_MS, true, 7)).toContain("Secrets found: 0");
  });
});
