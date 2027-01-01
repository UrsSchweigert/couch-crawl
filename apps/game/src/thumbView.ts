/**
 * The controls of a phone or tablet on the page (docs/specs/solo-app.md, "Layout A"): the stick, the
 * attack, the button with words, the healers' faces, and the fingers on them and on the windows of the
 * skills (hud.ts). What they mean is in thumbs.ts; where they stand is in theme/playphone.css.
 */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { ATTACK_PICTURES, USE_PICTURES } from "./controlIcons";
import { pictureOf } from "./effectsIcons";
import { padPlays } from "./gamepad";
import { LOOKS } from "./hudState";
import { knock } from "./knock";
import { hide, style, write } from "./onPage";
import { colorOf, cssColor } from "./playerColors";
import { browser, read, write as store } from "./profile";
import {
  Drag,
  SKILL_BUTTONS,
  Thumbs,
  USE_WORDS,
  fanPick,
  fanWays,
  useOf,
  type Face,
  type UseKind,
} from "./thumbs";
import { HAND_STORE } from "./stores";
import { touchSettings } from "./touchSettings";
import battlemageFace from "./theme/faces/battlemage.webp?no-inline";
import clericFace from "./theme/faces/cleric.webp?no-inline";
import rangerFace from "./theme/faces/ranger.webp?no-inline";
import rogueFace from "./theme/faces/rogue.webp?no-inline";
import warriorFace from "./theme/faces/warrior.webp?no-inline";
import type { Point } from "./view";

/** The attack button in the layout's own points; what it measures on the page is the scale. */
const ATTACK_SIZE = 84;
/** The ring of the stick, and the part of a window's middle that is the window. */
const RING = 54;
const WINDOW = 31;
/** The windows before the potion's are the four skills and the ultimate, the last is the dodge. */
const POTION = SKILL_BUTTONS.length;
/** How far the knob goes, in percent of its own size. */
const KNOB = 70;
/** From the middle of the window to the faces that fan out of it. */
const FAN_RADIUS = 92;
const FACE_SPACE = 25;
/** A finger that comes and goes this soon, without moving further, has tapped the room. */
const TAP_MS = 300;
const TAP_MOVE = 12;
/** So long on a window and it shows what it does. */
const HOLD_MS = 220;

const PORTRAITS: Readonly<Record<HeroClassValue, string>> = {
  [HeroClass.Warrior]: warriorFace,
  [HeroClass.Cleric]: clericFace,
  [HeroClass.Ranger]: rangerFace,
  [HeroClass.Battlemage]: battlemageFace,
  [HeroClass.Rogue]: rogueFace,
};

export interface ThumbState {
  /** Undefined while there is nothing to play: a menu is open, or the hero is down. */
  heroClass: HeroClassValue | undefined;
  /** The healers, also while the controls are away. */
  faces: readonly Face[];
  /** What can be used here. */
  use: UseKind | undefined;
  /** The potion would do something, now or once it has cooled down. */
  potion: boolean;
}

/** A skill under the finger, for the picture on the floor. */
export interface Aiming {
  /** 0 to 2. */
  skill: number;
  /** As on the screen; undefined where it is not aimed by hand. */
  way?: Point;
  /** The slot of the friend it would go to. */
  friend?: number;
}

/** What a finger does until it goes up; `up`'s `lost`: it was taken away, by a call for example. */
interface Finger {
  /** The button it is on. */
  on?: HTMLElement;
  move?: (at: Point) => void;
  up: (at: Point, lost: boolean, time: number) => void;
}

interface FaceView {
  slot: number;
  button: HTMLButtonElement;
  picture: HTMLImageElement;
  note: HTMLElement;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  parent: Element,
  id = "",
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (id) made.id = id;
  parent.append(made);
  return made;
}
/** With the health and the skills: what opens over the game covers it as well. */
function underPanels(id: string): HTMLElement {
  const made = document.createElement("div");
  made.id = id;
  document.querySelector("#bar")!.after(made);
  return made;
}
function buttonIn(parent: Element, id = "", label = ""): HTMLButtonElement {
  const made = element("button", parent, id);
  made.type = "button";
  // A keyboard has a key for each.
  made.tabIndex = -1;
  if (label) made.ariaLabel = label;
  return made;
}

