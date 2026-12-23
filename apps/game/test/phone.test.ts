import { describe, expect, it } from "vitest";
import { type Device, isPhone, mailWith } from "../src/phone";

const laptop: Device = {
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  mobile: false,
  finePointer: true,
  coarsePointer: false,
  shortSide: 864,
};
const iphone: Device = {
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1",
  mobile: undefined,
  finePointer: false,
  coarsePointer: true,
  shortSide: 393,
};
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15";
const android = (model: string): string =>
  `Mozilla/5.0 (Linux; Android 15; ${model}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0`;

describe("isPhone", () => {
  it.each<[string, Device]>([
    ["an iPhone", iphone],
    ["an iPhone asking for desktop pages", { ...iphone, userAgent: MAC }],
    ["an Android phone", { ...iphone, userAgent: `${android("K")} Mobile Safari/537.36` }],
    ["a phone with a pen", { ...iphone, mobile: true, userAgent: "", finePointer: true }],
  ])("%s is a phone", (_, device) => expect(isPhone(device)).toBe(true));

  it.each<[string, Device]>([
    ["a laptop", laptop],
    ["a laptop with a touch screen", { ...laptop, coarsePointer: true }],
    ["a detached 2-in-1", { ...laptop, coarsePointer: true, finePointer: false, shortSide: 720 }],
    ["a small remote desktop", { ...laptop, shortSide: 480 }],
    ["a small remote desktop with touch", { ...laptop, coarsePointer: true, shortSide: 480 }],
    ["no known pointer", { ...laptop, finePointer: false, shortSide: 480 }],
    ["an iPad", { ...iphone, userAgent: MAC, shortSide: 744 }],
    [
      "an Android tablet",
      {
        ...iphone,
        mobile: false,
        userAgent: `${android("SM-X710")} Safari/537.36`,
        shortSide: 753,
      },
    ],
  ])("%s is not", (_, device) => expect(isPhone(device)).toBe(false));
});

it("puts the whole link in the mail", () => {
  const link = "https://example.test/?code=ABC&floor=2";
  expect(new URLSearchParams(mailWith(link).split("?")[1]).get("body")).toBe(link);
});
