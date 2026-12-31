import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  ARENA,
  EARLY_PRESS_TICKS,
  addHero,
  createWorld,
  dummyEnemy,
  moveHero,
  parseRoom,
  step,
  type HeroInput,
  type Movable,
  type Room,
  DOOR_REACH,
  Ailment,
  TURNED_TICKS,
  turned,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import {
  CAST_TICKS,
  GO_ON_TICKS,
  MouseControl,
  POINTER_FRESH_TICKS,
  QUIET_TICKS,
  type Target,
  watchPresence,
} from "../src/mouse";

const still: HeroInput = { stickX: 0, stickY: 0, buttons: 0 };

function hero(x: number, y: number): Movable {
  return {
    x,
    y,
    facingX: 0,
    facingY: 1,
    dodgeTicks: 0,
    dodgeCooldown: 0,
    dodgeHeld: false,
    invulnTicks: 0,
  };
}

describe("click to walk", () => {
  it("walks to the click and stops there", () => {
    const mouse = new MouseControl();
    const me = hero(100, 100);
    mouse.leftPress({ x: 300, y: 200 }, []);
    mouse.leftRelease();
    for (let t = 0; t < 200; t++) moveHero(me, mouse.input(still, me, [], ARENA), ARENA);
    expect(Math.hypot(me.x - 300, me.y - 200)).toBeLessThanOrEqual(5);
    expect(mouse.input(still, me, [], ARENA)).toEqual(still);
  });

  it("finds the way around a wall", () => {
    const room = parseRoom(["##########", "#.H.#....#", "#...#....#", "#........#", "##########"]);
    const mouse = new MouseControl();
    const me = hero(100, 60);
    mouse.leftPress({ x: 300, y: 60 }, []);
    mouse.leftRelease();
    for (let t = 0; t < 350; t++) moveHero(me, mouse.input(still, me, [], room), room);
    expect(Math.hypot(me.x - 300, me.y - 60)).toBeLessThanOrEqual(5);
  });

  it("walks steadily while the button is held over a wall", () => {
    const room = parseRoom(["##########", "#.H......#", "#........#", "##########"]);
    const mouse = new MouseControl();
    const me = hero(100, 60);
    // Down into the wall and to the right: along the wall, never back and forth.
    mouse.leftPress({ x: me.x + 30, y: me.y + 90 }, []);
    let last = 0;
    for (let t = 0; t < 150; t++) {
      mouse.track({ x: me.x + 30, y: me.y + 90 });
      const input = mouse.input(still, me, [], room);
      expect(input.stickX).toBeGreaterThan(0.3);
      expect(input.stickY).toBeGreaterThan(0.9);
      moveHero(me, input, room);
      expect(me.x).toBeGreaterThan(last);
      last = me.x;
    }
  });

  it("walks up to a shut door clicked from far off to one side", () => {
    // The tile in the middle of the lower wall stands for the shut door.
    const room = parseRoom([
      "##############",
      "#.H..........#",
      "#............#",
      "##############",
    ]);
    const mouse = new MouseControl();
    const me = hero(440, 60);
    const [x, y] = [180, 140];
    const leaf = { hinge: { x: x - 20, y }, end: { x: x + 20, y } };
    mouse.leftPress({ x, y }, [], { x, y }, [{ index: 0, x, y, leaf, open: false }], me);
    for (let t = 0; t < 400; t++) moveHero(me, mouse.input(still, me, [], room), room);
    expect(Math.hypot(me.x - x, me.y - y)).toBeLessThan(DOOR_REACH);
  });

  it("ends at the edge for a click outside the room or on a wall", () => {
    const room = parseRoom(["##########", "#.H......#", "#....#...#", "#........#", "##########"]);
    for (const click of [
      { x: -100, y: 60 },
      { x: 220, y: 100 },
    ]) {
      const mouse = new MouseControl();
      const me = hero(100, 100);
      mouse.leftPress(click, []);
      mouse.leftRelease();
      for (let t = 0; t < 300; t++) moveHero(me, mouse.input(still, me, [], room), room);
      expect(mouse.destination).toBeUndefined();
      expect(me.x).toBeLessThan(200);
    }
  });

  it("is forgotten when the hero is put somewhere else", () => {
    const mouse = new MouseControl();
    mouse.leftPress({ x: 300, y: 100 }, []);
    mouse.leftRelease();
    mouse.input(still, { x: 100, y: 100 }, [], ARENA);
    expect(mouse.input(still, { x: 600, y: 400 }, [], ARENA)).toEqual(still);
  });

  it("is given up as soon as a movement key is held", () => {
    const mouse = new MouseControl();
    mouse.leftPress({ x: 300, y: 100 }, []);
    mouse.leftRelease();
    const keys = { stickX: 0, stickY: 1, buttons: 0 };
    expect(mouse.input(keys, { x: 100, y: 100 }, [], ARENA)).toEqual(keys);
    expect(mouse.destination).toBeUndefined();
  });
});