const middleOf = (of: Element): Point => {
  const { x, y, width, height } = of.getBoundingClientRect();
  return { x: x + width / 2, y: y + height / 2 };
};

export class ThumbView {
  readonly thumbs = new Thumbs();
  private readonly panel = underPanels("thumbs");
  private readonly ring = element("div", this.panel, "stick");
  private readonly knob = element("i", this.ring);
  private readonly attack = buttonIn(this.panel, "attack", "Attack");
  private readonly use = buttonIn(this.panel, "use");
  private readonly usePicture = element("span", this.use);
  private readonly useWords = element("b", this.use);
  private readonly faces = underPanels("faces");
  private readonly fan = element("div", this.panel, "fan");
  private readonly pull = element("i", this.panel, "pull");
  private readonly hint = element("p", this.panel, "aim-hint");
  private readonly windows = [
    ...document.querySelectorAll<HTMLButtonElement>("#bar .slots button"),
  ];
  private readonly fingers = new Map<number, Finger>();
  private readonly views = new Map<string, FaceView>();
  private stickFinger: number | undefined;
  private drag: { skill: number; finger: Drag; since: number; at: Point } | undefined;
  private state: ThumbState = { heroClass: undefined, faces: [], use: undefined, potion: false };
  private shownClass: HeroClassValue | undefined;
  private shownUse: UseKind | undefined;
  private left = read(browser, HAND_STORE) === "left";

  /** `tap`: on the room, not on a control. `mend`: on a healer's face. `press`: on any control. */
  constructor(
    private readonly on: {
      tap: (at: Point) => void;
      mend: (slot: number) => void;
      press: () => void;
    },
  ) {
    this.faces.setAttribute("role", "group");
    this.faces.ariaLabel = "Your healers";
    this.hint.setAttribute("role", "status");
    this.pressable(this.attack, () => {
      this.thumbs.attack(true);
      return { up: () => this.thumbs.attack(false) };
    });
    this.pressable(this.use, () => this.tapped(Button.Use));
    this.windows.forEach((window, i) => {
      if (i < POTION) this.pressable(window, (at) => this.press(i, window, at));
      else {
        const button = i === POTION ? Button.Potion : Button.Dodge;
        this.pressable(window, () => this.tapped(button));
      }
    });
    document.addEventListener("pointerdown", (event) => this.landed(event));
    document.addEventListener("pointermove", (event) =>
      this.fingers.get(event.pointerId)?.move?.({ x: event.clientX, y: event.clientY }),
    );
    for (const type of ["pointerup", "pointercancel"] as const)
      document.addEventListener(type, (event) => {
        const finger = this.fingers.get(event.pointerId);
        this.fingers.delete(event.pointerId);
        finger?.up(
          { x: event.clientX, y: event.clientY },
          type === "pointercancel",
          event.timeStamp,
        );
      });
    window.addEventListener("blur", () => this.letGo());
    document.addEventListener("visibilitychange", () => this.letGo());
    // The button of the help is that of the pause here, with a picture instead of the word.
    document.querySelector("#help-hint")!.ariaLabel = "Pause";
    this.takeSides();
    touchSettings.follow(() => {
      this.thumbs.finds = touchSettings.usual("aim");
      this.letGo();
    });
    padPlays(this.thumbs, () => this.state.heroClass !== undefined);
  }

  get leftHanded(): boolean {
    return this.left;
  }

  /** The stick on the right, the buttons on the left. */
  switchHands(): void {
    this.left = !this.left;
    store(browser, HAND_STORE, this.left ? "left" : "right");
    this.letGo();
    this.takeSides();
  }

