import Phaser from "phaser";
import { MAX_PLAYERS, PLAYER_COLORS } from "@couch-crawl/protocol";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  HERO_RADIUS,
  TICK_SECONDS,
  addHero,
  createWorld,
  heroCount,
  removeHero,
  step,
  type HeroInput,
  type World,
} from "@couch-crawl/sim";
import { isGameKey, sampleInput, type ControlScheme } from "./input";

/**
 * Minimal game app (local mode): runs the headless simulation at a fixed tick and draws it.
 * Slot 0 is driven by this computer (controls in `input.ts`) until the game server exists.
 * Press M to switch between the keyboard and the mouse scheme. Press B to add a wandering bot hero, N to remove the newest one.
 */
class GameScene extends Phaser.Scene {
  private world!: World;
  private accumulator = 0;
  private graphics!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private hud!: Phaser.GameObjects.Text;
  private scheme: ControlScheme = "keyboard";
  private pressed = new Set<string>();
  private botSlots: number[] = [];

  constructor() {
    super("game");
  }

  create(): void {
    this.world = createWorld(Date.now() >>> 0);
    addHero(this.world, 0);

    this.graphics = this.add.graphics();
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
    }
    this.hud = this.add.text(8, 8, "", {
      fontFamily: "monospace",
      fontSize: "12px",
      color: "#c8c8d8",
    });

    this.listenForKeys();
    this.input.mouse?.disableContextMenu();
  }

  private listenForKeys(): void {
    // Physical key codes, so WASD sits in the same place on QWERTZ and AZERTY keyboards.
    const down = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isGameKey(event.code)) event.preventDefault();
      this.pressed.add(event.code);
      if (event.repeat) return;
      if (event.code === "KeyM") {
        this.scheme = this.scheme === "keyboard" ? "mouse" : "keyboard";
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
      step(this.world, this.collectInputs());
      this.accumulator -= TICK_SECONDS;
    }
    this.draw();
  }

  private collectInputs(): Map<number, HeroInput> {
    const inputs = new Map<number, HeroInput>();
    const hero = this.world.heroes[0];
    if (hero) {
      const pointer = this.input.activePointer;
      inputs.set(
        0,
        sampleInput(this.scheme, this.pressed, {
          // Until the pointer has been over the game it reads (0,0): leave the aim to assist.
          x: pointer.moveTime || pointer.downTime ? pointer.worldX - hero.x : 0,
          y: pointer.moveTime || pointer.downTime ? pointer.worldY - hero.y : 0,
          leftDown: pointer.leftButtonDown(),
        }),
      );
    }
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

  private draw(): void {
    const g = this.graphics;
    g.clear();
    g.lineStyle(2, 0x2a2a3a, 1);
    g.strokeRect(1, 1, ARENA_WIDTH - 2, ARENA_HEIGHT - 2);

    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const hero = this.world.heroes[slot];
      const label = this.labels[slot];
      if (!label) continue;
      if (!hero) {
        label.setVisible(false);
        continue;
      }
      const color = PLAYER_COLORS[slot] ?? 0xffffff;
      g.fillStyle(color, 1);
      g.fillCircle(hero.x, hero.y, HERO_RADIUS);
      g.lineStyle(2, 0xffffff, 0.9);
      g.lineBetween(
        hero.x,
        hero.y,
        hero.x + hero.aimX * (HERO_RADIUS + 6),
        hero.y + hero.aimY * (HERO_RADIUS + 6),
      );
      label.setPosition(hero.x, hero.y).setVisible(true);
    }

    this.hud.setText(
      `Couch Crawl prototype  heroes ${heroCount(this.world)}/${MAX_PLAYERS}  tick ${this.world.tick}\n` +
        `controls: ${this.scheme} (M switches)   WASD or arrows: move   ` +
        `${this.scheme === "mouse" ? "click" : "Space"}: attack   B / N: add or remove bot`,
    );
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: ARENA_WIDTH,
  height: ARENA_HEIGHT,
  backgroundColor: "#12121c",
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene],
});