describe("clicks while confused", () => {
  /** As the game does it: the mouse's input into the hero's step, and the time runs. */
  function play(mouse: MouseControl, me: Movable, ticks: number, foes: Target[] = []): void {
    for (let t = 0; t < ticks; t++) {
      moveHero(me, mouse.input(still, me, foes, ARENA, [], turned(me)), ARENA);
      if (me.ailmentTicks && --me.ailmentTicks === 0) me.ailment = Ailment.None;
    }
  }
  const dizzy = (x: number, y: number, ticks = TURNED_TICKS): Movable => ({
    ...hero(x, y),
    ...{ ailment: Ailment.Confused, ailmentTicks: ticks },
  });

  it("walk as far the other way and stop there, also when it is over", () => {
    const mouse = new MouseControl();
    const me = dizzy(400, 270);
    play(mouse, me, 1);
    mouse.leftPress({ x: 500, y: 300 }, []);
    mouse.leftRelease();
    play(mouse, me, 120);
    expect(Math.hypot(me.x - 300, me.y - 240)).toBeLessThanOrEqual(5);
    const { x } = me;
    play(mouse, me, 300);
    expect(me.x).toBe(x);
  });

  it("turn round a walk under way, which ends with the confusion", () => {
    const mouse = new MouseControl();
    const me = dizzy(400, 270, TURNED_TICKS + 20);
    mouse.leftPress({ x: 700, y: 270 }, []);
    mouse.leftRelease();
    play(mouse, me, 20);
    const { x } = me;
    expect(x).toBeGreaterThan(420);
    me.ailmentTicks = 60;
    play(mouse, me, 60);
    expect(me.x).toBeLessThan(x - 70);
    const end = me.x;
    play(mouse, me, 60);
    expect(me.x).toBe(end);
  });

  it("follow the held button the wrong way, and then the right one again", () => {
    const mouse = new MouseControl();
    const me = dizzy(400, 270, 60);
    mouse.leftPress({ x: 700, y: 270 }, []);
    play(mouse, me, 60);
    expect(me.x).toBeLessThan(330);
    const { x } = me;
    play(mouse, me, 60);
    expect(me.x).toBeGreaterThan(x + 70);
  });

  it("walk away from an enemy out of reach, but strike one within it", () => {
    const mouse = new MouseControl();
    const me = dizzy(400, 270);
    const foe = { id: 7, x: 600, y: 270, radius: 14 };
    mouse.leftPress(foe, [foe]);
    play(mouse, me, 30, [foe]);
    expect(me.x).toBeLessThan(370);
    const near = { ...foe, x: me.x + 30 };
    expect(mouse.input(still, me, [near], ARENA, [], true).buttons & Button.Attack).toBeTruthy();
  });
});

