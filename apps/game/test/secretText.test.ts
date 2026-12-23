import { describe, expect, it } from "vitest";
import { SecretNews } from "../src/secretText";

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
    expect(news.line(2, 0b10, 0, false, 10_000, false, 7)).toContain("Secret found");
  });
});
