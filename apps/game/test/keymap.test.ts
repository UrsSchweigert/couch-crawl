import { afterEach, describe, expect, it } from "vitest";
import { HeroClass } from "@couch-crawl/protocol";
import { classGuide } from "../src/classGuide";
import { hudSlots } from "../src/hudState";
import { ACTIONS, KeyMap, canBeKey, keyMap, say, type KeyAction } from "../src/keymap";
import { nearLine } from "../src/shrineText";
import { gathering, stairsSign } from "../src/stairs";
import { SKILL_TEXT, STEP_TEXT, TIP_TEXT } from "../src/storyText";
import { VILLAGE_TALK } from "../src/villageText";

afterEach(() => {
  keyMap.reset();
  keyMap.place = "local";
});

describe("the keys", () => {
  it("are different for everything that can be done at the same time", () => {
    for (const place of ["local", "session"] as const) {
      const map = new KeyMap();
      map.place = place;
      const codes = map.actions.flatMap((action) => map.codes(action));
      expect(new Set(codes).size).toBe(codes.length);
      expect(codes.every(canBeKey)).toBe(true);
      for (const action of map.actions)
        for (const code of map.codes(action)) expect(map.actionOf(code)).toBe(action);
    }
  });

  it("can all be changed, and all come back with one call", () => {
    const map = new KeyMap();
    const free = [..."CIJKOPUYZ"].map((letter) => `Key${letter}`);
    const pad = Array.from({ length: 10 }, (_, i) => `Numpad${i}`);
    const signs = ["Minus", "Equal", "Comma", "Period", "Home", "End", "PageUp", "PageDown"];
    const others = [...free, ...pad, ...signs];
    (Object.keys(ACTIONS) as KeyAction[]).forEach((action, i) => {
      expect(map.choose(action, others[i]!)).toBeUndefined();
      expect(map.codes(action)).toEqual([others[i]]);
    });
    expect(map.changed).toBe(true);
    map.reset();
    expect(map.changed).toBe(false);
    for (const action of Object.keys(ACTIONS) as KeyAction[])
      expect(map.codes(action)).toEqual(ACTIONS[action].codes);
  });

  it("refuse one that is used already and say for what", () => {
    const map = new KeyMap();
    expect(map.choose("dodge", "KeyE")).toBe(
      "E is already the key for “Use a door or the stairs”. Press another one, or change that one first.",
    );
    expect(map.choose("dodge", "ArrowUp")).toContain("Up arrow is already the key for “Walk up”");
    // These two never meet.
    expect(map.choose("bot", "KeyG")).toBeUndefined();
    expect(map.codes("dodge")).toEqual(["ShiftLeft", "ShiftRight"]);
    // Once the other has another key, this one is free.
    expect(map.choose("use", "KeyC")).toBeUndefined();
    expect(map.choose("dodge", "KeyE")).toBeUndefined();
    expect(map.actionOf("KeyE")).toBe("dodge");
  });

  it("take one from what is only there in the other kind of play, and say so", () => {
    const map = new KeyMap();
    map.place = "session";
    map.choose("voice", "KeyC");
    map.place = "local";
    // What the player cannot see here, they could not change either.
    expect(map.choose("dodge", "KeyC")).toBeUndefined();
    expect(map.robbed("KeyC")).toEqual([]);
    expect(map.choose("potion", "KeyG")).toBeUndefined();
    expect(map.robbed("KeyG")).toEqual(["here"]);
    map.place = "session";
    expect([map.actionOf("KeyC"), map.actionOf("KeyG")]).toEqual(["dodge", "potion"]);
    expect([map.names("voice"), map.names("here")]).toEqual(["V", "no key"]);
    expect(map.choose("use", "KeyB")).toBeUndefined();
    expect(map.robbed("KeyB")).toEqual(["bot"]);
  });

  it("refuse what belongs to the browser or the computer", () => {
    const map = new KeyMap();
    for (const code of [
      "ControlLeft",
      "AltRight",
      "MetaLeft",
      "F5",
      "Tab",
      "Escape",
      "CapsLock",
      "",
    ])
      expect(map.choose("dodge", code), code).toContain("belongs to the browser");
    expect(map.changed).toBe(false);
  });

  it("are kept by the browser, without what is broken in it", () => {
    let kept = "";
    const map = new KeyMap();
    map.load(undefined, (now) => (kept = now));
    map.choose("attack", "Semicolon", "ö");
    map.choose("use", "KeyC");
    const next = new KeyMap();
    next.load(kept, () => {});
    expect([next.codes("attack"), next.name("attack"), next.codes("use")]).toEqual([
      ...[["Semicolon"], "Ö", ["KeyC"]],
    ]);
    for (const broken of ["", "{", "null", "[]", '{"keys":3,"caps":"x"}']) {
      next.load(broken, () => {});
      expect(next.changed).toBe(false);
    }
    next.load(
      '{"keys":{"attack":"F5","dodge":7,"fly":"KeyC","use":"KeyC","potion":"KeyC"}}',
      () => {},
    );
    expect(next.codes("attack")).toEqual(["Space"]);
    expect(next.codes("potion")).toEqual(["KeyC"]);
    expect(next.codes("use")).toEqual(["KeyE"]);
  });

  it("give way to a chosen one if a later version has it as a default", () => {
    const map = new KeyMap();
    map.load('{"keys":{"attack":"KeyE"}}', () => {});
    expect(map.actionOf("KeyE")).toBe("attack");
    expect([map.codes("use"), map.name("use")]).toEqual([[], "no key"]);
  });

  it("are called what is printed on them", () => {
    const map = new KeyMap();
    expect(map.say("{walk}")).toBe("W A S D or the arrow keys");
    // A French keyboard; digits keep their number.
    const french = [
      ["KeyW", "z"],
      ["KeyA", "q"],
      ["KeyQ", "a"],
      ["Digit1", "&"],
    ] as const;
    map.learn(french);
    expect(map.say("{walk}, {potion}, {skill1}")).toBe("Z Q S D or the arrow keys, A, 1");
    map.choose("up", "Numpad8");
    expect(map.say("{walk}")).toBe("Numpad 8, Q, S, D");
    map.choose("dodge", "ShiftRight");
    expect(map.name("dodge")).toBe("Right Shift");
    map.choose("attack", "Backquote", "Dead");
    expect(map.name("attack")).toBe("`");
    expect(map.say("{nothing}")).toBe("{nothing}");
  });

  it("are learnt from ordinary presses, and no two are called the same", () => {
    const map = new KeyMap();
    let told = 0;
    map.onChange(() => told++);
    map.typed("KeyA", "q");
    expect(map.say("{walk}, {potion}")).toBe("W Q S D or the arrow keys, A");
    map.typed("KeyW", "z");
    expect(map.say("{walk}, {potion}")).toBe("Z Q S D or the arrow keys, A");
    const before = told;
    for (const [code, key] of [
      ...[["KeyA", "q"] as const, ["Space", " "] as const, ["Digit1", "&"] as const],
      ...[["Enter", "Enter"] as const, ["Backquote", "Dead"] as const],
    ])
      map.typed(code, key);
    expect(told).toBe(before);
    expect(map.name("skill1")).toBe("1");
  });
});

