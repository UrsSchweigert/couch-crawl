import { describe, expect, it } from "vitest";
import { type Device, isPhone, isTablet, mailWith } from "../src/phone";

const laptop: Device = {
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  mobile: false,
  touchPoints: 0,
  finePointer: true,
  coarsePointer: false,
  shortSide: 864,
};
const iphone: Device = {
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1",
  mobile: undefined,
  touchPoints: 5,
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

describe("isTablet", () => {
  const ipad: Device = { ...iphone, userAgent: MAC, shortSide: 820 };
  const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36";
  it.each<[string, Device]>([
    ["an iPad", ipad],
    ["an iPad with a trackpad", { ...ipad, finePointer: true }],
    [
      "an iPad asking for mobile pages",
      { ...ipad, userAgent: "Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X)" },
    ],
    ["an Android tablet", { ...ipad, userAgent: `${android("SM-X710")} Safari/537.36` }],
  ])("%s is a tablet", (_, device) => expect(isTablet(device)).toBe(true));

  it.each<[string, Device]>([
    ["a phone", iphone],
    ["an iPhone asking for desktop pages", { ...iphone, userAgent: MAC }],
    ["a laptop", laptop],
    ["a Mac", { ...laptop, userAgent: MAC }],
    ["a Linux laptop with a touch screen", { ...ipad, userAgent: LINUX }],
    ["a detached 2-in-1", { ...laptop, touchPoints: 10, coarsePointer: true, finePointer: false }],
  ])("%s is not", (_, device) => expect(isTablet(device)).toBe(false));
});

it("puts the whole link in the mail", () => {
  const link = "https://example.test/?code=ABC&floor=2";
  expect(new URLSearchParams(mailWith(link).split("?")[1]).get("body")).toBe(link);
});