  private takeSides(): void {
    document.body.classList.toggle("left-handed", this.left);
  }

  /** No finger counts any more, however long it stays. */
  letGo(): void {
    this.fingers.clear();
    this.stickFinger = this.drag = undefined;
    this.thumbs.clear();
    for (const held of document.querySelectorAll(".held")) held.classList.remove("held");
    // At once: while a menu is open or the page is away, nothing is drawn that would do it.
    this.showAim(false);
    this.drawStick();
  }

  /** The rest of the controls steps back while a skill is aimed. */
  private showAim(shown: boolean): void {
    this.panel.classList.toggle("aiming", shown);
    document.body.classList.toggle("aims", shown);
    hide(this.hint, !shown);
    if (shown) return;
    for (const part of [this.fan, this.pull]) hide(part, true);
    for (const window of this.windows) window.classList.remove("back");
  }

  private kind(heroClass: HeroClassValue, skill: number): ReturnType<typeof useOf> {
    return useOf(heroClass, skill, this.state.faces.length);
  }

  /** The skill that is being aimed, once the finger has been there for a moment. */
  get aiming(): Aiming | undefined {
    const { drag, state } = this;
    if (!drag || state.heroClass === undefined || drag.finger.phase === "back") return undefined;
    const { skill, finger } = drag;
    if (finger.phase === "held" && performance.now() - drag.since < HOLD_MS) return undefined;
    const kind = this.kind(state.heroClass, skill);
    if (finger.phase === "aimed" && kind === "way") return { skill, way: finger.way };
    const friend = kind === "friend" ? this.chosen(finger) : undefined;
    return { skill, ...(friend?.healable ? { friend: friend.slot } : {}) };
  }

  private get scale(): number {
    return (this.attack.offsetWidth || ATTACK_SIZE) / ATTACK_SIZE;
  }

  /** `press`: what the finger does from here on. */
  private pressable(button: HTMLButtonElement, press: (at: Point) => Finger): void {
    button.addEventListener("pointerdown", (event) => {
      // No focus, and no click of a mouse after it.
      event.preventDefault();
      if (this.state.heroClass === undefined) return;
      const finger = press({ x: event.clientX, y: event.clientY });
      button.classList.add("held");
      knock();
      this.on.press();
      this.hold(event, {
        ...finger,
        on: button,
        up: (at, lost, time) => {
          const others = [...this.fingers.values()].some(({ on }) => on === button);
          if (!others) button.classList.remove("held");
          finger.up(at, lost, time);
        },
      });
    });
    // Without `detail` it comes from a screen reader or a program.
    button.addEventListener("click", (event) => {
      if (event.detail === 0 && this.state.heroClass !== undefined)
        press(middleOf(button)).up(middleOf(button), false, event.timeStamp);
    });
  }

  private hold(event: PointerEvent, finger: Finger): void {
    this.fingers.set(event.pointerId, finger);
    // A finger stays with what it landed on; a mouse has to be told.
    if (event.pointerType === "mouse") (event.target as Element).setPointerCapture(event.pointerId);
  }

  private tapped(button: number): Finger {
    this.thumbs.tap(button);
    return { up: () => undefined };
  }

  /** On the room itself: the stick on its half, and anywhere a short tap on a thing. */
  private landed(event: PointerEvent): void {
    const { target, clientX: x, clientY: y, timeStamp } = event;
    if (this.state.heroClass === undefined || !(target as Element).matches?.("canvas, #game, body"))
      return;
    const at = { x, y };
    // With the stick or the attack held it is a thumb that slipped, not a wish to go to a door.
    const busy = (): boolean =>
      this.thumbs.attacking ||
      (this.stickFinger !== undefined && this.stickFinger !== event.pointerId);
    let still = !busy();
    const rest = touchSettings.usual("stick") ? undefined : middleOf(this.ring);
    const walks =
      this.stickFinger === undefined &&
      x < window.innerWidth / 2 !== this.left &&
      this.thumbs.stick.press(at, RING * this.scale, rest);
    if (walks) this.stickFinger = event.pointerId;
    this.hold(event, {
      move: (to) => {
        if (Math.hypot(to.x - x, to.y - y) > TAP_MOVE) still = false;
        if (walks) this.thumbs.stick.move(to);
      },
      up: (_, lost, time) => {
        const alone = !busy();
        if (walks) {
          this.stickFinger = undefined;
          this.thumbs.stick.release();
        }
        // By when the finger moved, not by when a slow frame let this run.
        if (still && alone && !lost && time - timeStamp < TAP_MS) this.on.tap(at);
      },
    });
  }