describe("the texts of the game", () => {
  it("name the key that was chosen", () => {
    keyMap.choose("use", "KeyC");
    keyMap.choose("skill2", "KeyJ");
    keyMap.choose("dodge", "KeyK");
    keyMap.choose("attack", "KeyU");
    const near = gathering({ x: 0, y: 0 }, [{ x: 0, y: 0, health: 1 }]);
    expect(stairsSign("down", true, near, false)).toContain("press C to go");
    expect(nearLine(1, HeroClass.Warrior, { type: 0, ticks: 0 })).toContain("Press C or click");
    const hero = { heroClass: HeroClass.Warrior, resource: 0, ready: [], stealth: 0 };
    const more = { potions: 0, running: [0, 0] as const };
    expect(hudSlots({ ...hero, ...more }).map((slot) => slot.key)).toEqual([
      ...["1", "J", "3", "4", "5", "Q", "K"],
    ]);
    expect(classGuide(HeroClass.Cleric).map((line) => line.key)).toEqual([
      ...["Click / U", "1", "J", "3", "4", "5", "Q", "K"],
    ]);
  });

  it("leave no brace behind", () => {
    const texts = [
      ...Object.values(STEP_TEXT),
      ...Object.values(TIP_TEXT),
      ...Object.values(SKILL_TEXT).flat(),
      ...Object.values(VILLAGE_TALK).flatMap((talker) => talker.lines),
    ];
    for (const text of texts) expect(say(text)).not.toMatch(/[{}]/);
    expect(say(STEP_TEXT.done)).toBe(
      "That is it. 4 and 5 are strong skills for hard fights, Q drinks a potion, H shows all controls. Down you go.",
    );
  });
});