describe("clicking an enemy", () => {
  const enemy = { id: 4, x: 300, y: 100, radius: 12 };

  const near = { x: 260, y: 100 };
  /** In how many of these ticks an attack is sent. */
  const attacks = (mouse: MouseControl, ticks: number): number => {
    let sent = 0;
    for (let t = 0; t < ticks; t++) {
      if (mouse.input(still, near, [enemy], ARENA).buttons & Button.Attack) sent++;
    }
    return sent;
  };

  it("means it from further away with a finger", () => {
    const beside = { x: enemy.x + enemy.radius + 22, y: enemy.y };
    const mouse = new MouseControl();
    mouse.leftPress(beside, [enemy]);
    expect(mouse.target).toBeUndefined();
    const finger = new MouseControl(10);
    finger.leftPress(beside, [enemy]);
    expect(finger.target).toBe(enemy.id);
  });

  it("without auto-attack walks up to it and attacks once", () => {
    const mouse = new MouseControl();
    mouse.leftPress(enemy, [enemy]);
    mouse.leftRelease();
    expect(mouse.input(still, { x: 180, y: 100 }, [enemy], ARENA).stickX).toBe(1);
    const first = mouse.input(still, near, [enemy], ARENA);
    expect([first.stickX, first.buttons, first.aimX]).toEqual([0, Button.Attack, 40]);
    expect(attacks(mouse, 200)).toBe(CAST_TICKS - 1);
    expect(mouse.target).toBeUndefined();
  });

  it("without auto-attack goes on while the button is held, and stops at once", () => {
    const mouse = new MouseControl();
    mouse.leftPress(enemy, [enemy]);
    expect(attacks(mouse, 100)).toBe(100);
    mouse.leftRelease();
    expect(attacks(mouse, 100)).toBe(0);
  });

  it("makes a second click a press of its own", () => {
    const mouse = new MouseControl();
    const click = (): void => {
      mouse.leftPress(enemy, [enemy]);
      mouse.leftRelease();
    };
    click();
    mouse.input(still, near, [enemy], ARENA);
    click();
    expect(mouse.input(still, near, [enemy], ARENA).buttons).toBe(0);
    expect(attacks(mouse, 100)).toBe(CAST_TICKS);
  });

  it("stops an attack that went on by itself when auto-attack is switched off", () => {
    const mouse = new MouseControl();
    mouse.auto = true;
    mouse.leftPress(enemy, [enemy]);
    mouse.leftRelease();
    expect(attacks(mouse, 50)).toBe(50);
    mouse.auto = false;
    expect(attacks(mouse, 50)).toBe(0);
  });

  it("with auto-attack walks up to it, then attacks it until it is gone", () => {
    const mouse = new MouseControl();
    mouse.auto = true;
    mouse.leftPress({ x: 305, y: 104 }, [enemy]);
    mouse.leftRelease();
    const far = mouse.input(still, { x: 180, y: 100 }, [enemy], ARENA);
    expect([far.stickX, far.buttons]).toEqual([1, 0]);
    const close = mouse.input(still, near, [enemy], ARENA);
    expect([close.stickX, close.buttons]).toEqual([0, Button.Attack]);
    expect([close.aimX, close.aimY]).toEqual([40, 0]);
    expect(mouse.input(still, { x: 260, y: 100 }, [], ARENA)).toEqual(still);
  });
});