  /** On the window of a skill. */
  private press(skill: number, window: Element, at: Point): Finger {
    const finger = new Drag(at, middleOf(window), WINDOW * this.scale);
    const drag = (this.drag = { skill, finger, since: performance.now(), at });
    return {
      move: (to) => {
        drag.at = to;
        finger.move(to);
      },
      up: (_, lost) => {
        if (this.drag?.finger === finger) this.drag = undefined;
        const { heroClass } = this.state;
        if (lost || finger.phase === "back" || heroClass === undefined) return;
        const kind = this.kind(heroClass, skill);
        if (finger.phase === "held" || kind === "round") this.thumbs.use(skill);
        else if (kind === "way") this.thumbs.use(skill, { way: finger.way });
        else {
          // Not somebody else than the one who was meant.
          const friend = this.chosen(finger);
          if (friend?.healable) this.thumbs.use(skill, { friend: friend.slot });
        }
      },
    };
  }

  /** The face the finger has slid to. */
  private chosen(finger: Drag): Face | undefined {
    if (finger.phase !== "aimed") return undefined;
    const { faces } = this.state;
    return faces[fanPick(finger.way, fanWays(faces.length, this.left))];
  }

  /** Once per drawn frame. */
  draw(state: ThumbState): void {
    if (state.heroClass === undefined && this.state.heroClass !== undefined) this.letGo();
    this.state = state;
    const { heroClass, use, faces, potion } = state;
    hide(this.panel, heroClass === undefined);
    document.body.classList.toggle("no-thumbs", heroClass === undefined);
    this.drawFaces(this.faces, "", faces, (face) => this.on.mend(face.slot));
    if (heroClass === undefined) return;
    if (heroClass !== this.shownClass) {
      this.shownClass = heroClass;
      this.attack.replaceChildren(pictureOf(ATTACK_PICTURES[heroClass]));
    }
    if (use !== this.shownUse) {
      this.shownUse = use;
      if (use) {
        this.usePicture.replaceChildren(pictureOf(USE_PICTURES[use]));
        write(this.useWords, USE_WORDS[use]);
      }
    }
    hide(this.use, use === undefined);
    this.faces.classList.toggle("mends", heroClass === HeroClass.Cleric);
    this.windows[POTION]!.classList.toggle("useless", !potion);
    this.drawStick();
    this.drawAim(heroClass);
  }

  private drawStick(): void {
    const { base, knob } = this.thumbs.stick;
    this.ring.classList.toggle("walks", base !== undefined);
    // Without a finger on it, it rests where the style sheet has it.
    style(this.ring, "left", base ? `${base.x}px` : "");
    style(this.ring, "top", base ? `${base.y}px` : "");
    style(this.knob, "transform", `translate(${knob.x * KNOB}%, ${knob.y * KNOB}%)`);
  }

