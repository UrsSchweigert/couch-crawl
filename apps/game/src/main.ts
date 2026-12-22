import Phaser from "phaser";
import { EntityKind, MAX_PLAYERS, PLAYER_COLORS } from "@couch-crawl/protocol";
import {
  ARENA,
  CLEARED_TICKS,
  REVIVE_RANGE,
  REVIVE_TICKS,
  CONTAINER_RADIUS,
  doorLeaf,
  Action,
  ENEMY_KINDS,
  EXIT_RADIUS,
  EnemyState,
  generateFloor,
  HERO_MAX_HEALTH,
  HERO_RADIUS,
  SKILLS,
  SWING,
  TICK_SECONDS,
  addEnemy,
  addHero,
  createWorld,
  removeHero,
  step,
  type HeroInput,
  type Point,
  type Room,
  type World,
} from "@couch-crawl/sim";
import { type HeroMemory, facing, frameName, heroPose, newHero } from "./anim";
import { HERO_GLOW, preloadArt } from "./art";
import { wantsOnline } from "./connect";
import { EnemyRenderer, type EnemyView, type ShotView } from "./enemyView";
import { LootView, type LootState } from "./lootView";
import { announcement, reviveProgress, timeWarning } from "./downed";
import { FrameMeter } from "./frameMeter";
import { Hud, type OwnState } from "./hud";
import { joinFromAddress } from "./join";
import { GameAudio } from "./sound";
import { Effects } from "./effects";
import { HudIcons } from "./effectsIcons";
import type { ClientNet } from "./netcode";
import { FLOOR_DEPTH, Scenery } from "./scenery";
import { isGameKey, sampleInput } from "./input";
import { type DoorTarget, MouseControl, type Target } from "./mouse";
import { VIEW_SCALE, inputToWorld, minimapPoint, roomCorners, toScreen, toWorld } from "./view";

const SCREEN_WIDTH = 1280;
const SCREEN_HEIGHT = 720;
/** Drawn under the figures and over the floor. */
const MARK_DEPTH = -5;
const HUD_DEPTH = 100000;
const MINIMAP_WIDTH = 180;
const MINIMAP_X = SCREEN_WIDTH - MINIMAP_WIDTH - 12;
const MINIMAP_Y = 44;

/** A hero as the renderer needs it, from the local world or from the server. */
interface HeroView {
  slot: number;
  x: number;
  y: number;
  aimX: number;
  aimY: number;
  action: number;
  health: number;
  /** 0 to 1, for a downed hero. */
  revive: number;
}

/**
 * Minimal game app. Local mode (the default) runs the simulation in the tab for one player;
 * online mode (`?online`, then open the resulting address in more tabs on this computer) is a
 * client of the game server.
 * Controls are in `input.ts` and `mouse.ts`; keyboard and mouse work side by side. In local
 * mode B adds a wandering bot hero and N removes the newest one.
 */
