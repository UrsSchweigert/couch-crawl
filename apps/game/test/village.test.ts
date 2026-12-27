import { say } from "../src/keymap";
import { Button } from "@couch-crawl/protocol";
import { VILLAGERS, generateFloor, moveHero, type Point } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import page from "../public/assets/atlas/village.json";
import { hostKeyIn, playersLink } from "../src/link";
import { landmarkSize } from "../src/landmarks";
import { stepHeight } from "../src/stairs";
import {
  HUTS_OFF,
  breath,
  isHut,
  outlying,
  villageDepth,
  villageFrame,
  villageSize,
} from "../src/village";
import { VILLAGE_TALK } from "../src/villageText";
import { MouseControl } from "../src/mouse";
import { LINE_LENGTH, TALK_REACH, VillageTalk, folkTargets, people } from "../src/villageTalk";

const yard = generateFloor(3, 0);
const marks = yard.landmarks!;
const named = (kind: string): Point => marks.find((mark) => mark.kind === kind)!;
const beside = (kind: string, by = 30): Point => ({ x: named(kind).x, y: named(kind).y + by });

describe("the pictures of the village", () => {
  it("are all on its page, and nothing else is", () => {
    const used = new Set(["stage"]);
    for (const { kind } of marks) {
      const frame = villageFrame(kind);
      if (frame) used.add(frame);
    }
    for (const { frame } of outlying(yard)) used.add(frame);
    for (const kind of VILLAGERS) for (let t = 0; t < 4000; t += 100) used.add(breath(kind, 1, t));
    expect([...used].sort()).toEqual(Object.keys(page.frames).sort());
  });

  it("have the size they were rendered for", () => {
    expect([villageSize("hutInn"), villageSize("stage"), villageSize("child3")]).toEqual([2, 2, 1]);
  });

  it("lie behind everybody who can stand beside a hut", () => {
    const { solid, columns, tile } = yard;
    for (const mark of marks.filter(({ kind }) => isHut(kind))) {
      const depth = villageDepth(mark, yard);
      const near = solid.flatMap((wall, cell) => {
        const [x, y] = [((cell % columns) + 0.5) * tile, (Math.floor(cell / columns) + 0.5) * tile];
        const close = mark.cells.some((c) => {
          const [dc, dr] = [
            (c % columns) - (cell % columns),
            Math.floor(c / columns) - Math.floor(cell / columns),
          ];
          return Math.abs(dc) <= 1 && Math.abs(dr) <= 1;
        });
        return !wall && close ? [x + y] : [];
      });
      for (const at of near) expect(at, mark.kind).toBeGreaterThan(depth);
    }
  });

  it("stand far enough outside not to hide the yard", () => {
    for (const { column, row, half } of outlying(yard)) {
      const nearer = Math.max(column - yard.columns, row - yard.rows);
      const further = Math.max(-column, -row);
      expect(nearer >= HUTS_OFF || further >= half).toBe(true);
    }
  });

  it("let a hero show through whoever they stand behind", () => {
    for (const kind of VILLAGERS) expect(landmarkSize(kind)).toBeDefined();
  });
});

describe("the stage", () => {
  it("carries whoever stands on it, and nobody beside it", () => {
    const { x, y } = yard.stage!;
    expect(stepHeight(yard, false, { x, y })).toBeCloseTo(14.7);
    expect(stepHeight(yard, false, { x: x + 38, y })).toBeLessThan(6);
    expect(stepHeight(yard, false, { x: x + 41, y })).toBe(0);
  });
});

describe("talking to the villagers", () => {
  it("has a few short lines for each", () => {
    expect(people(yard)).toHaveLength(VILLAGERS.length);
    for (const kind of VILLAGERS) {
      const { name, lines } = VILLAGE_TALK[kind];
      expect(name).not.toBe("");
      expect(lines).toHaveLength(3);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(LINE_LENGTH);
    }
  });

  it("goes on by a line with each press, and begins again after the last", () => {
    const talk = new VillageTalk();
    const own = beside("mayor");
    const heard: string[] = [];
    for (let i = 0; i < 4; i++) {
      // Held down it is one press.
      for (let tick = 0; tick < 5; tick++) talk.press(true, yard, own, i * 1000);
      talk.press(false, yard, own, i * 1000);
      heard.push(talk.speech(yard, own, i * 1000)!.text);
    }
    const { lines } = VILLAGE_TALK.mayor;
    expect(heard).toEqual([...lines, lines[0]!].map(say));
  });

  it("comes of a click from the arrival: the hero walks up and gets the first line", () => {
    for (const person of people(yard)) {
      // On the feet, and on the head.
      for (const up of [0, 40]) {
        const mouse = new MouseControl();
        const talk = new VillageTalk();
        const hero = { ...yard.spawn, facingX: 0, facingY: 1, dodgeTicks: 0, dodgeCooldown: 0 };
        const me = { ...hero, dodgeHeld: false, invulnTicks: 0 };
        const at = { x: person.x - up, y: person.y - up };
        mouse.leftPress(at, [], at, folkTargets(yard), me);
        mouse.leftRelease();
        let heard: string | undefined;
        for (let tick = 0; tick < 900 && heard === undefined; tick++) {
          const input = mouse.input({ stickX: 0, stickY: 0, buttons: 0 }, me, [], yard);
          moveHero(me, input, yard);
          talk.press((input.buttons & Button.Use) !== 0, yard, me, tick);
          heard = talk.speech(yard, me, tick)?.text;
        }
        expect(heard, person.kind).toBe(VILLAGE_TALK[person.kind].lines[0]);
      }
    }
  });

  it("needs somebody near, and ends when the hero walks off or has read it", () => {
    const talk = new VillageTalk();
    const far = beside("child", TALK_REACH + 5);
    talk.press(true, yard, far, 0);
    expect(talk.speech(yard, far, 0)).toBeUndefined();
    talk.press(false, yard, far, 0);
    const near = beside("child");
    talk.press(true, yard, near, 0);
    // A step back is no goodbye.
    expect(talk.speech(yard, far, 100)?.name).toBe("Pip");
    expect(talk.speech(yard, near, 5000)).toBeDefined();
    expect(talk.speech(yard, near, 60_000)).toBeUndefined();
    talk.press(false, yard, near, 0);
    talk.press(true, yard, near, 0);
    expect(talk.speech(yard, beside("mayor"), 100)).toBeUndefined();
    // Whoever comes back hears the next one.
    talk.press(false, yard, near, 0);
    talk.press(true, yard, near, 0);
    expect(talk.speech(yard, near, 0)?.nth).toBe(3);
  });

  it("is over below ground", () => {
    const talk = new VillageTalk();
    const own = beside("tallow");
    talk.press(true, yard, own, 0);
    expect(talk.speech(generateFloor(4, 1), own, 10)).toBeUndefined();
  });

  it("does not reach as far as the stairs", () => {
    for (const person of people(yard)) {
      const { x, y } = yard.exit!;
      expect(Math.hypot(person.x - x, person.y - y)).toBeGreaterThan(TALK_REACH + 48);
    }
  });
});

describe("the host's link", () => {
  it("carries the key after the #, and is not what is passed on", () => {
    const link = "https://play.example/?code=ABCD#host=0af3";
    expect(hostKeyIn(link)).toBe("0af3");
    expect(hostKeyIn("https://play.example/?code=ABCD")).toBeUndefined();
    expect(playersLink(link)).toBe("https://play.example/?code=ABCD");
  });
});