  private drawAim(heroClass: HeroClassValue): void {
    const { drag, aiming } = this;
    const kind = drag && this.kind(heroClass, drag.skill);
    const back = drag?.finger.phase === "back";
    const shown = aiming !== undefined || back;
    this.showAim(shown);
    if (!shown) return;
    this.windows.forEach((window, i) => window.classList.toggle("back", back && i === drag?.skill));
    const pulls = drag?.finger.phase === "aimed";
    hide(this.pull, !pulls);
    if (pulls) {
      const from = middleOf(this.windows[drag.skill]!);
      const [x, y] = [drag.at.x - from.x, drag.at.y - from.y];
      style(this.pull, "left", `${from.x}px`);
      style(this.pull, "top", `${from.y}px`);
      style(this.pull, "width", `${Math.hypot(x, y)}px`);
      style(this.pull, "transform", `rotate(${Math.atan2(y, x)}rad)`);
    }
    const words = back
      ? "Let go: nothing happens"
      : kind === "friend"
        ? "Slide to a face and let go. Back onto the window: cancel"
        : drag?.finger.phase === "aimed"
          ? "Let go to use it. Back onto the window: cancel"
          : kind === "way"
            ? "Slide to aim, or let go"
            : "Let go to use it";
    write(this.hint, words);
    const fans = kind === "friend";
    hide(this.fan, !fans);
    if (!fans) return;
    const { faces } = this.state;
    const ways = fanWays(faces.length, this.left);
    const picked = back ? undefined : this.chosen(drag!.finger);
    const views = this.drawFaces(this.fan, "fan", faces);
    const middle = middleOf(this.windows[drag!.skill]!);
    const [far, space] = [FAN_RADIUS * this.scale, FACE_SPACE * this.scale];
    const inside = (value: number, size: number): number =>
      Math.min(Math.max(value, space), size - space);
    views.forEach((view, i) => {
      const [x, y] = [middle.x + ways[i]!.x * far, middle.y + ways[i]!.y * far];
      style(view.button, "left", `${inside(x, window.innerWidth)}px`);
      style(view.button, "top", `${inside(y, window.innerHeight)}px`);
      const { slot, healable } = faces[i]!;
      view.button.classList.toggle("picked", picked?.slot === slot);
      view.button.classList.toggle("useless", !healable);
    });
  }

  /** The faces of the healers, at the upper left or round the Mend; `press`: a tap on one. */
  private drawFaces(
    parent: HTMLElement,
    where: string,
    faces: readonly Face[],
    press?: (face: Face) => void,
  ): FaceView[] {
    const views = faces.map((face): FaceView => {
      const key = `${where}${face.slot}`;
      let view = this.views.get(key);
      if (!view) {
        const button = buttonIn(parent);
        const picture = element("img", button);
        picture.alt = "";
        element("i", button);
        view = { slot: face.slot, button, picture, note: element("span", button) };
        if (press) {
          const { slot } = face;
          const mend = (): void => {
            const now = this.state.faces.find((f) => f.slot === slot);
            if (now?.healable && this.state.heroClass === HeroClass.Cleric) {
              knock();
              this.on.press();
              press(now);
            }
          };
          button.onpointerdown = (event) => {
            event.preventDefault();
            mend();
          };
          button.onclick = (event) => event.detail === 0 && mend();
        }
        this.views.set(key, view);
      }
      const { button, picture, note } = view;
      const { slot, heroClass, share, health, low, down } = face;
      if (picture.getAttribute("src") !== PORTRAITS[heroClass]) picture.src = PORTRAITS[heroClass];
      style(button, "--share", share.toFixed(3));
      style(button, "--own", cssColor(colorOf(slot)));
      button.classList.toggle("low", low);
      button.classList.toggle("down", down);
      // In the fan everybody's number shows: it is what one chooses by.
      write(note, where && !down ? String(health) : face.note);
      const label = `Healer ${slot}, ${LOOKS[heroClass].name}: ${down ? "down" : `health ${health}`}`;
      if (button.ariaLabel !== label) button.ariaLabel = label;
      return view;
    });
    const buttons = views.map((view) => view.button);
    if (
      parent.childElementCount !== buttons.length ||
      buttons.some((b, i) => parent.children[i] !== b)
    )
      parent.replaceChildren(...buttons);
    return views;
  }
}