class GameScene extends Phaser.Scene {
  private world!: World;
  private accumulator = 0;
  private rings!: Phaser.GameObjects.Graphics;
  private exit!: Phaser.GameObjects.Graphics;
  /** One per slot. */
  private bodies: Phaser.GameObjects.Image[] = [];
  private cloths: Phaser.GameObjects.Image[] = [];
  private heroMemory: (HeroMemory | undefined)[] = [];
  /** The line that shows where each hero aims. */
  private aims: Phaser.GameObjects.Graphics[] = [];
  private scenery!: Scenery;
  private readonly meter = new FrameMeter();
  /** `?lights=off` or the L key: the player decides, not the frame meter. */
  private chosen = false;
  /** `?stress`: ten heroes and a hundred enemies, to measure frame time. */
  private stress = false;
  private frameStart = 0;
  private workMs = 0;
  private minimap!: Phaser.GameObjects.Graphics;
  private minimapGround: Phaser.GameObjects.Image | undefined;
  private enemies!: EnemyRenderer;
  private names: Phaser.GameObjects.Text[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private info!: Phaser.GameObjects.Text;
  private hud!: Hud;
  private loot!: LootView;
  /** Big words in the middle: down, or cleared. */
  private banner!: Phaser.GameObjects.Text;
  private readonly mouse = new MouseControl();
  private overTicks = 0;
  /** The walls the scenery was built from. */
  private laid: readonly boolean[] | undefined;
  private pressed = new Set<string>();
  private botSlots: number[] = [];
  private online = false;
  private net: ClientNet | undefined;
  private audio!: GameAudio;
  private effects!: Effects;
  private icons!: HudIcons;
  private connectError = "";

  constructor() {
    super("game");
  }

  preload(): void {
    preloadArt(this.load);
  }

  create(): void {
    this.audio = new GameAudio();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.audio.dispose());
    const seed = Date.now() >>> 0;
    // The stress test needs a dungeon floor; every other run starts on the surface.
    const level = new URLSearchParams(window.location.search).has("stress") ? 1 : 0;
    this.world = createWorld(seed, generateFloor(seed, level));
    this.online = wantsOnline();
    if (this.online) {
      joinFromAddress().then(
        (net) => {
          this.net = net;
          // For the end-to-end test; not in the built game.
          if (import.meta.env.DEV) Object.assign(window, { couchNet: net });
        },
        () => (this.connectError = "no game server reachable"),
      );
    } else {
      addHero(this.world, 0);
      this.world.spawnPacks = true;
    }

    this.scenery = new Scenery(this);
    const params = new URLSearchParams(window.location.search);
    this.chosen = params.get("lights") === "off";
    this.scenery.setLit(!this.chosen);
    this.stress = !this.online && params.has("stress");
    if (this.stress) this.fillRoom();
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, () => (this.frameStart = performance.now()));
    this.game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      this.workMs += (performance.now() - this.frameStart - this.workMs) * 0.05;
    });

    this.exit = this.add.graphics().setDepth(FLOOR_DEPTH + 1);
    this.rings = this.add.graphics().setDepth(MARK_DEPTH);
    this.enemies = new EnemyRenderer(this, this.scenery, MARK_DEPTH + 1);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const frame = "warrior_idle_0_00";
      this.bodies.push(this.scenery.figure(frame, HERO_GLOW, 0.6).setVisible(false));
      const color = PLAYER_COLORS[slot] ?? 0xffffff;
      this.cloths.push(
        this.scenery.cloth(`${frame}_c`, HERO_GLOW).setTint(color).setVisible(false),
      );
      this.aims.push(this.add.graphics());
    }
    this.minimap = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH + 1);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const label = this.add
        .text(0, 0, String(slot + 1), {
          fontFamily: "monospace",
          fontSize: "12px",
          color: "#000000",
          backgroundColor: `#${(PLAYER_COLORS[slot] ?? 0xffffff).toString(16).padStart(6, "0")}`,
          padding: { x: 4, y: 1 },
        })
        .setOrigin(0.5)
        .setVisible(false);
      this.labels.push(label);
      // Online the roster replaces this with the name the player typed.
      const name = this.add
        .text(0, 0, `Player ${slot + 1}`, {
          fontFamily: "monospace",
          fontSize: "12px",
          color: "#ffffff",
          stroke: "#000000",
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setVisible(false);
      this.names.push(name);
    }
    this.info = this.add.text(8, 8, "", {
      fontFamily: "monospace",
      fontSize: "12px",
      color: "#c8c8d8",
    });
    this.info.setScrollFactor(0).setDepth(HUD_DEPTH);
    const scout = new URLSearchParams(location.search).has("scout") && import.meta.env.DEV;
    this.loot = new LootView(this, () => this.scenery.lit, scout);
    this.hud = new Hud(this, SCREEN_WIDTH, SCREEN_HEIGHT, HUD_DEPTH);
    this.effects = new Effects(this);
    this.icons = new HudIcons(this, SCREEN_WIDTH, SCREEN_HEIGHT, HUD_DEPTH);

    this.banner = this.add
      .text(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 4, "", {
        fontFamily: "monospace",
        fontSize: "32px",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 6,
        align: "center",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);
    this.listenForKeys();
    this.listenForMouse();
    this.input.mouse?.disableContextMenu();
  }

  /** Nine wandering bots and a hundred enemies around the spawn. */
  private fillRoom(): void {
    this.world.spawnPacks = false;
    for (let i = 1; i < MAX_PLAYERS; i++) this.botSlots.push(addHero(this.world));
    const { spawn } = this.world.room;
    for (let i = 0; i < 100; i++) {
      const type = ((i % 3) + 1) as 1 | 2 | 3;
      addEnemy(this.world, type, spawn.x - 160 + (i % 10) * 40, spawn.y - 260 + (i / 10) * 30);
    }
  }

  private listenForKeys(): void {
    // Physical key codes, so WASD sits in the same place on QWERTZ and AZERTY keyboards.
    const down = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      // Typing a name must not move the hero.
      if (event.target instanceof HTMLInputElement) return;
      if (event.target instanceof Element && event.target.closest("#join")) return;
      if (isGameKey(event.code)) event.preventDefault();
      this.pressed.add(event.code);
      if (event.repeat) return;
      if (event.code === "KeyL") {
        this.chosen = true;
        this.scenery.setLit(!this.scenery.lit);
        this.meter.reset();
      } else if (this.online) {
        return;
      } else if (event.code === "KeyB") {
        const slot = addHero(this.world);
        if (slot !== -1) this.botSlots.push(slot);
      } else if (event.code === "KeyN") {
        const slot = this.botSlots.pop();
        if (slot !== undefined) removeHero(this.world, slot);
      }
    };
    const up = (event: KeyboardEvent): void => {
      this.pressed.delete(event.code);
      // macOS sends no keyup for keys released while Cmd is held.
      if (event.code.startsWith("Meta")) this.pressed.clear();
    };
    // A key released while the tab has no focus sends no keyup.
    const blur = (): void => {
      this.pressed.clear();
      this.mouse.stop();
    };
    // Phaser stops the canvas from taking focus, so a click on the game gives it back.
    this.game.canvas.addEventListener("pointerdown", () => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    });
  }

  override update(time: number, deltaMs: number): void {
    // The real time since the last frame: Phaser smooths and caps the delta it passes in.
    if (document.visibilityState === "visible") this.meter.add(this.game.loop.rawDelta);
    if (!this.chosen && this.scenery.lit && this.meter.tooSlow()) {
      this.scenery.setLit(false);
      this.meter.reset();
    }
    // Fixed-step simulation; clamp the backlog so a background tab does not spiral.
    this.accumulator = Math.min(this.accumulator + deltaMs / 1000, 0.25);
    while (this.accumulator >= TICK_SECONDS) {
      if (this.online) this.net?.sendInput(this.ownInput(this.net.own));
      else {
        step(this.world, this.collectInputs());
        this.restartWhenOver();
      }
      // Nobody falls while frame time is measured.
      if (this.stress) for (const hero of this.world.heroes) if (hero) hero.health = 100;
      this.accumulator -= TICK_SECONDS;
    }
    this.draw(time);
  }

  /** Local play has no team lead to restart a run that is over. */
  private restartWhenOver(): void {
    if (!this.world.over || ++this.overTicks < CLEARED_TICKS) return;
    this.overTicks = 0;
    const seed = (this.world.seed + 1) >>> 0;
    const old = this.world;
    this.world = createWorld(seed, generateFloor(seed, 0), this.world.difficulty);
    this.world.spawnPacks = old.spawnPacks;
    for (const hero of old.heroes) if (hero) addHero(this.world, hero.slot);
  }

  /** The floor as it is now: the local world's, or the one the server named. */
  private room(): Room {
    return this.online ? (this.net?.room ?? ARENA) : this.world.room;
  }

  /** A new floor (other walls) means new scenery, a new minimap and no old destination. */
  private layOut(): void {
    const room = this.room();
    if (room.walls === this.laid) return;
    this.laid = room.walls;
    this.scenery.build(room);
    this.drawMinimapGround(room);
    this.mouse.stop();
  }

  private doorTargets(): DoorTarget[] {
    const room = this.room();
    return room.doors.map((door, index) => {
      const open = !room.solid[door.cells[0]!];
      return { index, x: door.x, y: door.y, open, leaf: doorLeaf(room, door, open) };
    });
  }

  /** What has changed on the floor: from the world, or from what the server told. */
  private lootState(): LootState & { gold: number; items: number } {
    if (!this.online) {
      const { broken, traps, drops, gold, items } = this.world;
      return {
        broken: new Set(broken.flatMap((b, i) => (b ? [i] : []))),
        traps: new Map(traps.map((t, i) => [i, t.phase])),
        drops,
        gold,
        items,
      };
    }
    const floor = this.net?.floor;
    return {
      broken: new Set(floor?.broken),
      traps: new Map(floor?.traps),
      drops: (floor?.drops ?? []).map(([x, y, kind]) => ({ x, y, kind })),
      gold: floor?.gold ?? 0,
      items: floor?.items ?? 0,
    };
  }

  private listenForMouse(): void {
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (this.hud.covers(pointer.x, pointer.y)) return;
      const { ground, body } = this.pointed(pointer);
      if (pointer.button === 2) this.mouse.rightPress(ground);
      else this.mouse.leftPress(ground, this.targets(), body, this.doorTargets(), this.ownPlace());
    });
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      this.mouse.move(this.pointed(pointer).ground);
    });
    const release = (pointer: Phaser.Input.Pointer): void => {
      if (!pointer.leftButtonDown()) this.mouse.leftRelease();
    };
    this.input.on("pointerup", release);
    this.input.on("pointerupoutside", release);
  }

  /** The world position under the pointer: on the floor, and at chest height. */
  private pointed(pointer: Phaser.Input.Pointer): {
    ground: { x: number; y: number };
    body: { x: number; y: number };
  } {
    const at = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return { ground: toWorld(at.x, at.y), body: toWorld(at.x, at.y + 24) };
  }

  private enemyTargets(): Target[] {
    return this.enemyViews()
      .enemies.filter((e) => e.state !== EnemyState.Dying)
      .map((e) => ({
        id: e.id,
        x: e.x,
        y: e.y,
        radius: ENEMY_KINDS[e.type as 1 | 2 | 3]?.radius ?? 12,
      }));
  }

  /** Enemies, and barrels and crates still whole: negative ids. */
  private targets(): Target[] {
    const { broken } = this.lootState();
    const whole = this.room().containers.flatMap((c, i) =>
      broken.has(i) ? [] : [{ id: -1 - i, x: c.x, y: c.y, radius: CONTAINER_RADIUS }],
    );
    return [...this.enemyTargets(), ...whole];
  }

  private ownPlace(): Point | undefined {
    return this.online ? this.net?.view() : this.world.heroes[0];
  }

  /** Keys as the player means them on screen, turned into world directions, plus the mouse. */
  private ownInput(hero: { x: number; y: number } | undefined): HeroInput {
    const keys = inputToWorld(sampleInput(this.pressed));
    if (!hero) return keys;
    // A hero who is down forgets where they were going.
    if (this.ownHealth() === 0) this.mouse.stop();
    const pointer = this.input.activePointer;
    if (pointer.moveTime || pointer.downTime) this.mouse.track(this.pointed(pointer).ground);
    return this.mouse.input(keys, hero, this.targets(), this.room());
  }

  private collectInputs(): Map<number, HeroInput> {
    const inputs = new Map<number, HeroInput>();
    inputs.set(0, this.ownInput(this.world.heroes[0]));
    // Placeholder bots: they follow the player, so the party can gather on the stairs, and
    // mill about when close. In the stress test they only circle.
    const t = this.world.tick / 60;
    const leader = this.world.heroes[0];
    for (const slot of this.botSlots) {
      const bot = this.world.heroes[slot];
      const dx = leader && bot ? leader.x - bot.x : 0;
      const dy = leader && bot ? leader.y - bot.y : 0;
      const far = !this.stress && Math.hypot(dx, dy) > 24;
      inputs.set(slot, {
        stickX: far ? dx / Math.hypot(dx, dy) : this.stress ? Math.cos(t + slot) : 0,
        stickY: far ? dy / Math.hypot(dx, dy) : this.stress ? Math.sin(t * 0.7 + slot * 2) : 0,
        buttons: 0,
      });
    }
    return inputs;
  }

  private heroViews(): HeroView[] {
    if (!this.online) {
      return this.world.heroes
        .filter((hero) => hero !== undefined)
        .map((hero) => ({
          ...hero,
          action: hero.dodgeTicks > 0 ? Action.Dodge : hero.action,
          revive: hero.reviveTicks / REVIVE_TICKS,
        }));
    }
    const net = this.net;
    if (!net) return [];
    const views: HeroView[] = net
      .others()
      .filter((e) => e.kind === EntityKind.Hero)
      .map((e) => ({
        slot: e.id,
        x: e.x,
        y: e.y,
        aimX: Math.cos(e.aim),
        aimY: Math.sin(e.aim),
        action: e.action,
        health: e.health,
        revive: e.health === 0 ? reviveProgress(e.aim) : 0,
      }));
    const own = net.view();
    if (own && net.slot !== undefined) {
      const revive = net.health === 0 ? reviveProgress(net.serverAim ?? 0) : 0;
      views.push({ slot: net.slot, action: net.action, health: net.health, revive, ...own });
    }
    return views;
  }

  private enemyViews(): { enemies: EnemyView[]; shots: ShotView[] } {
    if (!this.online) {
      return {
        enemies: this.world.enemies.map((e) => ({
          id: e.id,
          type: e.type,
          x: e.x,
          y: e.y,
          facing: Math.atan2(e.facingY, e.facingX),
          health: e.health / e.maxHealth,
          state: e.state,
        })),
        shots: this.world.shots,
      };
    }
    const others = this.net?.others() ?? [];
    return {
      enemies: others
        .filter((e) => e.kind === EntityKind.Enemy)
        .map((e) => ({
          id: e.id,
          type: e.variant ?? 0,
          x: e.x,
          y: e.y,
          facing: e.facing,
          health: e.health / 255,
          state: e.action,
        })),
      shots: others
        .filter((e) => e.kind === EntityKind.Projectile)
        .map((e) => ({ id: e.id, x: e.x, y: e.y, fuse: e.health })),
    };
  }

  private draw(time: number): void {
    this.rings.clear();
    const views = this.heroViews();
    const ownSlot = this.online ? this.net?.slot : 0;
    const own = views.find((view) => view.slot === ownSlot);
    const focus = toScreen(own?.x ?? this.room().spawn.x, own?.y ?? this.room().spawn.y);
    this.cameras.main.centerOn(focus.x, focus.y);
    this.layOut();
    this.scenery.view(own ?? this.room().spawn, time);
    this.loot.view(this.room(), this.lootState(), time);
    this.scenery.update(time, own);

    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      this.bodies[slot]?.setVisible(false);
      this.cloths[slot]?.setVisible(false);
      this.aims[slot]?.clear();
      this.labels[slot]?.setVisible(false);
      this.names[slot]?.setVisible(false);
    }
    // Further down the screen is nearer to the viewer, so it is drawn later.
    const { enemies, shots } = this.enemyViews();
    const { gold, items } = this.lootState();
    this.audio.echo = (this.room().level ?? 1) > 0;
    this.audio.frame({
      floor: this.room().walls,
      ownSlot,
      heroes: views,
      enemies,
      gold,
      items,
      exitOpen: this.exitOpen(),
      cleared: this.cleared(),
      over: this.over(),
    });
    this.effects.frame(
      { floor: this.room().walls, ownSlot, heroes: views, enemies, shots, over: this.over() },
      this.online ? (this.net?.timerTick() ?? 0) : this.world.tick,
      time,
      this.scenery.lit ? 1 : 0.5,
    );
    const drawables = [
      ...this.enemies.draw(
        enemies,
        shots,
        this.online ? (this.net?.timerTick() ?? 0) : this.world.tick,
      ),
      ...views.map((hero) => ({
        key: hero.x + hero.y,
        paint: (depth: number) => {
          this.drawAction(hero, hero.slot === ownSlot);
          if (hero.health === 0) this.drawRevive(hero);
          this.drawHero(hero, depth, time);
        },
      })),
    ];
    // Depth is the distance down the screen, so figures sort against the walls too.
    drawables.sort((a, b) => a.key - b.key);
    for (const [order, drawable] of drawables.entries())
      drawable.paint(drawable.key + order / 1000);
    this.drawExit();
    this.drawDestination();
    this.banner.setText(
      announcement({
        down: this.ownHealth() === 0,
        over: this.over(),
        cleared: this.cleared(),
        level: this.room().level,
        goingUp: this.online ? this.net?.goingUp : this.world.travel === -1,
        online: this.online,
      }),
    );
    this.drawMinimapDots(views, ownSlot);

    const net = this.net;
    const mode = !this.online
      ? "local"
      : net
        ? `online: ${net.status}${net.slot === undefined ? "" : ` as player ${net.slot + 1}`}`
        : this.connectError || "online: connecting";
    const phase =
      net?.status !== "playing"
        ? ""
        : net.phase === "paused"
          ? "  PAUSED by the team lead"
          : net.phase === "lobby"
            ? "  lobby: waiting for the start"
            : "";
    const level = this.room().level ?? 1;
    const goal = this.cleared()
      ? "  on the stairs"
      : level === 0
        ? "  the surface: gather on the stairs to go down"
        : `  floor ${level}: ${this.exitOpen() ? "the stairs down are open" : "clear the packs"}`;
    this.hud.draw(this.ownState());
    this.icons.draw(this.ownState());
    this.info.setText(
      `Couch Crawl prototype  ${mode}  heroes ${views.length}/${MAX_PLAYERS}${phase}${goal}${timeWarning(net?.secondsLeft())}\n` +
        "click or WASD: move   click an enemy or Space: attack   click a door or E: shut or open   right click: skill at the pointer" +
        (this.online ? "" : "   B / N: add or remove bot") +
        `\ngold ${this.lootState().gold}   items ${this.lootState().items}` +
        `\n${this.perf()}`,
    );
  }

  private perf(): string {
    const light = `sound ${this.audio.muted ? "off" : "on"} (M)  lighting ${this.scenery.lit ? "on" : "off"} (L)`;
    const stats = this.meter.stats();
    if (!stats || !(this.stress || window.location.search.includes("perf"))) return light;
    return (
      `${light}  frame ${stats.mean.toFixed(1)} ms (p95 ${stats.p95.toFixed(1)})` +
      `  work ${this.workMs.toFixed(1)} ms`
    );
  }

  /** The own hero's numbers: from the world, or from what the server told this player. */
  private ownState(): OwnState | undefined {
    const right = this.mouse.rightSkill;
    if (!this.online) {
      const hero = this.world.heroes[0];
      if (!hero) return undefined;
      const ready = [...hero.skillCooldown, hero.potionCooldown, hero.dodgeCooldown];
      return { health: hero.health, grit: hero.grit, ready, right };
    }
    const net = this.net;
    if (!net?.self) return undefined;
    const tick = net.timerTick();
    const ready = net.self.ready.map((at) => Math.max(at - tick, 0));
    return { health: net.health, grit: net.self.grit, ready, right };
  }

  /** The arc or ring of an attack, on the floor; others' are faint so the own one reads. */
  private drawAction(hero: HeroView, own: boolean): void {
    const skill = SKILLS.find((s) => s.action === hero.action);
    const shape = hero.action === Action.Swing ? SWING : skill;
    if (!shape) return;
    const heals = hero.action === Action.PepTalk;
    const color = heals ? 0x9bff3d : (PLAYER_COLORS[hero.slot] ?? 0xffffff);
    const half = Math.acos(shape.cos);
    const aim = Math.atan2(hero.aimY, hero.aimX);
    const steps = 24;
    const points = Array.from({ length: steps + 1 }, (_, i) => {
      const angle = aim - half + (2 * half * i) / steps;
      return toScreen(
        hero.x + Math.cos(angle) * shape.range,
        hero.y + Math.sin(angle) * shape.range,
      );
    });
    if (shape.cos > -1) points.push(toScreen(hero.x, hero.y));
    this.rings.fillStyle(color, own ? 0.15 : 0.05);
    this.rings.fillPoints(vectors(points), true);
    this.rings.lineStyle(2, color, own ? 0.55 : 0.2);
    this.rings.strokePoints(vectors(points), true, true);
  }

  private exitOpen(): boolean {
    return this.online ? (this.net?.exitOpen ?? false) : this.world.exitOpen;
  }

  private cleared(): boolean {
    return this.online ? (this.net?.cleared ?? false) : this.world.clearedTicks > 0;
  }

  private ownHealth(): number | undefined {
    return this.online ? this.net?.health : this.world.heroes[0]?.health;
  }

  private over(): boolean {
    return this.online ? this.net?.phase === "over" : this.world.over;
  }

  /** Around a downed hero: where to stand, and how far they are on the way up. */
  private drawRevive(hero: HeroView): void {
    const ring = (share: number): Phaser.Math.Vector2[] =>
      vectors(
        Array.from({ length: Math.ceil(32 * share) + 1 }, (_, i) => {
          const angle = (Math.min(i / 32, share) - 0.25) * Math.PI * 2;
          return toScreen(
            hero.x + Math.cos(angle) * REVIVE_RANGE,
            hero.y + Math.sin(angle) * REVIVE_RANGE,
          );
        }),
      );
    this.rings.lineStyle(2, 0xff5a4a, 0.5);
    this.rings.strokePoints(ring(1), false);
    if (hero.revive <= 0) return;
    this.rings.lineStyle(5, 0x9bff3d, 1);
    this.rings.strokePoints(ring(hero.revive), false);
  }

  /** A small mark where the hero is walking to. */
  private drawDestination(): void {
    if (!this.mouse.destination) return;
    const at = toScreen(this.mouse.destination.x, this.mouse.destination.y);
    this.rings.lineStyle(2, 0xffffff, 0.7);
    this.rings.strokeEllipse(at.x, at.y, 24, 12);
  }

  /** A square on the floor: dim while packs are left, bright once the exit is open. */
  private drawExit(): void {
    const { exit } = this.room();
    if (!exit) return;
    const open = this.exitOpen() || this.cleared();
    const corners = vectors([
      toScreen(exit.x - EXIT_RADIUS, exit.y - EXIT_RADIUS),
      toScreen(exit.x + EXIT_RADIUS, exit.y - EXIT_RADIUS),
      toScreen(exit.x + EXIT_RADIUS, exit.y + EXIT_RADIUS),
      toScreen(exit.x - EXIT_RADIUS, exit.y + EXIT_RADIUS),
    ]);
    this.exit.clear();
    this.exit.fillStyle(0x9bff3d, open ? 0.45 : 0.06);
    this.exit.fillPoints(corners, true);
    this.exit.lineStyle(2, 0x9bff3d, open ? 1 : 0.3);
    this.exit.strokePoints(corners, true, true);
  }

  /** A ring on the floor in the player's colour, the figure, its aim and labels. */
  private drawHero(hero: HeroView, depth: number, time: number): void {
    const body = this.bodies[hero.slot];
    const g = this.aims[hero.slot];
    if (!body || !g) return;
    const color = PLAYER_COLORS[hero.slot] ?? 0xffffff;
    const feet = toScreen(hero.x, hero.y);
    // A circle on the floor looks like an ellipse twice as wide as high. Rings lie under
    // every body.
    const width = HERO_RADIUS * VIEW_SCALE * 2 * Math.SQRT2;
    this.rings.lineStyle(3, color, 1);
    this.rings.strokeEllipse(feet.x, feet.y, width, width / 2);
    const look = toScreen(hero.aimX, hero.aimY);
    const memory = (this.heroMemory[hero.slot] ??= newHero(hero.x, hero.y));
    // The way it has moved since the last frame, on screen.
    const moved = toScreen(hero.x - memory.x, hero.y - memory.y);
    const heading = moved.x || moved.y ? facing(moved.x, moved.y) : undefined;
    const aimed = facing(look.x, look.y);
    const pose = heroPose(memory, { ...hero, aim: aimed, heading }, time);
    const frame = frameName("warrior", pose);
    body.setFrame(frame).setPosition(feet.x, feet.y).setDepth(depth).setVisible(true);
    this.cloths[hero.slot]
      ?.setFrame(`${frame}_c`)
      .setPosition(feet.x, feet.y)
      .setDepth(depth + 0.0001)
      // Without WebGL there is no tint, and untinted cloth would make all heroes alike.
      .setVisible(this.scenery.possible);
    const reach = HERO_RADIUS * 2.5;
    const aim = toScreen(hero.x + hero.aimX * reach, hero.y + hero.aimY * reach);
    g.setDepth(depth - 0.5);
    g.lineStyle(2, 0xffffff, 0.7);
    g.lineBetween(feet.x, feet.y, aim.x, aim.y);
    if (hero.health < HERO_MAX_HEALTH) {
      // Above the name, and only when there is something to worry about.
      const top = feet.y - 144;
      g.fillStyle(0x000000, 0.75);
      g.fillRect(feet.x - 25, top - 1, 50, 8);
      g.fillStyle(hero.health > HERO_MAX_HEALTH / 3 ? 0x7ddc5a : 0xff5555, 1);
      g.fillRect(feet.x - 24, top, (48 * hero.health) / HERO_MAX_HEALTH, 6);
    }
    this.labels[hero.slot]
      ?.setPosition(feet.x, feet.y - 110)
      .setDepth(depth + 0.5)
      .setVisible(true);
    const entry = this.net?.roster.find((p) => p.slot === hero.slot);
    if (entry) this.names[hero.slot]?.setText(entry.away ? `${entry.name} (away)` : entry.name);
    this.names[hero.slot]
      ?.setPosition(feet.x, feet.y - 120)
      .setDepth(depth + 0.5)
      .setVisible(true);
  }

  /** Drawn once per floor into a picture: thousands of shapes are too dear every frame. */
  private drawMinimapGround(room: Room): void {
    const g = this.make.graphics({}, false);
    const height = MINIMAP_WIDTH / 2 + 4;
    if (room.columns > 0) {
      g.fillStyle(0x000000, 0.6);
      g.fillPoints(vectors(roomCorners(room).map((_, i) => this.corner(room, i))), true);
      g.fillStyle(0x6a6a8a, 1);
      for (let row = 0; row < room.rows; row++) {
        for (let column = 0; column < room.columns; column++) {
          if (room.walls[row * room.columns + column]) continue;
          const x = (column + 0.5) * room.tile;
          const y = (row + 0.5) * room.tile;
          const at = minimapPoint(x, y, MINIMAP_WIDTH, room);
          g.fillRect(at.x - 1, at.y - 0.5, 2, 1);
        }
      }
    }
    if (room.exit) {
      const at = minimapPoint(room.exit.x, room.exit.y, MINIMAP_WIDTH, room);
      g.lineStyle(1, 0x9bff3d, 1);
      g.strokeRect(at.x - 3, at.y - 3, 6, 6);
    }
    this.minimapGround?.destroy();
    if (this.textures.exists("minimap")) this.textures.remove("minimap");
    g.generateTexture("minimap", MINIMAP_WIDTH, height);
    g.destroy();
    this.minimapGround = this.add
      .image(MINIMAP_X, MINIMAP_Y, "minimap")
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);
  }

  private corner(room: Room, i: number): Point {
    const [x, y] = [
      [0, 0],
      [room.width, 0],
      [room.width, room.height],
      [0, room.height],
    ][i]!;
    return minimapPoint(x!, y!, MINIMAP_WIDTH, room);
  }

  private drawMinimapDots(views: HeroView[], ownSlot: number | undefined): void {
    const g = this.minimap;
    g.clear();
    // The own dot last, so a crowd cannot hide it.
    const ordered = [...views].sort(
      (a, b) => Number(a.slot === ownSlot) - Number(b.slot === ownSlot),
    );
    for (const hero of ordered) {
      const p = minimapPoint(hero.x, hero.y, MINIMAP_WIDTH, this.room());
      const mine = hero.slot === ownSlot;
      g.fillStyle(PLAYER_COLORS[hero.slot] ?? 0xffffff, 1);
      g.fillCircle(p.x + MINIMAP_X, p.y + MINIMAP_Y, mine ? 4 : 3);
      if (mine) {
        g.lineStyle(1, 0xffffff, 1);
        g.strokeCircle(p.x + MINIMAP_X, p.y + MINIMAP_Y, 6);
      }
    }
  }
}

function vectors(points: ReadonlyArray<{ x: number; y: number }>): Phaser.Math.Vector2[] {
  return points.map((p) => new Phaser.Math.Vector2(p.x, p.y));
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: SCREEN_WIDTH,
  height: SCREEN_HEIGHT,
  backgroundColor: "#050508",
  render: { antialias: true, maxLights: 16 },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene],
});
