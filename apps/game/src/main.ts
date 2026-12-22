import Phaser from "phaser";
import { EntityKind, MAX_PLAYERS, PLAYER_COLORS } from "@couch-crawl/protocol";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  Action,
  HERO_RADIUS,
  SKILLS,
  SWING,
  TICK_SECONDS,
  addHero,
  createWorld,
  removeHero,
  step,
  type HeroInput,
  type World,
} from "@couch-crawl/sim";
import { wantsOnline } from "./connect";
import { EnemyRenderer, type EnemyView, type ShotView } from "./enemyView";
import { joinFromAddress } from "./join";
import type { ClientNet } from "./netcode";
import { isGameKey, sampleInput, type ControlScheme } from "./input";
import { arenaCorners, inputToWorld, minimapPoint, toScreen } from "./view";

const SCREEN_WIDTH = 960;
const SCREEN_HEIGHT = 540;
const TILE = 60;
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
}

/**
 * Minimal game app. Local mode (the default) runs the simulation in the tab for one player;
 * online mode (`?online`, then open the resulting address in more tabs on this computer) is a
 * client of the game server.
 * Controls are in `input.ts`. M switches between the keyboard and the mouse scheme; in local
 * mode B adds a wandering bot hero and N removes the newest one.
 */
class GameScene extends Phaser.Scene {
  private world!: World;
  private accumulator = 0;
  private rings!: Phaser.GameObjects.Graphics;
  /** One per slot, so that a nearer hero covers a farther one, labels included. */
  private bodies: Phaser.GameObjects.Graphics[] = [];
  private minimap!: Phaser.GameObjects.Graphics;
  private enemies!: EnemyRenderer;
  private names: Phaser.GameObjects.Text[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private hud!: Phaser.GameObjects.Text;
  private scheme: ControlScheme = "keyboard";
  private pressed = new Set<string>();
  private botSlots: number[] = [];
  private online = false;
  private net: ClientNet | undefined;
  private connectError = "";

  constructor() {
    super("game");
  }

  create(): void {
    this.world = createWorld(Date.now() >>> 0);
    this.online = wantsOnline();
    if (this.online) {
      joinFromAddress().then(
        (net) => (this.net = net),
        () => (this.connectError = "no game server reachable"),
      );
    } else {
      addHero(this.world, 0);
      this.world.waves = true;
    }

    this.drawFloor(this.add.graphics().setDepth(-1));
    this.rings = this.add.graphics();
    this.enemies = new EnemyRenderer(this);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) this.bodies.push(this.add.graphics());
    this.drawMinimapGround(this.add.graphics().setScrollFactor(0).setDepth(1000));
    this.minimap = this.add.graphics().setScrollFactor(0).setDepth(1001);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const label = this.add
        .text(0, 0, String(slot + 1), {
          fontFamily: "monospace",
          fontSize: "12px",
          color: "#000000",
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
    this.hud = this.add.text(8, 8, "", {
      fontFamily: "monospace",
      fontSize: "12px",
      color: "#c8c8d8",
    });
    this.hud.setScrollFactor(0).setDepth(1000);

    this.listenForKeys();
    this.input.mouse?.disableContextMenu();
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
      if (event.code === "KeyM") {
        this.scheme = this.scheme === "keyboard" ? "mouse" : "keyboard";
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
    const blur = (): void => this.pressed.clear();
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

  override update(_time: number, deltaMs: number): void {
    // Fixed-step simulation; clamp the backlog so a background tab does not spiral.
    this.accumulator = Math.min(this.accumulator + deltaMs / 1000, 0.25);
    while (this.accumulator >= TICK_SECONDS) {
      if (this.online) this.net?.sendInput(this.ownInput(this.net.own));
      else step(this.world, this.collectInputs());
      this.accumulator -= TICK_SECONDS;
    }
    this.draw();
  }

  /** The controls as the player means them on screen, turned into world directions. */
  private ownInput(hero: { x: number; y: number } | undefined): HeroInput {
    const pointer = this.input.activePointer;
    // Until the pointer has been over the game it reads (0,0): leave the aim to assist.
    const seen = hero !== undefined && (pointer.moveTime || pointer.downTime);
    // The camera keeps the own hero in the middle of the screen.
    return inputToWorld(
      sampleInput(this.scheme, this.pressed, {
        x: seen ? pointer.x - SCREEN_WIDTH / 2 : 0,
        y: seen ? pointer.y - SCREEN_HEIGHT / 2 : 0,
        leftDown: pointer.leftButtonDown(),
      }),
    );
  }

  private collectInputs(): Map<number, HeroInput> {
    const inputs = new Map<number, HeroInput>();
    inputs.set(0, this.ownInput(this.world.heroes[0]));
    // Placeholder bots: walk in slow circles so 10 heroes can be seen on screen.
    const t = this.world.tick / 60;
    for (const slot of this.botSlots) {
      inputs.set(slot, {
        stickX: Math.cos(t + slot),
        stickY: Math.sin(t * 0.7 + slot * 2),
        buttons: 0,
      });
    }
    return inputs;
  }

  private heroViews(): HeroView[] {
    if (!this.online) {
      return this.world.heroes
        .filter((hero) => hero !== undefined)
        .map((hero) => ({ ...hero, action: hero.dodgeTicks > 0 ? Action.Dodge : hero.action }));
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
      }));
    const own = net.view();
    if (own && net.slot !== undefined) views.push({ slot: net.slot, action: net.action, ...own });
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

  private draw(): void {
    this.rings.clear();
    const views = this.heroViews();
    const ownSlot = this.online ? this.net?.slot : 0;
    const own = views.find((view) => view.slot === ownSlot);
    const focus = toScreen(own?.x ?? ARENA_WIDTH / 2, own?.y ?? ARENA_HEIGHT / 2);
    this.cameras.main.centerOn(focus.x, focus.y);

    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      this.bodies[slot]?.clear();
      this.labels[slot]?.setVisible(false);
      this.names[slot]?.setVisible(false);
    }
    // Further down the screen is nearer to the viewer, so it is drawn later.
    const { enemies, shots } = this.enemyViews();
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
          this.drawHero(hero, depth);
        },
      })),
    ];
    drawables.sort((a, b) => a.key - b.key);
    for (const [order, drawable] of drawables.entries()) drawable.paint(1 + order);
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
    this.hud.setText(
      `Couch Crawl prototype  ${mode}  heroes ${views.length}/${MAX_PLAYERS}${phase}\n` +
        `controls: ${this.scheme} (M switches)   WASD or arrows: move   ` +
        `${this.scheme === "mouse" ? "click" : "Space"}: attack` +
        (this.online ? "" : "   B / N: add or remove bot") +
        `\n${this.status()}`,
    );
  }

  /** Health, Grit and what is ready, in words until there is a HUD (M1-11). */
  private status(): string {
    const hero = this.online ? undefined : this.world.heroes[0];
    const net = this.net;
    const tick = hero ? 0 : (net?.timerTick() ?? 0);
    const health = hero ? hero.health : net?.health;
    const grit = hero ? hero.grit : net?.self?.grit;
    const ready = hero
      ? [...hero.skillCooldown, hero.potionCooldown, hero.dodgeCooldown]
      : net?.self?.ready.map((at) => Math.max(at - tick, 0));
    if (health === undefined || grit === undefined || !ready) return "";
    const names = ["1 sweep", "2 back off", "3 pep talk", "Q potion", "Shift dodge"];
    const list = names.map((name, i) => {
      const left = ready[i] ?? 0;
      return left > 0 ? `${name} ${Math.ceil(left / 60)}s` : name;
    });
    return `health ${health}  grit ${grit}   ${list.join("   ")}`;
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
    this.rings.fillStyle(color, own ? 0.3 : 0.1);
    this.rings.fillPoints(vectors(points), true);
    this.rings.lineStyle(2, color, own ? 1 : 0.35);
    this.rings.strokePoints(vectors(points), true, true);
  }

  private drawFloor(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0x1a1a28, 1);
    g.fillPoints(vectors(arenaCorners()), true);
    g.lineStyle(1, 0x26263a, 1);
    for (let x = TILE; x < ARENA_WIDTH; x += TILE) {
      const from = toScreen(x, 0);
      const to = toScreen(x, ARENA_HEIGHT);
      g.lineBetween(from.x, from.y, to.x, to.y);
    }
    for (let y = TILE; y < ARENA_HEIGHT; y += TILE) {
      const from = toScreen(0, y);
      const to = toScreen(ARENA_WIDTH, y);
      g.lineBetween(from.x, from.y, to.x, to.y);
    }
    g.lineStyle(3, 0x3a3a55, 1);
    g.strokePoints(vectors(arenaCorners()), true, true);
  }

  /** A placeholder figure: a ring on the floor in the player's colour, a body and labels. */
  private drawHero(hero: HeroView, depth: number): void {
    const g = this.bodies[hero.slot];
    if (!g) return;
    const color = PLAYER_COLORS[hero.slot] ?? 0xffffff;
    const feet = toScreen(hero.x, hero.y);
    // A circle on the floor looks like an ellipse twice as wide as high. Rings lie under
    // every body.
    const width = HERO_RADIUS * 2 * Math.SQRT2 * 1.5;
    this.rings.lineStyle(3, color, 1);
    this.rings.strokeEllipse(feet.x, feet.y, width, width / 2);
    g.setDepth(depth);
    g.fillStyle(color, 1);
    g.fillCircle(feet.x, feet.y - 18, HERO_RADIUS);
    // Over the body, or it would be hidden when aiming up the screen.
    const reach = HERO_RADIUS * 2.5;
    const aim = toScreen(hero.x + hero.aimX * reach, hero.y + hero.aimY * reach);
    g.lineStyle(2, 0xffffff, 0.9);
    g.lineBetween(feet.x, feet.y, aim.x, aim.y);
    this.labels[hero.slot]
      ?.setPosition(feet.x, feet.y - 18)
      .setDepth(depth + 0.5)
      .setVisible(true);
    const entry = this.net?.roster.find((p) => p.slot === hero.slot);
    if (entry) this.names[hero.slot]?.setText(entry.away ? `${entry.name} (away)` : entry.name);
    this.names[hero.slot]
      ?.setPosition(feet.x, feet.y - 34)
      .setDepth(depth + 0.5)
      .setVisible(true);
  }

  private drawMinimapGround(g: Phaser.GameObjects.Graphics): void {
    const corners = [
      minimapPoint(0, 0, MINIMAP_WIDTH),
      minimapPoint(ARENA_WIDTH, 0, MINIMAP_WIDTH),
      minimapPoint(ARENA_WIDTH, ARENA_HEIGHT, MINIMAP_WIDTH),
      minimapPoint(0, ARENA_HEIGHT, MINIMAP_WIDTH),
    ].map((p) => ({ x: p.x + MINIMAP_X, y: p.y + MINIMAP_Y }));
    g.fillStyle(0x000000, 0.6);
    g.fillPoints(vectors(corners), true);
    g.lineStyle(1, 0x55557a, 1);
    g.strokePoints(vectors(corners), true, true);
  }

  private drawMinimapDots(views: HeroView[], ownSlot: number | undefined): void {
    const g = this.minimap;
    g.clear();
    // The own dot last, so a crowd cannot hide it.
    const ordered = [...views].sort(
      (a, b) => Number(a.slot === ownSlot) - Number(b.slot === ownSlot),
    );
    for (const hero of ordered) {
      const p = minimapPoint(hero.x, hero.y, MINIMAP_WIDTH);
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
  backgroundColor: "#12121c",
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene],
});
