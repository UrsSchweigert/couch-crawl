import { describe, expect, it } from "vitest";
import { TouchSettings, dressPage, settingsIn } from "../src/touchSettings";

/** A browser's storage with nothing in it, or with this. */
function storage(kept?: string): { of: () => Storage; text: () => string | undefined } {
  let text = kept;
  const of = { getItem: () => text ?? null, setItem: (_: string, value: string) => (text = value) };
  return { of: () => of as unknown as Storage, text: () => text };
}

describe("the settings of the controls", () => {
  it("are usual at first, go round, and come back", () => {
    const device = storage();
    const settings = new TouchSettings(device.of);
    expect(settings.words("size")).toBe("usual");
    settings.next("size");
    settings.next("vibration");
    expect([settings.words("size"), settings.words("vibration")]).toEqual(["large", "off"]);
    const again = new TouchSettings(device.of);
    expect(again.words("size")).toBe("large");
    expect(again.usual("vibration")).toBe(false);
    again.next("size");
    again.next("size");
    expect(again.usual("size")).toBe(true);
  });

  it("take nothing that means nothing", () => {
    const usual = settingsIn(undefined);
    expect(Object.values(usual).every((step) => step === 0)).toBe(true);
    for (const text of ["", "nonsense", "null", "[]", "7", '{"size":9,"aim":"off","stick":-1}'])
      expect(settingsIn(text), text).toEqual(usual);
    expect(settingsIn('{"size":1,"gone":3}')).toEqual({ ...usual, size: 1 });
  });

  it("work where the browser keeps nothing", () => {
    const settings = new TouchSettings(() => {
      throw new Error("blocked");
    });
    settings.next("aim");
    expect(settings.words("aim")).toBe("off");
  });

  it("are on the page for the style sheet, now and after a change", () => {
    const settings = new TouchSettings(storage().of);
    const page = { dataset: {} as DOMStringMap };
    dressPage(settings, page);
    expect(page.dataset).toEqual({ size: "usual", place: "in-the-corners", text: "usual" });
    settings.next("place");
    settings.next("text");
    expect(page.dataset).toMatchObject({ place: "further-in", text: "larger" });
  });
});
