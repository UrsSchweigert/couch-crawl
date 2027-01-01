import { describe, expect, it } from "vitest";
import {
  EntityKind,
  HeroClass,
  MAX_SNAPSHOT_BYTES,
  MAX_SNAPSHOT_ENTITIES,
  decodeSnapshot,
  encodeSnapshot,
  facingAsSlot,
  slotAsFacing,
  type SnapshotEntity,
} from "../src/index";

const entity = (id: number): SnapshotEntity => ({
  kind: EntityKind.Enemy,
  id,
  x: 123.375,
  y: 456.5,
  facing: Math.PI / 2,
  aim: -Math.PI / 2,
  health: 87,
  action: 3,
  variant: 2,
});

describe("snapshot", () => {
  it("round-trips tick, ack and entities, also from the middle of a buffer", () => {
    const bytes = encodeSnapshot({ tick: 1234, ackSeq: 0, entities: [entity(7)] });
    const padded = new Uint8Array(bytes.length + 5);
    padded.set(bytes, 5);
    const snapshot = decodeSnapshot(padded.subarray(5))!;
    expect(snapshot.tick).toBe(1234);
    expect(snapshot.ackSeq).toBe(0);
    const e = snapshot.entities[0]!;
    expect([e.kind, e.id, e.x, e.y, e.health]).toEqual([EntityKind.Enemy, 7, 123.375, 456.5, 87]);
    expect(e.facing).toBeCloseTo(Math.PI / 2, 2);
    expect([e.aim, e.variant, e.action]).toEqual([0, 2, 3]);
    const hero = { ...entity(1), kind: EntityKind.Hero, variant: undefined };
    const decoded = decodeSnapshot(encodeSnapshot({ tick: 1, ackSeq: 1, entities: [hero] }))!;
    expect(decoded.entities[0]!.aim).toBeCloseTo(Math.PI * 1.5, 2);
    const ranger = { ...hero, id: 9, variant: 2, hidden: true, looks: [2, 1] as const };
    const [seen] = decodeSnapshot(
      encodeSnapshot({ tick: 1, ackSeq: 1, entities: [ranger] }),
    )!.entities;
    expect([seen!.id, seen!.variant, seen!.hidden]).toEqual([9, 2, true]);
    expect(seen!.looks).toEqual([2, 1]);
    // Without any: the plain ones, and nothing else in the id is touched.
    expect(decoded.entities[0]).toMatchObject({ id: 1, variant: 0, looks: [0, 0] });
    expect(
      decodeSnapshot(encodeSnapshot({ tick: 1, ackSeq: undefined, entities: [] }))!.ackSeq,
    ).toBeUndefined();
  });

  it("carries what an elite has left on a hero, beside all that was there", () => {
    const hero = { ...entity(9), kind: EntityKind.Hero, variant: 2, looks: [2, 1] as const };
    const sent = { ...hero, ailment: 2, helped: true, slowed: true };
    const entities = [
      ...[sent, { ...hero, ailment: 1 }, { ...hero, hidden: true }],
      ...[
        { ...hero, ailment: 3, helped: true },
        { ...hero, ailment: 3 },
      ],
      // The fifth value has no room for "helped", and nobody helps with it by standing by.
      { ...hero, ailment: 4, helped: true, slowed: true },
      { ...hero, helped: true },
    ];
    const seen = decodeSnapshot(encodeSnapshot({ tick: 1, ackSeq: 1, entities }))!.entities;
    expect(seen[0]).toMatchObject({ id: 9, variant: 2, looks: [2, 1] });
    expect(seen.map((e) => [e.ailment, e.helped, e.slowed, e.hidden])).toEqual([
      [2, true, true, undefined],
      [1, undefined, undefined, undefined],
      [undefined, undefined, undefined, true],
      [3, true, undefined, undefined],
      [3, undefined, undefined, undefined],
      [4, undefined, true, undefined],
      [undefined, undefined, undefined, undefined],
    ]);
  });

  it("carries a slot in place of a direction", () => {
    for (let slot = 0; slot < 10; slot++) {
      const bell = { ...entity(1), kind: EntityKind.Projectile, facing: slotAsFacing(slot) };
      const [seen] = decodeSnapshot(
        encodeSnapshot({ tick: 1, ackSeq: 1, entities: [bell] }),
      )!.entities;
      expect(facingAsSlot(seen!.facing)).toBe(slot);
    }
  });

  it("carries the ghost: a place and a direction", () => {
    const ghost = { ...entity(10), kind: EntityKind.Ghost, health: 0, action: 0, aim: 0 };
    const [seen] = decodeSnapshot(
      encodeSnapshot({ tick: 1, ackSeq: 1, entities: [ghost] }),
    )!.entities;
    expect(seen).toMatchObject({ kind: EntityKind.Ghost, id: 10, x: 123.375, y: 456.5 });
    expect(seen!.variant).toBeUndefined();
  });

  it("tells a marked fiend, whatever else is on it", () => {
    const entities = [
      { ...entity(1), marked: true },
      { ...entity(2), marked: true, burning: true, elite: true, nth: 3 },
      { ...entity(3), burning: true },
      entity(4),
    ];
    const bytes = encodeSnapshot({ tick: 1, ackSeq: 1, entities });
    const seen = decodeSnapshot(bytes)!.entities;
    expect(seen.map((e) => [e.id, !!e.marked, !!e.burning, !!e.elite, e.nth])).toEqual([
      [1, true, false, false, undefined],
      [2, true, true, true, 3],
      [3, false, true, false, undefined],
      [4, false, false, false, undefined],
    ]);
    // It costs no byte more.
    const plain = encodeSnapshot({ tick: 1, ackSeq: 1, entities: [1, 2, 3, 4].map(entity) });
    expect(bytes.length).toBe(plain.length);
  });

  it("carries every class and every action", () => {
    for (const variant of Object.values(HeroClass)) {
      for (const action of [0, 20, 31]) {
        const hero = { ...entity(9), kind: EntityKind.Hero, variant, action };
        const [seen] = decodeSnapshot(
          encodeSnapshot({ tick: 1, ackSeq: 1, entities: [hero] }),
        )!.entities;
        expect(seen).toMatchObject({ id: 9, variant, action });
      }
    }
  });

  it("tells an elite from its followers", () => {
    const entities = [{ ...entity(1), elite: true, nth: 4 }, entity(2)];
    const decoded = decodeSnapshot(encodeSnapshot({ tick: 1, ackSeq: 1, entities }))!.entities;
    expect(decoded.map((e) => [e.variant, e.elite, e.nth])).toEqual([
      [2, true, 4],
      [2, undefined, undefined],
    ]);
  });

  it("fits 10 heroes and 100 enemies and never exceeds the limit", () => {
    const size = (n: number): number =>
      encodeSnapshot({
        tick: 1,
        ackSeq: 1,
        entities: Array.from({ length: n }, (_, i) => entity(i)),
      }).byteLength;
    expect(MAX_SNAPSHOT_ENTITIES).toBeGreaterThanOrEqual(110);
    expect(size(110)).toBeLessThanOrEqual(MAX_SNAPSHOT_BYTES);
    expect(size(1000)).toBeLessThanOrEqual(MAX_SNAPSHOT_BYTES);
  });

  it("rejects truncated, foreign and unknown data", () => {
    const good = encodeSnapshot({ tick: 1, ackSeq: 1, entities: [entity(1)] });
    expect(decodeSnapshot(good.subarray(0, 4))).toBeUndefined();
    expect(decodeSnapshot(good.subarray(0, good.length - 1))).toBeUndefined();
    const version = good.slice();
    version[0] = 99;
    expect(decodeSnapshot(version)).toBeUndefined();
    const kind = good.slice();
    kind[12] = 7;
    expect(decodeSnapshot(kind)).toBeUndefined();
  });
});

describe("room flags", () => {
  it("round-trip", () => {
    for (const exitOpen of [false, true]) {
      for (const cleared of [false, true]) {
        const bytes = encodeSnapshot({ tick: 1, ackSeq: 2, exitOpen, cleared, entities: [] });
        expect(decodeSnapshot(bytes)).toMatchObject({ ackSeq: 2, exitOpen, cleared });
      }
    }
  });
});