describe("auto-attack that goes on", () => {
  const foe = (id: number, x: number, y = 100): Target => ({ id, x, y, radius: 12 });
  const walk: HeroInput = { ...still, stickX: 1 };
  /** A mouse with auto-attack in the middle of an attack on fiend 4. */
  function attacking(heroClass: HeroClassValue = HeroClass.Warrior) {
    const mouse = new MouseControl();
    mouse.as(heroClass, false);
    mouse.auto = true;
    const me = { x: 260, y: 100 };
    const four = foe(4, 300);
    mouse.leftPress(four, [four]);
    mouse.leftRelease();
    const tick = (keys = still, foes: Target[] = [four], room: Room = ARENA): HeroInput =>
      mouse.input(keys, me, foes, room);
    expect(tick().buttons).toBe(Button.Attack);
    return { mouse, me, four, tick };
  }

  it("takes the same fiend up again after a walk with the keys", () => {
    const { me, four, tick } = attacking();
    for (let t = 0; t < 60; t++) expect(tick(walk).buttons).toBe(0);
    // The one it was, although another is nearer.
    const input = tick(still, [foe(9, 270), four]);
    expect([input.buttons, input.aimX, input.stickX]).toEqual([Button.Attack, 40, 0]);
    expect(me.x).toBe(260);
  });

  it("takes it up again after a walk by click, once the hero has arrived", () => {
    const { mouse, me, tick } = attacking();
    mouse.leftPress({ x: 280, y: 100 }, []);
    mouse.leftRelease();
    const walking = tick();
    expect([walking.buttons, walking.stickX > 0]).toEqual([0, true]);
    me.x = 280;
    tick();
    expect(tick().buttons).toBe(Button.Attack);
  });

  it("waits 3 seconds for a fiend in reach, does not walk after it, and then forgets it", () => {
    const { me, tick } = attacking();
    tick(walk);
    me.x = 180;
    for (let t = 0; t < GO_ON_TICKS - 3; t++) expect(tick()).toEqual(still);
    me.x = 260;
    expect(tick().buttons).toBe(Button.Attack);
    tick(walk);
    me.x = 180;
    for (let t = 0; t < GO_ON_TICKS; t++) tick();
    me.x = 260;
    expect(tick()).toEqual(still);
  });

  it("goes on after a walk however long, with the keys or by click", () => {
    const { mouse, me, tick } = attacking();
    for (let t = 0; t < 3 * GO_ON_TICKS; t++) tick(walk);
    expect(tick().buttons).toBe(Button.Attack);
    mouse.leftPress({ x: 280, y: 100 }, []);
    mouse.leftRelease();
    // A long way: the hero is still under way after all this time.
    for (let t = 0; t < 2 * GO_ON_TICKS; t++) {
      me.x = 260 + (t % 2);
      expect(tick().buttons).toBe(0);
    }
    me.x = 280;
    tick();
    expect(tick().buttons).toBe(Button.Attack);
  });

  it("rests once the player has done nothing for a while, and goes on with the first sign", () => {
    const { mouse, me, four, tick } = attacking();
    const attacks = (ticks: number): number => {
      let sent = 0;
      for (let t = 0; t < ticks; t++) if (tick().buttons & Button.Attack) sent++;
      return sent;
    };
    // One tick has been before this.
    expect(attacks(3 * QUIET_TICKS)).toBe(QUIET_TICKS - 1);
    expect(tick()).toEqual(still);
    mouse.present();
    expect(attacks(100)).toBe(100);

    // It does not run after a fiend that has gone off meanwhile.
    attacks(QUIET_TICKS);
    me.x = 180;
    mouse.present();
    for (let t = 0; t < 10; t++) expect(tick()).toEqual(still);

    // Whoever holds the button is there.
    me.x = 260;
    mouse.leftPress(four, [four]);
    expect(attacks(2 * QUIET_TICKS)).toBe(2 * QUIET_TICKS);
  });

  it("takes every key, press, wheel and real move of the pointer for a sign", () => {
    const page = new EventTarget();
    let signs = 0;
    watchPresence(page, () => signs++);
    for (const type of ["keydown", "pointerdown", "touchstart", "wheel"]) {
      page.dispatchEvent(new Event(type));
    }
    expect(signs).toBe(4);
    const move = (screenX: number): boolean =>
      page.dispatchEvent(Object.assign(new Event("pointermove"), { screenX, screenY: 5 }));
    move(1);
    move(2);
    expect(signs).toBe(6);
    // The page has changed under a pointer at rest.
    move(2);
    expect(signs).toBe(6);
  });

  it("goes on after a dodge that ends out of reach of a fiend it took by itself", () => {
    const { me, tick } = attacking();
    tick(walk);
    tick();
    me.x = 200;
    expect(tick({ ...still, buttons: Button.Dodge })).toEqual({ ...still, buttons: Button.Dodge });
    expect(tick()).toEqual(still);
    me.x = 260;
    expect(tick().buttons).toBe(Button.Attack);
  });

  it("goes on with the nearest fiend in reach after a kill, never with a barrel or behind a wall", () => {
    const { tick } = attacking();
    const input = tick(still, [foe(5, 210), foe(6, 280), foe(-1, 262)]);
    expect([input.buttons, input.aimX]).toEqual([Button.Attack, 20]);

    const room = parseRoom(["##########", "#.H..#...#", "#....#...#", "#....#...#", "##########"]);
    const archer = attacking(HeroClass.Ranger);
    archer.me.x = 180;
    expect(archer.tick(still, [foe(5, 260), foe(-1, 170)], room)).toEqual(still);
    expect(archer.tick(still, [foe(5, 260), foe(6, 100)], room).aimX).toBe(-80);
  });

  it("does not walk to the next fiend after a kill", () => {
    const { tick } = attacking();
    for (let t = 0; t < 100; t++) expect(tick(still, [foe(5, 420)])).toEqual(still);
  });

  it("does not begin by itself, nor go on once it is off, or in Stealth", () => {
    const fresh = new MouseControl();
    fresh.auto = true;
    expect(fresh.input(still, { x: 260, y: 100 }, [foe(4, 300)], ARENA)).toEqual(still);

    const off = attacking();
    off.tick(walk);
    off.mouse.auto = false;
    expect(off.tick()).toEqual(still);

    const unseen = attacking(HeroClass.Ranger);
    unseen.tick(walk);
    unseen.mouse.as(HeroClass.Ranger, true);
    expect(unseen.tick()).toEqual(still);
  });
});

