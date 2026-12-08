import { describe, expect, it } from 'vitest';
import { MAX_PLAYERS } from '@couch-crawl/protocol';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  HERO_RADIUS,
  HERO_SPEED,
  Rng,
  TICK_RATE,
  addHero,
  createWorld,
  hashWorld,
  heroCount,
  removeHero,
  step,
  type Inputs,
} from '../src/index';

function scriptedInputs(rng: Rng, slots: number[]): Inputs {
  const inputs = new Map<number, { stickX: number; stickY: number; buttons: number }>();
  for (const slot of slots) {
    inputs.set(slot, { stickX: rng.range(-1, 1), stickY: rng.range(-1, 1), buttons: 0 });
  }
  return inputs;
}

function runSession(seed: number, players: number, ticks: number): number {
  const world = createWorld(seed);
  const slots: number[] = [];
  for (let i = 0; i < players; i++) slots.push(addHero(world));
  const botRng = new Rng(seed ^ 0xabcdef);
  for (let t = 0; t < ticks; t++) step(world, scriptedInputs(botRng, slots));
  return hashWorld(world);
}

describe('Rng', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    const seqC = Array.from({ length: 5 }, () => c.next());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it('stays inside its ranges', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.int(3, 6);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(6);
    }
  });
});

describe('world', () => {
  it('holds at most 10 heroes', () => {
    const world = createWorld(1);
    for (let i = 0; i < MAX_PLAYERS; i++) expect(addHero(world)).toBe(i);
    expect(addHero(world)).toBe(-1);
    expect(heroCount(world)).toBe(MAX_PLAYERS);
  });

  it('frees and reuses slots when players drop out', () => {
    const world = createWorld(1);
    addHero(world);
    addHero(world);
    expect(removeHero(world, 0)).toBe(true);
    expect(removeHero(world, 0)).toBe(false);
    expect(addHero(world)).toBe(0);
    expect(addHero(world, 1)).toBe(-1);
    expect(addHero(world, 99)).toBe(-1);
  });

  it('moves a hero at HERO_SPEED and no faster on diagonals', () => {
    const world = createWorld(1);
    const slot = addHero(world);
    const hero = world.heroes[slot]!;
    const startX = hero.x;
    const startY = hero.y;
    const inputs: Inputs = new Map([[slot, { stickX: 1, stickY: 1, buttons: 0 }]]);
    const ticks = TICK_RATE / 2;
    for (let t = 0; t < ticks; t++) step(world, inputs);
    const distance = Math.hypot(hero.x - startX, hero.y - startY);
    expect(distance).toBeCloseTo(HERO_SPEED / 2, 3);
    expect(hero.facingX).toBeCloseTo(Math.SQRT1_2, 5);
    expect(hero.facingY).toBeCloseTo(Math.SQRT1_2, 5);
  });

  it('keeps heroes inside the arena', () => {
    const world = createWorld(1);
    const slot = addHero(world);
    const inputs: Inputs = new Map([[slot, { stickX: -1, stickY: -1, buttons: 0 }]]);
    for (let t = 0; t < TICK_RATE * 20; t++) step(world, inputs);
    const hero = world.heroes[slot]!;
    expect(hero.x).toBe(HERO_RADIUS);
    expect(hero.y).toBe(HERO_RADIUS);
    expect(hero.x).toBeLessThan(ARENA_WIDTH);
    expect(hero.y).toBeLessThan(ARENA_HEIGHT);
  });

  it('is deterministic: same seed and inputs give the same state hash', () => {
    for (const players of [1, 4, 10]) {
      expect(runSession(1234, players, 600)).toBe(runSession(1234, players, 600));
    }
    expect(runSession(1234, 4, 600)).not.toBe(runSession(1235, 4, 600));
  });

  it('simulates 10 players for a minute of game time quickly', () => {
    const started = performance.now();
    runSession(99, 10, TICK_RATE * 60);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
