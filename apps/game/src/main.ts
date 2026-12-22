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
  type World,
} from "@couch-crawl/sim";

/**
 * Minimal game app (local mode): runs the headless simulation at a fixed tick and draws it.
 * Slot 0 is driven by the keyboard (WASD or arrows) until the game server exists.
 * Press B to add a wandering bot hero, N to remove the newest one.
 */
class GameScene extends Phaser.Scene {
  private world!: World;
  private accumulator = 0;
  private graphics!: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private hud!: Phaser.GameObjects.Text;
  private keys!: Record<
    "W" | "A" | "S" | "D" | "UP" | "DOWN" | "LEFT" | "RIGHT",
    Phaser.Input.Keyboard.Key
  >;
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

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as GameScene["keys"];
      keyboard.on("keydown-B", () => {
        const slot = addHero(this.world);
        if (slot !== -1) this.botSlots.push(slot);
      });
      keyboard.on("keydown-N", () => {
        const slot = this.botSlots.pop();
        if (slot !== undefined) removeHero(this.world, slot);
      });
    }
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

  private collectInputs(): Map<number, { stickX: number; stickY: number; buttons: number }> {
    const inputs = new Map<number, { stickX: number; stickY: number; buttons: number }>();
    if (this.keys) {
      const x = axis(
        this.keys.D.isDown || this.keys.RIGHT.isDown,
        this.keys.A.isDown || this.keys.LEFT.isDown,
      );
      const y = axis(
        this.keys.S.isDown || this.keys.DOWN.isDown,
        this.keys.W.isDown || this.keys.UP.isDown,
      );
      inputs.set(0, { stickX: x, stickY: y, buttons: 0 });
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
        hero.x + hero.facingX * (HERO_RADIUS + 6),
        hero.y + hero.facingY * (HERO_RADIUS + 6),
      );
      label.setPosition(hero.x, hero.y).setVisible(true);
    }

    this.hud.setText(
      `Couch Crawl prototype  heroes ${heroCount(this.world)}/${MAX_PLAYERS}  tick ${this.world.tick}\n` +
        "WASD or arrows: move hero 1   B: add bot   N: remove bot",
    );
  }
}

function axis(positive: boolean, negative: boolean): number {
  return (positive ? 1 : 0) - (negative ? 1 : 0);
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