describe("skills with the mouse", () => {
  const me = { x: 100, y: 100 };

  it("uses the last skill of the keys at the pointer on a right click", () => {
    const mouse = new MouseControl();
    mouse.input({ ...still, buttons: Button.Skill2 }, me, [], ARENA);
    mouse.rightPress({ x: 100, y: 200 });
    for (let t = 0; t < EARLY_PRESS_TICKS; t++) {
      const input = mouse.input(still, me, [], ARENA);
      const buttons = t < CAST_TICKS ? Button.Skill2 : 0;
      expect([input.buttons, input.aimX, input.aimY]).toEqual([buttons, 0, 100]);
    }
    expect(mouse.input(still, me, [], ARENA).aimX).toBeUndefined();
  });

  it("shouts a Taunt on a right click without turning a swing away", () => {
    const mouse = new MouseControl();
    const enemy = { id: 1, x: 140, y: 100, radius: 12 };
    mouse.input({ ...still, buttons: Button.Skill3 }, me, [enemy], ARENA);
    mouse.leftPress(enemy, [enemy]);
    mouse.rightPress({ x: 100, y: 200 });
    const input = mouse.input(still, me, [enemy], ARENA);
    expect(input.buttons).toBe(Button.Attack | Button.Skill3);
    expect([input.aimX, input.aimY]).toEqual([40, 0]);
  });

  it("aims a skill key at the pointer only while the mouse is in use", () => {
    const mouse = new MouseControl();
    const keys = { ...still, buttons: Button.Skill1 };
    expect(mouse.input(keys, me, [], ARENA).aimX).toBeUndefined();
    mouse.move({ x: 200, y: 100 });
    expect(mouse.input(keys, me, [], ARENA).aimX).toBe(100);
    for (let t = 0; t < POINTER_FRESH_TICKS; t++) mouse.input(still, me, [], ARENA);
    expect(mouse.input(keys, me, [], ARENA).aimX).toBeUndefined();
  });
});

describe("a skill of its own for each button", () => {
  const fiend: Target = { id: 1, x: 300, y: 100, radius: 12 };
  const near = { x: 260, y: 100 };
  function ranger() {
    const mouse = new MouseControl();
    mouse.as(HeroClass.Ranger, false);
    return mouse;
  }

  it("is used by the right one whatever was used last", () => {
    const mouse = new MouseControl();
    mouse.rightChoice = 2;
    mouse.input({ ...still, buttons: Button.Skill2 }, near, [], ARENA);
    expect(mouse.rightSkill).toBe(2);
    mouse.rightPress({ x: 100, y: 200 });
    expect(mouse.input(still, near, [], ARENA).buttons).toBe(Button.Skill3);
    mouse.rightChoice = undefined;
    expect(mouse.rightSkill).toBe(1);
  });

  it("is used by the left one at the fiend that is clicked, and the attack follows", () => {
    const mouse = ranger();
    mouse.auto = true;
    mouse.leftSkill = 0;
    mouse.leftPress(fiend, [fiend]);
    mouse.leftRelease();
    const sent = Array.from({ length: 200 }, () => mouse.input(still, near, [fiend], ARENA));
    expect(sent[0]).toMatchObject({ buttons: Button.Attack | Button.Skill1, aimX: 40, stickX: 0 });
    // Once for a click.
    expect(sent.filter(({ buttons }) => buttons & Button.Skill1)).toHaveLength(CAST_TICKS);
    expect(sent.every(({ buttons }) => buttons & Button.Attack)).toBe(true);
  });

  it("is pressed again and again while the left one is held", () => {
    const mouse = ranger();
    mouse.leftSkill = 1;
    mouse.leftPress(fiend, [fiend]);
    let [presses, before] = [0, 0];
    for (let t = 0; t < 4 * EARLY_PRESS_TICKS; t++) {
      const { buttons } = mouse.input(still, near, [fiend], ARENA);
      if (buttons & ~before & Button.Skill2) presses++;
      before = buttons;
    }
    expect(presses).toBe(4);
  });

  it("keeps the aim on a fiend that walks while the button is held", () => {
    const mouse = ranger();
    mouse.auto = true;
    mouse.leftSkill = 0;
    const walker = { ...fiend };
    mouse.leftPress(walker, [walker]);
    for (let t = 0; t < 5 * EARLY_PRESS_TICKS + 5; t++) {
      walker.y += 1;
      const { aimX, aimY } = mouse.input(still, near, [walker], ARENA);
      expect([aimX, aimY]).toEqual([walker.x - near.x, walker.y - near.y]);
    }
    // Fallen, with the skill still waiting: the next one is aimed at, not the place where it was.
    const next = { ...fiend, id: 2, x: 220 };
    mouse.leftRelease();
    mouse.input(still, near, [next], ARENA);
    expect(mouse.input(still, near, [next], ARENA).aimX).toBe(next.x - near.x);
  });

  it("does not take the place of another skill the player presses while the button is held", () => {
    const others: ((mouse: MouseControl) => HeroInput | undefined)[] = [
      () => ({ ...still, buttons: Button.Skill2 }),
      (mouse) => void mouse.rightPress(fiend),
      (mouse) => void mouse.use(Button.Skill2),
    ];
    for (const [i, other] of others.entries()) {
      for (let at = 1; at <= 2 * EARLY_PRESS_TICKS; at++) {
        const world = createWorld(1, ARENA, "normal");
        addHero(world, 0, HeroClass.Ranger);
        const me = world.heroes[0]!;
        Object.assign(me, near);
        world.enemies.push(dummyEnemy(fiend.id, fiend.x, fiend.y, 1e6));
        const mouse = ranger();
        mouse.auto = true;
        mouse.leftSkill = 0;
        mouse.rightChoice = 1;
        mouse.leftPress(fiend, [fiend]);
        let used = false;
        for (let t = 0; t < at + 60; t++) {
          // The Volley of the left button is not ready.
          me.skillCooldown[0] = 200;
          me.resource = 100;
          const pressed = t === at ? other(mouse) : undefined;
          step(world, new Map([[0, mouse.input(pressed ?? still, me, [fiend], ARENA)]]));
          used ||= me.skillCooldown[1]! > 0;
        }
        expect(used, `other ${i} in tick ${at}`).toBe(true);
      }
    }
  });

  it("brings the hero near enough for it first", () => {
    const mouse = ranger();
    mouse.leftSkill = 0;
    // A Volley goes 260, an arrow 300.
    const far = { ...fiend, x: 540 };
    mouse.leftPress(far, [far]);
    mouse.leftRelease();
    expect(mouse.input(still, { x: 262, y: 100 }, [far], ARENA)).toMatchObject({
      ...{ stickX: 1, buttons: 0 },
    });
    expect(
      mouse.input(still, { x: 270, y: 100 }, [far], ARENA).buttons & Button.Skill1,
    ).toBeTruthy();
  });

  it("leaves clicks on the floor and on barrels as they are", () => {
    const mouse = ranger();
    mouse.leftSkill = 0;
    mouse.leftPress({ x: 400, y: 100 }, [fiend]);
    mouse.leftRelease();
    const walk = mouse.input(still, near, [fiend], ARENA);
    expect([walk.buttons, walk.stickX > 0]).toEqual([0, true]);
    const barrel = { ...fiend, id: -1 };
    mouse.leftPress(barrel, [barrel]);
    mouse.leftRelease();
    expect(mouse.input(still, near, [barrel], ARENA).buttons).toBe(Button.Attack);
  });
});

describe("skills, potion and dodge clicked below the game", () => {
  it("are pressed long enough to arrive, and once", () => {
    const mouse = new MouseControl();
    const me = hero(100, 100);
    mouse.use(Button.Potion);
    const buttons = Array.from(
      { length: CAST_TICKS + 1 },
      () => mouse.input(still, me, [], ARENA).buttons,
    );
    expect(buttons).toEqual([...Array<number>(CAST_TICKS).fill(Button.Potion), 0]);
    // The right button keeps its skill.
    expect(mouse.rightSkill).toBe(0);
  });

  it("find their own aim, keep the walk, and move to the right button", () => {
    const mouse = new MouseControl();
    const me = hero(100, 100);
    mouse.leftPress({ x: 300, y: 100 }, []);
    mouse.leftRelease();
    mouse.use(Button.Skill2);
    const input = mouse.input(still, me, [], ARENA);
    expect(input.buttons).toBe(Button.Skill2);
    expect(input.aimX).toBeUndefined();
    expect(input.stickX).toBeCloseTo(1);
    expect(mouse.rightSkill).toBe(1);
  });

  it("never leave the ultimate to the right button, unless the player chose it for that", () => {
    const mouse = new MouseControl();
    const me = hero(100, 100);
    mouse.input({ ...still, buttons: Button.Skill4 }, me, [], ARENA);
    expect(mouse.rightSkill).toBe(3);
    mouse.use(Button.Skill5);
    expect(mouse.input(still, me, [], ARENA).buttons).toBe(Button.Skill5);
    expect(mouse.rightSkill).toBe(3);
    mouse.input({ ...still, buttons: Button.Skill5 }, me, [], ARENA);
    expect(mouse.rightSkill).toBe(3);
    mouse.rightChoice = 4;
    expect(mouse.rightSkill).toBe(4);
  });
});

describe("the mouse of a Cleric and a Ranger", () => {
  const me = { x: 100, y: 100 };
  const friend = { id: 3, x: 200, y: 100, radius: 12, hurt: true };

  it("heals the hurt friend a Cleric clicks, and walks on a click beside", () => {
    const mouse = new MouseControl();
    mouse.as(HeroClass.Cleric, false);
    mouse.leftPress(friend, [], friend, [], me, [friend]);
    const input = mouse.input(still, me, [], ARENA, [friend]);
    expect([input.buttons, input.target, input.stickX]).toEqual([Button.Skill1, 3, 0]);
    mouse.leftPress({ x: 300, y: 300 }, [], undefined, [], me, [friend]);
    expect(mouse.destination).toBeDefined();
  });

  it("only walks to a friend who is whole, or as another class", () => {
    for (const [heroClass, hurt] of [
      [HeroClass.Cleric, false],
      [HeroClass.Warrior, true],
    ] as const) {
      const mouse = new MouseControl();
      mouse.as(heroClass, false);
      mouse.leftPress(friend, [], friend, [], me, [{ ...friend, hurt }]);
      expect(mouse.destination).toBeDefined();
    }
  });

  it("names the friend under the pointer for the keys", () => {
    const mouse = new MouseControl();
    mouse.as(HeroClass.Cleric, false);
    mouse.move({ x: 205, y: 100 });
    const keys = { ...still, buttons: Button.Skill1 };
    expect(mouse.input(keys, me, [], ARENA, [friend]).target).toBe(3);
    mouse.move({ x: 400, y: 100 });
    expect(mouse.input(keys, me, [], ARENA, [friend]).target).toBeUndefined();
  });

  it("shoots from afar, and stops when Stealth begins", () => {
    const mouse = new MouseControl();
    const enemy = { id: 1, x: 350, y: 100, radius: 12 };
    mouse.as(HeroClass.Ranger, false);
    mouse.leftPress(enemy, [enemy]);
    mouse.leftRelease();
    const input = mouse.input(still, me, [enemy], ARENA);
    expect([input.stickX, input.buttons]).toEqual([0, Button.Attack]);
    mouse.as(HeroClass.Ranger, true);
    expect(mouse.input(still, me, [enemy], ARENA)).toEqual(still);
  });
});

describe("standing attack with Ctrl or Cmd", () => {
  const enemy = { id: 1, x: 400, y: 100, radius: 12 };

  it("attacks towards the pointer without a step, as long as the button is held", () => {
    const mouse = new MouseControl();
    const me = hero(100, 100);
    mouse.stand = true;
    mouse.leftPress({ x: 400, y: 100 }, [enemy]);
    for (let t = 0; t < 120; t++) {
      const input = mouse.input(still, me, [enemy], ARENA);
      expect(input.stickX).toBe(0);
      expect(input.stickY).toBe(0);
      expect(input.buttons & Button.Attack).toBeTruthy();
      expect(input.aimX).toBeGreaterThan(0);
    }
    mouse.leftRelease();
    for (let t = 0; t < CAST_TICKS; t++) mouse.input(still, me, [enemy], ARENA);
    expect(mouse.input(still, me, [enemy], ARENA).buttons).toBe(0);
  });

  it("gives one attack for a quick click", () => {
    const mouse = new MouseControl();
    mouse.stand = true;
    mouse.leftPress({ x: 100, y: 300 }, []);
    mouse.leftRelease();
    const input = mouse.input(still, hero(100, 100), [], ARENA);
    expect(input.buttons & Button.Attack).toBeTruthy();
    expect(input.stickY).toBe(0);
  });
});

describe("typing with the mouse button held", () => {
  it("neither walks on nor attacks, wherever the pointer goes, until the next press", () => {
    const me = hero(100, 100);
    const near = { id: 1, x: 130, y: 100, radius: 12 };
    for (const [stand, auto] of [
      [false, false],
      [false, true],
      [true, false],
    ] as const) {
      const mouse = new MouseControl();
      mouse.auto = auto;
      mouse.stand = stand;
      for (const at of [near, { x: 400, y: 100 }]) {
        mouse.leftPress(at, [near]);
        mouse.rightPress(at);
        // What the game does when a field gets the focus.
        mouse.stop();
        for (let t = 0; t < 60; t++) {
          mouse.move({ x: 300 + t, y: 200 });
          expect(mouse.input(still, me, [near], ARENA)).toEqual(still);
        }
      }
      mouse.stand = false;
      mouse.leftPress({ x: 400, y: 100 }, []);
      expect(mouse.input(still, me, [], ARENA).stickX).toBeGreaterThan(0.9);
    }
  });

  it("walks all the way to something with a shorter reach, then uses it", () => {
    const mouse = new MouseControl();
    const me = hero(100, 100);
    const at = { x: 300, y: 100 };
    const leaf = { hinge: { x: 280, y: 100 }, end: { x: 320, y: 100 } };
    mouse.leftPress(at, [], at, [{ index: -1, ...at, leaf, open: true, reach: 40 }], me);
    let pressedAt: number | undefined;
    for (let t = 0; t < 400 && pressedAt === undefined; t++) {
      const input = mouse.input(still, me, [], ARENA);
      if (input.buttons & Button.Use) pressedAt = Math.hypot(at.x - me.x, at.y - me.y);
      moveHero(me, input, ARENA);
    }
    expect(pressedAt).toBeLessThanOrEqual(40);
  });
});

describe("a tap by somebody who walks with a stick", () => {
  const DOOR = {
    ...{ index: 0, x: 300, y: 100, open: true },
    leaf: { hinge: { x: 280, y: 100 }, end: { x: 320, y: 100 } },
  };
  const friend = { id: 2, x: 200, y: 200, radius: 12, hurt: true };
  const tap = (mouse: MouseControl, at: { x: number; y: number }): boolean =>
    mouse.tap(at, at, [DOOR], hero(100, 100), [friend]);

  it("goes to a door and uses it, and never to the floor", () => {
    const mouse = new MouseControl(10);
    const me = hero(100, 100);
    expect(tap(mouse, { x: 100, y: 300 })).toBe(false);
    expect(mouse.input(still, me, [], ARENA)).toEqual(still);
    expect(tap(mouse, { x: 300, y: 100 })).toBe(true);
    let used = false;
    for (let t = 0; t < 300 && !used; t++) {
      const input = mouse.input(still, me, [], ARENA);
      used = (input.buttons & Button.Use) > 0;
      moveHero(me, input, ARENA);
    }
    expect(used).toBe(true);
    expect(Math.hypot(me.x - 300, me.y - 100)).toBeLessThanOrEqual(DOOR_REACH);
  });

  it("gives way to the stick", () => {
    const mouse = new MouseControl(10);
    tap(mouse, { x: 300, y: 100 });
    const back = { stickX: -1, stickY: 0, buttons: 0 };
    expect(mouse.input(back, hero(100, 100), [], ARENA)).toEqual(back);
    expect(mouse.input(still, hero(100, 100), [], ARENA)).toEqual(still);
  });

  it("heals somebody hurt, if it is a Cleric's", () => {
    const mouse = new MouseControl(10);
    expect(tap(mouse, { x: 200, y: 200 })).toBe(false);
    mouse.as(HeroClass.Cleric, false);
    expect(tap(mouse, { x: 200, y: 200 })).toBe(true);
    const input = mouse.input(still, hero(100, 100), [], ARENA, [friend]);
    expect(input).toMatchObject({ buttons: Button.Skill1, target: 2 });
  });
});
